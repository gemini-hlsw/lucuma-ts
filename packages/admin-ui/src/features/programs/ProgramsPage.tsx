import './ProgramsPage.css';

import {
  isNotNullish,
  isNullish,
  NumberInput,
  TriangleExclamation,
  Upload,
  useToastApi,
  when,
  XMark,
} from '@gemini-hlsw/lucuma-common-ui';
import { AutoComplete } from 'primereact/autocomplete';
import { Button } from 'primereact/button';
import { Checkbox } from 'primereact/checkbox';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { Dropdown } from 'primereact/dropdown';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { type JSX, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';

import { DataSourceBadge } from '@/components/DataSourceBadge';
import { ExploreLink } from '@/components/ExploreLink';
import { SearchInput } from '@/components/SearchInput';
import { Tile } from '@/components/Tile';
import { TimeAwardsGrid } from '@/components/TimeAwardsGrid';
import { useRowSelection } from '@/components/useRowSelection';
import { friendlyError } from '@/gql/errors';
import {
  allocationsInput,
  mapPrograms,
  programPropertiesInput,
  proposalTypeChanged,
  proposalTypeInput,
  useAssignContactScientists,
  useCreateProgramNote,
  useDeleteProgramUser,
  usePrograms,
  useSetAllocations,
  useSetProgramResourceLimit,
  useUpdateProgram,
  useUpdateProgramNote,
  useUpdateProposalType,
} from '@/gql/odb/programs';
import { mapRosterUsers, useUsers } from '@/gql/sso/roster';
import {
  type ContactScientist,
  NO_CEILING_OPTION,
  NO_TOO_CEILING_LABEL,
  type Program,
  PROGRAM_CLASS_LABEL,
  PROGRAM_CLASSES,
  PROGRAM_STATUS_LABEL,
  PROGRAM_STATUSES,
  type ProgramClass,
  type ProgramStatus,
  SCIENCE_SUBTYPE_LABEL,
  type ScienceSubtype,
  TOO_LABEL,
  TOO_STATUSES,
  tooCeilingFromOption,
  tooCeilingToOption,
} from '@/gql/types';
import { callOptions } from '@/lib/callOptions';
import { matchesQuery } from '@/lib/search';
import { currentSemester, NO_SEMESTER, semesterOf } from '@/lib/semester';

/** "Show everything" sentinel for the facet dropdowns (PrimeReact mishandles
 *  null option values). */
const ALL = 'ALL';

/** The query parameter that selects a program: `/programs?program=p-1532`. */
const LINKED_PROGRAM_PARAM = 'program';

/** Status-dropdown sentinel for "no override" — a real string, since PrimeReact
 *  mishandles a null option value (see ALL). Maps to explicitStatus: null. */
const AUTO_STATUS = 'AUTO';

const EMPTY_PROGRAMS: Program[] = [];

/**
 * Programs view (sc-9090). Layout follows Andy's updated mockup: a filterable
 * programs table on top (ACCEPTED programs only — the WHERE clause in
 * PROGRAMS_QUERY), then a Selected Program editor — parameter form on the
 * left, Private Program Note on the right, Time Awards grid beneath. Saving is
 * real: updatePrograms, updateProposal, setAllocations, setProgramResourceLimit,
 * note create/update, and contact-scientist link/unlink, then a reload from
 * the ODB.
 */
export default function ProgramsPage(): JSX.Element {
  const toast = useToastApi();
  const { data, loading, incomplete, error, refetch } = usePrograms();
  const programs = useMemo(() => (data ? mapPrograms(data.programs.matches) : EMPTY_PROGRAMS), [data]);

  const [updateProgram, { loading: updatingProgram }] = useUpdateProgram();
  const [updateProposalType, { loading: updatingProposalType }] = useUpdateProposalType();
  const [setAllocations, { loading: settingAllocations }] = useSetAllocations();
  const [setResourceLimit, { loading: settingResourceLimit }] = useSetProgramResourceLimit();
  const [createNote, { loading: creatingNote }] = useCreateProgramNote();
  const [updateNote, { loading: updatingNote }] = useUpdateProgramNote();
  const { assign: assignContactScientists, loading: assigningContacts } = useAssignContactScientists();
  const [deleteProgramUser, { loading: deletingUser }] = useDeleteProgramUser();
  const saving =
    updatingProgram ||
    updatingProposalType ||
    settingAllocations ||
    settingResourceLimit ||
    creatingNote ||
    updatingNote ||
    assigningContacts ||
    deletingUser;

  /** Persist every edited aspect of the program through its own mutation.
   *  Order matters only in that program properties validate first; each
   *  remaining step is independent. Throws on the first failure so the user
   *  sees exactly what broke (the ODB is transactional per mutation). */
  async function saveProgram(original: Program, draft: Program): Promise<void> {
    await updateProgram({ variables: { programId: draft.id, set: programPropertiesInput(draft, original) } });

    if (proposalTypeChanged(original, draft)) {
      await updateProposalType({ variables: { programId: draft.id, gemini: proposalTypeInput(draft) } });
    }

    if (JSON.stringify(draft.allocations) !== JSON.stringify(original.allocations)) {
      await setAllocations({ variables: { programId: draft.id, allocations: allocationsInput(draft.allocations) } });
    }

    if (draft.resourceLimit !== original.resourceLimit) {
      // Lowering the limit below the current count is allowed, and answers with
      // the updated program *and* a warning. `errorPolicy: 'all'` keeps that
      // from throwing — but it also stops a real failure (an expired token, a
      // non-staff role, since this mutation is staff-gated where the others
      // here are not) from throwing, so the outcome has to be read rather than
      // assumed. A warning carries the program with it and is shown as the ODB
      // worded it; a failure carries nothing, and is the caller's to report.
      const res = await setResourceLimit({ variables: { programId: draft.id, limit: draft.resourceLimit } });
      if (!res.data) throw new Error(res.error?.message ?? 'Could not set the resource limit');
      if (res.error) toast.warn('Saved with a warning', res.error.message);
    }

    if (draft.privateNote !== original.privateNote && draft.privateNote.trim() !== '') {
      if (draft.privateNoteId) {
        await updateNote({ variables: { noteId: draft.privateNoteId, text: draft.privateNote } });
      } else {
        await createNote({ variables: { programId: draft.id, text: draft.privateNote } });
      }
    }

    // Contact scientists: link roster picks that are new, unlink removals.
    const draftIds = new Set(draft.contactScientists.map((c) => c.programUserId).filter(Boolean));
    for (const removed of original.contactScientists.filter((c) => !draftIds.has(c.programUserId))) {
      await deleteProgramUser({ variables: { programUserId: removed.programUserId ?? '' } });
    }
    await assignContactScientists(
      draft.id,
      draft.contactScientists
        .filter((c) => !c.programUserId)
        .map((c) => c.userId)
        .filter(isNotNullish),
    );
  }

  // A link from another app (`/programs?program=<id>`, e.g. Browse's Open in Admin) selects that program.
  // Read once, on mount, like the selection it seeds: the rail's Programs link drops the query without a
  // remount, and the facet must not then move away from a program the editor still shows. An empty
  // `?program=` names nothing, so it counts as no link.
  const [params] = useSearchParams();
  const [linkedId] = useState(() => {
    const param = params.get(LINKED_PROGRAM_PARAM);
    return isNullish(param) || param === '' ? undefined : param;
  });
  const linked = useMemo(() => programs.find((p) => p.id === linkedId), [programs, linkedId]);
  // Said, not silent: with the link unresolved the editor stays closed, and only once the whole list is in
  // is the program known to be absent.
  const linkMissing = linkedId !== undefined && linked === undefined && !loading && !incomplete && error === undefined;

  // Defaults to the current semester per sc-9582 (read once, on mount), or to the linked program's so the
  // link is not filtered out of view: a linked program with no semester widens to "All". The user's own
  // choice wins once made. A chosen call is shown whole: its programs may be for another semester.
  const [currentDefault] = useState(currentSemester);
  const linkedSemester = when(linked, ({ reference }) => {
    const semester = semesterOf(reference);
    return semester === NO_SEMESTER ? ALL : semester;
  });
  const [chosenSemester, setSemesterFilter] = useState<string>();
  const [typeFilter, setTypeFilter] = useState<ScienceSubtype | typeof ALL>(ALL);
  const [chosenCall, setChosenCall] = useState<string>(ALL);
  const calls = useMemo(
    () => callOptions(programs.filter((p) => typeFilter === ALL || p.programType === typeFilter).map((p) => p.call)),
    [programs, typeFilter],
  );
  // A call the chosen type does not list no longer filters.
  const callFilter = calls.some((c) => c.value === chosenCall) ? chosenCall : ALL;
  const semesterFilter = chosenSemester ?? (callFilter === ALL ? (linkedSemester ?? currentDefault) : ALL);
  const [search, setSearch] = useState('');
  const filteredPrograms = useMemo(
    () =>
      programs.filter(
        (p) =>
          (semesterFilter === ALL || semesterOf(p.reference) === semesterFilter) &&
          (typeFilter === ALL || p.programType === typeFilter) &&
          (callFilter === ALL || p.call?.id === callFilter) &&
          matchesQuery([p.reference, p.name, p.pi], search),
      ),
    [programs, semesterFilter, typeFilter, callFilter, search],
  );

  // The proposal types present, plus Fast Turnaround, which its administrators
  // look for even before a program exists (sc-12124). Sorted by display label
  // for a stable, readable menu.
  const typeOptions = useMemo(
    () =>
      Array.from(
        new Set<ScienceSubtype>(['FAST_TURNAROUND', ...programs.map((p) => p.programType).filter(isNotNullish)]),
      ).sort((a, b) => SCIENCE_SUBTYPE_LABEL[a].localeCompare(SCIENCE_SUBTYPE_LABEL[b])),
    [programs],
  );

  // The semesters actually present in the loaded programs (newest first), so the
  // facet never offers an empty option. The current-semester default may not be
  // among them, in which case the table starts empty until the user widens it.
  const presentSemesters = useMemo(
    () =>
      Array.from(new Set(programs.map((p) => semesterOf(p.reference)).filter((s) => s !== NO_SEMESTER))).sort((a, b) =>
        b.localeCompare(a),
      ),
    [programs],
  );

  const [original, setProgramId] = useRowSelection(filteredPrograms, 'id', linkedId);

  const tileControls = (
    <>
      <DataSourceBadge
        loading={loading}
        incomplete={incomplete}
        error={error && friendlyError(error)}
        empty={programs.length === 0}
      />
      <Dropdown
        value={semesterFilter}
        options={[{ label: 'All semesters', value: ALL }, ...presentSemesters.map((s) => ({ label: s, value: s }))]}
        onChange={(e) => setSemesterFilter(e.value as string)}
        title="Facet the table by semester, parsed from the program reference. Defaults to the current semester, or to a linked program's."
      />
      <Dropdown
        value={typeFilter}
        options={[
          { label: 'All types', value: ALL },
          ...typeOptions.map((t) => ({ label: SCIENCE_SUBTYPE_LABEL[t], value: t })),
        ]}
        onChange={(e) => setTypeFilter(e.value as ScienceSubtype | typeof ALL)}
        title="Facet the table by proposal type (Queue, Classical, Large Program, …)."
      />
      <Dropdown
        value={callFilter}
        options={[{ label: 'All calls', value: ALL }, ...calls]}
        onChange={(e) => setChosenCall(e.value as string)}
        title="Facet the table by Call for Proposals, most recent deadline first."
      />
      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Filter reference, PI, or title"
        title="Type to filter the table by program reference, PI, or title."
      />
    </>
  );

  return (
    <>
      <Tile title="Programs" controls={tileControls} flush>
        <p className="programs-blurb">
          Accepted programs only. Select a program below to edit its administrative parameters.
        </p>
        {when(linkMissing, () => (
          <p role="status" className="programs-blurb">
            The linked program ({linkedId}) is not in this list.
          </p>
        ))}
        <DataTable
          value={filteredPrograms}
          dataKey="id"
          selectionMode="single"
          selection={original ?? undefined}
          onSelectionChange={(e) => setProgramId((e.value as Program | null)?.id ?? null)}
          scrollable
          scrollHeight="19rem"
          className="programs-table"
          emptyMessage={
            loading
              ? 'Loading programs…'
              : error
                ? friendlyError(error)
                : programs.length > 0
                  ? 'No programs match the filters.'
                  : 'No accepted programs are visible to your role.'
          }
        >
          <Column
            field="reference"
            header="Program"
            sortable
            style={{ width: '13rem' }}
            headerTooltip="The program's reference label, linked to Explore. Click elsewhere in a row to edit it below."
            body={(p: Program) => <ExploreLink reference={p.reference} id={p.id} />}
          />
          <Column
            field="programType"
            header="Type"
            sortable
            style={{ width: '10rem' }}
            body={(p: Program) => (p.programType ? SCIENCE_SUBTYPE_LABEL[p.programType] : '—')}
            headerTooltip="The proposal type: Queue, Classical, Large Program, Fast Turnaround, Director's Time, …"
          />
          <Column
            field="call.title"
            header="Call for Proposals"
            sortable
            style={{ width: '16rem' }}
            body={(p: Program) => p.call?.title ?? '—'}
            headerTooltip="The Call for Proposals the program's proposal was submitted to."
          />
          <Column field="pi" header="PI" sortable style={{ width: '13rem' }} />
          <Column
            field="tooStatus"
            header="ToO"
            sortable
            style={{ width: '7rem' }}
            body={(p: Program) => (p.tooStatus === null ? NO_TOO_CEILING_LABEL : TOO_LABEL[p.tooStatus])}
            headerTooltip="Target-of-Opportunity ceiling: the most disruptive activation the program's observations may declare. Unrestricted means no ceiling."
          />
          <Column field="name" header="Title" sortable />
        </DataTable>
      </Tile>

      {original && (
        <ProgramEditor
          key={original.id}
          original={original}
          saving={saving}
          onSave={async (draft) => {
            try {
              await saveProgram(original, draft);
              toast.success('Program saved', draft.reference);
              void refetch();
            } catch (err) {
              toast.error('Save failed', friendlyError(err));
            }
          }}
        />
      )}
    </>
  );
}

/** The Selected Program editor. Keyed by program id from the parent, so
 *  switching programs remounts it with a fresh draft — no reset-during-render
 *  bookkeeping needed. */
function ProgramEditor({
  original,
  saving,
  onSave,
}: {
  readonly original: Program;
  readonly saving: boolean;
  readonly onSave: (draft: Program) => Promise<void>;
}): JSX.Element {
  const [draft, setDraft] = useState<Program>(original);
  const dirty = JSON.stringify(draft) !== JSON.stringify(original);

  /** Whether the proposal-type fields can be edited at all. `proposalTypeInput`
   *  can only build the Queue and Classical arms of the oneOf, so on any other
   *  subtype an edit here would send the wrong arm and the ODB would reject it
   *  against that program's call (sc-10439). Read-only is the honest state
   *  until there is a type-aware input. `programClass` can't be used for this:
   *  the mapper collapses every subtype to Queue or Classical. */
  const proposalTypeEditable = draft.programType === 'QUEUE' || draft.programType === 'CLASSICAL';
  /** Said on each field it disables, so the grey-out reads as a known limit of
   *  this subtype rather than a permissions problem or a bug. */
  const proposalTypeReason = proposalTypeEditable
    ? undefined
    : `Only editable on Queue and Classical programs — this one is ${
        draft.programType === null ? 'not a proposal' : SCIENCE_SUBTYPE_LABEL[draft.programType]
      }.`;

  function set<K extends keyof Program>(key: K, value: Program[K]): void {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  // Roster for the contact-scientist type-ahead, from SSO. A failure here
  // just leaves suggestions empty — the field still works for removals.
  const { data: rosterData } = useUsers();
  const roster = useMemo(() => (rosterData ? mapRosterUsers(rosterData.users.matches) : []), [rosterData]);

  const [contactSuggestions, setContactSuggestions] = useState<ContactScientist[]>([]);
  function suggestContacts(query: string): void {
    const chosen = new Set(draft.contactScientists.map((c) => c.userId));
    setContactSuggestions(
      roster
        .filter((u) => !chosen.has(u.id))
        .filter((u) => matchesQuery([`${u.givenName} ${u.familyName}`, u.email], query))
        .slice(0, 8)
        .map((u) => ({ name: `${u.givenName} ${u.familyName}`, userId: u.id })),
    );
  }

  return (
    <Tile title={`Selected Program · ${draft.reference}`}>
      <h2 className="program-title" title="The program's title — display only, not editable here.">
        {draft.name || '(untitled program)'}
      </h2>
      <div className="program-grid">
        <div className="program-left">
          <div className="program-form">
            <label title="The principal investigator — display only.">PI</label>
            <span className="program-readonly">{draft.pi}</span>

            <label
              htmlFor="class"
              title="Observing mode: Queue (scheduled into the nightly queue) or Classical (assigned nights). Maps to the proposal type."
            >
              Class
            </label>
            {/* Gated as well: Class is the field that picks which arm of the oneOf
                is sent, so on a subtype the editor can't build, changing it
                reproduces the very error the guard exists to stop — and the
                program update has already landed by then. */}
            <span title={proposalTypeReason}>
              <Dropdown
                inputId="class"
                value={draft.programClass}
                options={PROGRAM_CLASSES.map((c) => ({ label: PROGRAM_CLASS_LABEL[c], value: c }))}
                onChange={(e) => set('programClass', e.value as ProgramClass)}
                disabled={!proposalTypeEditable}
              />
            </span>

            <label
              htmlFor="too"
              title="Target-of-Opportunity ceiling — the most disruptive activation this program's observations may declare (None / Rapid / Interrupting). Unrestricted lifts the ceiling."
            >
              ToO Status
            </label>
            <Dropdown
              inputId="too"
              value={tooCeilingToOption(draft.tooStatus)}
              options={[
                // Least to most permissive.
                ...TOO_STATUSES.map((t) => ({ label: TOO_LABEL[t], value: t })),
                { label: NO_TOO_CEILING_LABEL, value: NO_CEILING_OPTION },
              ]}
              onChange={(e) => set('tooStatus', tooCeilingFromOption(e.value as string))}
            />

            <label
              htmlFor="contacts"
              title="Gemini staff assigned as contact scientists (SUPPORT ProgramUser roles). Type a name or email for suggestions from the SSO roster; click ✕ on a chip to remove."
            >
              Contact Scientists
            </label>
            <AutoComplete
              inputId="contacts"
              multiple
              value={[...draft.contactScientists]}
              suggestions={contactSuggestions}
              completeMethod={(e) => suggestContacts(e.query)}
              field="name"
              onChange={(e) => set('contactScientists', e.value ?? [])}
              placeholder={draft.contactScientists.length === 0 ? 'Add a contact…' : undefined}
            />

            <label title="When the program is active. Every program has a start and end date — edit them directly.">
              Active Period
            </label>
            <div className="active-period">
              <InputText
                value={draft.activeStart}
                placeholder="YYYY-MM-DD"
                onChange={(e) => set('activeStart', e.target.value)}
                className="ap-date-input"
              />
              <span className="ap-dash">–</span>
              <InputText
                value={draft.activeEnd}
                placeholder="YYYY-MM-DD"
                onChange={(e) => set('activeEnd', e.target.value)}
                className="ap-date-input"
              />
            </div>

            <label
              htmlFor="status"
              title="Program status (sc-10277). Normally derived from the Active Period — Active while today is within it, Inactive otherwise. Staff can override it (including Complete / Incomplete, which the automatic rule never sets); choose Automatic to clear the override and follow the dates again."
            >
              Status
            </label>
            <Dropdown
              inputId="status"
              value={draft.explicitStatus ?? AUTO_STATUS}
              options={[
                // Automatic clears the override (explicitStatus: null); the hint
                // shows the date-derived status it would fall back to.
                { label: `Automatic (${PROGRAM_STATUS_LABEL[draft.defaultStatus]})`, value: AUTO_STATUS },
                ...PROGRAM_STATUSES.map((s) => ({ label: PROGRAM_STATUS_LABEL[s], value: s })),
              ]}
              onChange={(e) => set('explicitStatus', e.value === AUTO_STATUS ? null : (e.value as ProgramStatus))}
            />

            <label
              htmlFor="prop"
              title="How many months the data stay proprietary (private to the PI) before becoming public in the archive. Stored on the program's GOA properties (proprietaryMonths)."
            >
              Proprietary Period
            </label>
            <div className="suffixed">
              <NumberInput
                inputId="prop"
                value={draft.proprietaryMonths}
                min={0}
                max={36}
                onValueChange={(e) => set('proprietaryMonths', e.value ?? 0)}
              />
              <span className="suffix">months</span>
            </div>

            <label
              htmlFor="band3"
              title="Whether this program should be considered for Band-3 scheduling if higher bands run out of time (ODB ConsiderForBand3). Queue programs only."
            >
              Consider for Band 3
            </label>
            <span title={proposalTypeReason}>
              <Checkbox
                inputId="band3"
                checked={draft.considerForBand3}
                onChange={(e) => set('considerForBand3', Boolean(e.checked))}
                disabled={!proposalTypeEditable || draft.programClass !== 'QUEUE'}
              />
            </span>

            <label
              htmlFor="minpct"
              title="Minimum percentage of the awarded time that must be observed for the program to count as successful (proposal minPercentTime)."
            >
              Minimum Time
            </label>
            <div className="suffixed">
              <span title={proposalTypeReason}>
                <NumberInput
                  inputId="minpct"
                  value={draft.minPercentTime}
                  min={0}
                  max={100}
                  onValueChange={(e) => set('minPercentTime', e.value ?? 0)}
                  disabled={!proposalTypeEditable}
                />
              </span>
              <span className="suffix">%</span>
            </div>

            {/* The mockup pairs the count and the limit on one line, so this
                row carries two labelled values where every other carries one.
                Each label owns its own value: the row label is `htmlFor`-bound
                to the count, and the limit's label to the input. */}
            <label
              htmlFor="rescount"
              title="Observations, groups, targets, attachments and program notes associated with this program, counted together."
            >
              Resources Used
            </label>
            <div className="suffixed">
              {/* The count is read-only, but an <output> is labelable, so the
                  row's label binds to it natively: the other read-only rows
                  get this from adjacency alone, and this one shares its row
                  with a labelled input, so it needs saying. */}
              <output id="rescount">{draft.resourceCount}</output>
              <label
                htmlFor="reslimit"
                className="resource-limit-label"
                title="The cap on that count. Setting it below the current count deletes nothing, but no new resources can be added until the count drops below the cap."
              >
                Resource Limit
              </label>
              <NumberInput
                inputId="reslimit"
                value={draft.resourceLimit}
                min={0}
                // NonNegInt, stored as a Postgres integer: past this the ODB
                // answers with a raw coercion error rather than a useful one.
                max={2147483647}
                onValueChange={(e) => set('resourceLimit', e.value ?? 0)}
              />
              {/* Driven by the draft, so this appears as soon as the field is
                  committed — before the save, and afterwards against the saved
                  values, so the next person to open a frozen program sees it
                  too. The ODB allows the write and answers with its own
                  warning, and this fires on the same condition: usage *over*
                  the limit. A program exactly at its limit is full but not
                  over it, which the ODB does not warn about either.

                  Icon-only with the detail on hover, as navigate marks a
                  flagged control: the row stays the same height as its
                  siblings, and the form doesn't fill with prose. The tooltip
                  is a native `title`, which is how every other field on this
                  page explains itself.

                  The enforcement trigger exempts calibration and system
                  programs, which this says nothing about — the table only
                  lists ACCEPTED science programs, so none can reach this row. */}
              {draft.resourceCount > draft.resourceLimit && (
                <span
                  className="program-warn"
                  role="img"
                  aria-label={`Freezes the program: no new resources until the count drops below ${String(draft.resourceLimit)}.`}
                  title={`Freezes the program — no new resources until the count drops below ${String(draft.resourceLimit)}.`}
                >
                  <TriangleExclamation />
                </span>
              )}
            </div>

            <label
              htmlFor="header"
              title="When checked, FITS headers are kept private during the proprietary period (GOA privateHeader)."
            >
              Private Headers
            </label>
            <Checkbox
              inputId="header"
              checked={draft.privateHeader}
              onChange={(e) => set('privateHeader', Boolean(e.checked))}
            />

            <label title="Program users (typically COIs) flagged as thesis investigators (ProgramUser.thesis) — tracked per investigator, not per program. Read-only here; edit each investigator's record to change it.">
              Thesis
            </label>
            <span className="thesis-list">
              {draft.thesisInvestigators.length > 0 ? draft.thesisInvestigators.join(', ') : 'None'}
            </span>
          </div>

          <h2
            className="awards-title"
            title="Hours awarded to each time-accounting partner, split by science band. Saved via the ODB setAllocations mutation (one allocation per partner × band)."
          >
            Time Awards
          </h2>
          <TimeAwardsGrid allocations={draft.allocations} onChange={(a) => set('allocations', a)} />
        </div>

        <div className="program-right">
          <h2
            className="note-title"
            title="A free-text internal note about this program, visible to staff only — never shown to the PI."
          >
            Private Program Note
          </h2>
          <InputTextarea
            className="private-note"
            value={draft.privateNote}
            onChange={(e) => set('privateNote', e.target.value)}
            placeholder="Internal note (not visible to the PI)…"
          />
        </div>
      </div>

      <div className="program-actions">
        {/* Wrapped in a title-span so the hint shows even while the button is
            disabled (PrimeReact suppresses tooltips on disabled controls). */}
        <span title={dirty ? 'Discard your unsaved edits and revert to the loaded values.' : 'No changes to discard.'}>
          <Button text label="Cancel" icon={<XMark />} disabled={!dirty} onClick={() => setDraft(original)} />
        </span>
        <span
          title={
            dirty
              ? 'Save changes via updatePrograms / updateProposal / setAllocations / setProgramResourceLimit (+ note and contact updates), then reload from the ODB.'
              : 'Nothing to save — edit a field first.'
          }
        >
          <Button
            label="Save"
            icon={<Upload />}
            disabled={!dirty || saving}
            loading={saving}
            onClick={() => void onSave(draft)}
          />
        </span>
      </div>
    </Tile>
  );
}
