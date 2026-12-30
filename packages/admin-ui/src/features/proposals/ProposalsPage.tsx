import { isNotNullish, type Labelled, NumberInput, useToastApi, when } from '@gemini-hlsw/lucuma-common-ui';
import { AutoComplete } from 'primereact/autocomplete';
import { Dropdown } from 'primereact/dropdown';
import { InputText } from 'primereact/inputtext';
import { type JSX, useMemo, useState } from 'react';

import { DataSourceBadge } from '@/components/DataSourceBadge';
import { ExploreLink } from '@/components/ExploreLink';
import { SearchInput } from '@/components/SearchInput';
import { TimeAwardsGrid } from '@/components/TimeAwardsGrid';
import { useRowSelection } from '@/components/useRowSelection';
import { friendlyError } from '@/gql/errors';
import { useReloadProgramConfigurationRequests, useResolveProposalRequests } from '@/gql/odb/changeRequests';
import type { ProgramPropertiesInput } from '@/gql/odb/gen/graphql';
import { allocationsInput, useAssignContactScientists, useSetAllocations, useUpdateProgram } from '@/gql/odb/programs';
import { mapProposals, useProposals, useSetProposalStatus } from '@/gql/odb/proposals';
import { mapRosterUsers, useUsers } from '@/gql/sso/roster';
import {
  type Allocation,
  type ContactScientist,
  type Proposal,
  type ProposalStatus,
  SPECIAL_PROPOSAL_TYPE_LABEL,
  type SpecialProposalType,
} from '@/gql/types';
import { callOptions } from '@/lib/callOptions';
import { matchesQuery } from '@/lib/search';

import { type Decision, type ReviewColumn, type ReviewItem, ReviewView } from '../review/ReviewView';
import { ProposalConfigurationRequests } from './ProposalConfigurationRequests';
import { useProposalRequests } from './useProposalRequests';

/** A proposal is "resolved" once a decision has been recorded. */
type ReviewProposal = Proposal & ReviewItem;

const COLUMNS: ReviewColumn<ReviewProposal>[] = [
  { header: 'Reference', value: (p) => <ExploreLink reference={p.reference} id={p.id} />, width: '12rem' },
  { header: 'Semester', value: (p) => p.semester, width: '7rem' },
  { header: 'PI', value: (p) => p.pi, width: '13rem' },
  { header: 'Type', value: (p) => SPECIAL_PROPOSAL_TYPE_LABEL[p.type], width: '12rem' },
  { header: 'Call for Proposals', value: (p) => p.call?.title ?? '—', width: '16rem' },
  { header: 'Status', value: (p) => p.status, width: '11rem' },
  { header: 'Title', value: (p) => p.title },
];

const EMPTY: Proposal[] = [];
const NO_IDS: ReadonlySet<string> = new Set();

/** "Show everything" sentinel for the facet dropdowns (a real string — see the
 *  Change Requests view for why null option values misbehave in PrimeReact). */
const ALL = 'ALL';

const STATUS_OPTIONS: Labelled<ProposalStatus | typeof ALL>[] = [
  { label: 'All statuses', value: ALL },
  { label: 'Submitted', value: 'SUBMITTED' },
  { label: 'Accepted', value: 'ACCEPTED' },
  { label: 'Not accepted', value: 'NOT_ACCEPTED' },
  { label: 'Not submitted', value: 'NOT_SUBMITTED' },
];

/** What the reviewer grants alongside acceptance (sc-9092 mockup): the Time
 *  Awards table plus active period, proprietary period, and contact scientists. */
interface AwardDraft {
  allocations: readonly Allocation[];
  activeStart: string;
  activeEnd: string;
  proprietaryMonths: number;
  contactScientists: readonly ContactScientist[];
}

/** One write of an acceptance, named for the toast if it fails. */
interface Step {
  readonly name: string;
  readonly run: () => Promise<unknown>;
}

/** Hours asked for: the sum of the observations' times. */
function requestedHours(p: Proposal): number {
  return p.observations.reduce((s, o) => s + o.hours, 0);
}

/** Whether the award starts from the one already recorded, which only Fast Turnaround does. */
function startsFromRecorded(p: Proposal): boolean {
  return p.type === 'FAST_TURNAROUND' && p.allocations.length > 0;
}

/** The requested time in the one cell its type awards — Director's Time in Band
 *  1, Poor Weather under the PI's partner in Band 4 — rounded to the grid's
 *  tenths so a floating-point sum is not sent with a tail the grid hides. A PI
 *  without a partner leaves the grid for the reviewer.
 *
 *  Fast Turnaround has no such cell: its band comes from the peer review's
 *  ranking, so it starts from any award already recorded, or an empty row for
 *  the PI's partner (sc-12124). */
function defaultAllocations(p: Proposal): readonly Allocation[] {
  if (startsFromRecorded(p)) return p.allocations;
  if (p.type === 'FAST_TURNAROUND') {
    return p.piPartner ? [{ category: p.piPartner, scienceBand: 'BAND1', hours: 0 }] : [];
  }
  const hours = Math.round(requestedHours(p) * 10) / 10;
  if (p.type === 'DIRECTORS_TIME') return [{ category: 'DD', scienceBand: 'BAND1', hours }];
  if (p.piPartner) return [{ category: p.piPartner, scienceBand: 'BAND4', hours }];
  return [];
}

/** The award a proposal starts from, field by field until the reviewer edits it: the call's
 *  active period (sc-11159) and the time `defaultAllocations` gives its type (sc-11161). */
function defaultAward(p: Proposal): AwardDraft {
  return {
    allocations: defaultAllocations(p),
    activeStart: p.activePeriod?.start ?? '',
    activeEnd: p.activePeriod?.end ?? '',
    proprietaryMonths: 12,
    contactScientists: [],
  };
}

/**
 * Proposals view (sc-9092): review & respond to Director's Time, Fast Turnaround
 * and Poor Weather proposals, with status / type / call / semester facets. Accepting sets the status,
 * decides the configuration requests (sc-9595) and applies the award
 * (allocations, periods, contact scientists); rejecting sets NOT_ACCEPTED.
 */
export default function ProposalsPage(): JSX.Element {
  const toast = useToastApi();
  const { data, loading, incomplete, error, refetch } = useProposals();
  const proposals = useMemo(() => (data ? mapProposals(data.programs.matches) : EMPTY), [data]);
  const [setProposalStatus, statusState] = useSetProposalStatus();
  const [setAllocations, allocationsState] = useSetAllocations();
  const [updateProgram, programState] = useUpdateProgram();
  const { assign: assignContactScientists, loading: assigning } = useAssignContactScientists();
  const { resolve: resolveRequests, loading: deciding } = useResolveProposalRequests();
  const reloadRequests = useReloadProgramConfigurationRequests();

  const [statusFilter, setStatusFilter] = useState<ProposalStatus | typeof ALL>(ALL);
  const [typeFilter, setTypeFilter] = useState<SpecialProposalType | typeof ALL>(ALL);
  const [chosenCall, setChosenCall] = useState<string>(ALL);
  const [semesterFilter, setSemesterFilter] = useState<string>(ALL);
  const [search, setSearch] = useState('');

  const calls = useMemo(
    () => callOptions(proposals.filter((p) => typeFilter === ALL || p.type === typeFilter).map((p) => p.call)),
    [proposals, typeFilter],
  );
  // A call the chosen type does not list no longer filters.
  const callFilter = calls.some((c) => c.value === chosenCall) ? chosenCall : ALL;

  // A proposal is "resolved" once its status is a decided one.
  const items: ReviewProposal[] = useMemo(
    () =>
      proposals
        .filter(
          (p) =>
            (statusFilter === ALL || p.status === statusFilter) &&
            (typeFilter === ALL || p.type === typeFilter) &&
            (callFilter === ALL || p.call?.id === callFilter) &&
            (semesterFilter === ALL || p.semester === semesterFilter) &&
            matchesQuery([p.reference, p.pi, p.title], search),
        )
        .map((p) => ({ ...p, resolved: p.status === 'ACCEPTED' || p.status === 'NOT_ACCEPTED' })),
    [proposals, statusFilter, typeFilter, callFilter, semesterFilter, search],
  );
  const semesters = useMemo(() => Array.from(new Set(proposals.map((p) => p.semester))).sort(), [proposals]);

  const [selected, select] = useRowSelection(items, 'id');
  const proposalRequests = useProposalRequests(selected?.id ?? null);
  // A resolve's writes or the list reload in flight; the gaps between them are too short to matter.
  // The requests reload is left out: it would block Reject, and the reloaded row is decided anyway.
  const resolving =
    loading || statusState.loading || deciding || allocationsState.loading || programState.loading || assigning;
  // Unticked request ids per program: denied on Accept.
  const [declined, setDeclined] = useState<ReadonlyMap<string, ReadonlySet<string>>>(new Map());

  // The reviewer's changes to each proposal's award (keyed by program id), over
  // defaults that follow the live data. State, and AwardForm renders from it, so
  // what is submitted at resolve time is always exactly what's on screen — even
  // across Accept/Reject toggles, which unmount and remount the form.
  const [awardEdits, setAwardEdits] = useState<ReadonlyMap<string, Partial<AwardDraft>>>(new Map());
  function awardOf(p: Proposal): AwardDraft {
    return { ...defaultAward(p), ...awardEdits.get(p.id) };
  }

  function boilerplate(p: ReviewProposal, decision: Decision): string {
    return decision === 'ACCEPT'
      ? `Dear ${p.pi},\n\nYour ${SPECIAL_PROPOSAL_TYPE_LABEL[p.type]} proposal "${p.title}" (${p.reference}) has been accepted. The observations will be added to the queue.\n\nRegards,\nGemini Science Operations`
      : `Dear ${p.pi},\n\nAfter review, your ${SPECIAL_PROPOSAL_TYPE_LABEL[p.type]} proposal "${p.title}" (${p.reference}) has not been accepted at this time.\n\nRegards,\nGemini Science Operations`;
  }

  /** Each query shows its own error, so a failed reload isn't reported again. */
  async function reload(acceptedId?: string): Promise<void> {
    await Promise.allSettled([refetch(), ...(acceptedId ? [reloadRequests(acceptedId)] : [])]);
  }

  /** Accept waits for the whole request list; Reject is never blocked. */
  function resolveBlocked(decision: Decision): string | null {
    if (decision === 'REJECT' || proposalRequests.ready) return null;
    const { requestsError, requestsIncomplete } = proposalRequests;
    if (requestsError) return `Could not load this proposal’s configuration requests: ${friendlyError(requestsError)}`;
    if (requestsIncomplete) return 'Could not load all of this proposal’s configuration requests.';
    return 'Waiting for this proposal’s configuration requests to load.';
  }

  /** True once the status is set; false keeps the draft for a retry. */
  async function onResolve(p: ReviewProposal, decision: Decision): Promise<boolean> {
    const steps = decision === 'ACCEPT' ? acceptSteps(p) : [];
    const status = decision === 'ACCEPT' ? 'ACCEPTED' : 'NOT_ACCEPTED';
    const statusSet = await setProposalStatus({ variables: { programId: p.id, status } })
      .then(() => true)
      .catch((err: unknown) => {
        toast.error('Resolve failed', friendlyError(err));
        return false;
      });
    if (!statusSet) return false;
    if (decision === 'REJECT') {
      toast.success('Proposal rejected', p.reference);
      await reload();
      return true;
    }
    // Stop at the first failure, so the reviewer sees exactly which step failed.
    let failed = false;
    for (const step of steps) {
      failed = await step
        .run()
        .then(() => false)
        .catch((err: unknown) => {
          toast.error(`Proposal accepted, but ${step.name} failed`, friendlyError(err));
          return true;
        });
      if (failed) break;
    }
    if (!failed) toast.success('Proposal accepted', p.reference);
    // Also after a failure: it may have partly landed, and Apollo skips refetches after errors.
    await reload(p.id);
    return true;
  }

  /** Accept's steps after the status: the PI's requests, then the award. */
  function acceptSteps(p: ReviewProposal): readonly Step[] {
    const { approved, denied } = proposalRequests.split(declined.get(p.id) ?? NO_IDS);
    const award = awardOf(p);
    const allocations = allocationsInput(award.allocations);
    // A recorded award is written only when edited, so an untouched one keeps the precision the grid
    // rounds away; one edited down to nothing is cleared.
    const setsAllocations = startsFromRecorded(p)
      ? awardEdits.get(p.id)?.allocations !== undefined
      : allocations.length > 0;
    const contactIds = award.contactScientists.map((c) => c.userId).filter(isNotNullish);
    const set: ProgramPropertiesInput = {
      goa: { proprietaryMonths: award.proprietaryMonths },
      ...(award.activeStart ? { activeStart: award.activeStart } : {}),
      ...(award.activeEnd ? { activeEnd: award.activeEnd } : {}),
    };
    // Each run is async, so a synchronous throw fails its step like a rejection.
    return [
      when(approved.length + denied.length > 0, () => ({
        name: 'deciding the configuration requests',
        run: async () => resolveRequests(approved, denied),
      })),
      when(setsAllocations, () => ({
        name: 'setting the time awards',
        run: async () => setAllocations({ variables: { programId: p.id, allocations } }),
      })),
      {
        name: 'setting the active and proprietary periods',
        run: async () => updateProgram({ variables: { programId: p.id, set } }),
      },
      // A fresh award, so contact scientists are only added.
      when(contactIds.length > 0, () => ({
        name: 'assigning the contact scientists',
        run: async () => assignContactScientists(p.id, contactIds),
      })),
    ].filter(isNotNullish);
  }

  const controls = (
    <>
      <Dropdown
        value={statusFilter}
        options={STATUS_OPTIONS}
        onChange={(e) => setStatusFilter(e.value as ProposalStatus | typeof ALL)}
        title="Facet by proposal status — e.g. just the Submitted ones awaiting a decision."
      />
      <Dropdown
        value={typeFilter}
        options={[
          { label: 'All types', value: ALL },
          ...Object.entries(SPECIAL_PROPOSAL_TYPE_LABEL).map(([value, label]) => ({ label, value })),
        ]}
        onChange={(e) => setTypeFilter(e.value as SpecialProposalType | typeof ALL)}
        title="Facet by proposal type — Director's Time, Fast Turnaround or Poor Weather."
      />
      <Dropdown
        value={callFilter}
        options={[{ label: 'All calls', value: ALL }, ...calls]}
        onChange={(e) => setChosenCall(e.value as string)}
        title="Facet by Call for Proposals, most recent deadline first."
      />
      <Dropdown
        value={semesterFilter}
        options={[{ label: 'All semesters', value: ALL }, ...semesters.map((s) => ({ label: s, value: s }))]}
        onChange={(e) => setSemesterFilter(e.value as string)}
        title="Facet by the semester in the proposal reference."
      />
      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Filter reference, PI, or title"
        title="Type to filter the table by proposal reference, PI, or title."
      />
    </>
  );

  return (
    <ReviewView<ReviewProposal>
      title="Proposals"
      blurb="Review & respond to Director’s Time, Fast Turnaround and Poor Weather proposals."
      badge={
        <DataSourceBadge
          loading={loading}
          incomplete={incomplete}
          error={error && friendlyError(error)}
          empty={items.length === 0}
        />
      }
      controls={controls}
      resolving={resolving}
      items={items}
      selected={selected}
      onSelect={select}
      columns={COLUMNS}
      noun="proposal"
      resolveMutation="setProposalStatus; Accept then also decides the configuration requests and applies the award"
      detailTitle={(p) => `${p.reference} · ${p.pi}`}
      renderDetail={(p) => (
        <>
          <dl>
            <dt>Reference</dt>
            <dd>{p.reference}</dd>
            <dt>PI</dt>
            <dd>{p.pi}</dd>
            <dt>Type</dt>
            <dd>{SPECIAL_PROPOSAL_TYPE_LABEL[p.type]}</dd>
          </dl>
          <p className="review-abstract">{p.abstract}</p>
          <ProposalConfigurationRequests
            programId={p.id}
            proposalRequests={proposalRequests}
            declined={declined.get(p.id) ?? NO_IDS}
            onDeclinedChange={(ids) => setDeclined((prev) => new Map(prev).set(p.id, ids))}
            decided={p.resolved}
            locked={resolving}
          />
        </>
      )}
      renderExtra={(p, decision) =>
        when(decision === 'ACCEPT', () => (
          <AwardForm
            key={p.id}
            requested={requestedHours(p)}
            award={awardOf(p)}
            onEdit={(edit) => setAwardEdits((prev) => new Map(prev).set(p.id, { ...prev.get(p.id), ...edit }))}
          />
        ))
      }
      boilerplate={boilerplate}
      resolveBlocked={resolveBlocked}
      onResolve={onResolve}
    />
  );
}

/** The acceptance award editor (sc-9092 mockup): Time Awards grid + active
 *  period, proprietary period, and contact scientists. Controlled — the page
 *  owns the draft, so it survives Accept/Reject toggles and is exactly what
 *  gets submitted at resolve time. */
function AwardForm({
  requested,
  award,
  onEdit,
}: {
  readonly requested: number;
  readonly award: AwardDraft;
  readonly onEdit: (edit: Partial<AwardDraft>) => void;
}): JSX.Element {
  const awarded = award.allocations.reduce((s, a) => s + a.hours, 0);

  // Contact-scientist type-ahead from the SSO roster — the same flow as the
  // Programs view. A roster failure just leaves suggestions empty.
  const { data: rosterData } = useUsers();
  const roster = useMemo(() => (rosterData ? mapRosterUsers(rosterData.users.matches) : []), [rosterData]);
  const [contactSuggestions, setContactSuggestions] = useState<ContactScientist[]>([]);
  function suggestContacts(query: string): void {
    const chosen = new Set(award.contactScientists.map((c) => c.userId));
    setContactSuggestions(
      roster
        .filter((u) => !chosen.has(u.id))
        .filter((u) => matchesQuery([`${u.givenName} ${u.familyName}`, u.email], query))
        .slice(0, 8)
        .map((u) => ({ name: `${u.givenName} ${u.familyName}`, userId: u.id })),
    );
  }

  return (
    <section className="decision-panel">
      <h3 className="review-obs-title">Time Awards</h3>
      <p className="decision-hint">
        {requested.toFixed(1)} hours requested · {awarded.toFixed(1)} awarded — enter each partner’s award by band.
      </p>
      <TimeAwardsGrid allocations={award.allocations} onChange={(a) => onEdit({ allocations: a })} />

      <dl className="decision-fields">
        <dt>
          <label htmlFor="award-start" title="First day the accepted program is active (Program.activeStart).">
            Active Period
          </label>
        </dt>
        <dd className="award-period">
          <InputText
            id="award-start"
            value={award.activeStart}
            placeholder="YYYY-MM-DD"
            onChange={(e) => onEdit({ activeStart: e.target.value })}
          />
          <span>–</span>
          <InputText
            value={award.activeEnd}
            placeholder="YYYY-MM-DD"
            onChange={(e) => onEdit({ activeEnd: e.target.value })}
          />
        </dd>
        <dt>
          <label htmlFor="award-prop" title="Months the data stay proprietary (GOA proprietaryMonths).">
            Proprietary Period
          </label>
        </dt>
        <dd>
          <NumberInput
            inputId="award-prop"
            value={award.proprietaryMonths}
            min={0}
            max={36}
            suffix=" months"
            onValueChange={(e) => onEdit({ proprietaryMonths: e.value ?? 0 })}
          />
        </dd>
        <dt>
          <label
            htmlFor="award-contacts"
            title="Gemini staff assigned as contact scientists when the proposal is accepted (SUPPORT ProgramUser roles). Type a name or email for suggestions from the SSO roster."
          >
            Contact Scientists
          </label>
        </dt>
        <dd>
          <AutoComplete
            inputId="award-contacts"
            multiple
            value={[...award.contactScientists]}
            suggestions={contactSuggestions}
            completeMethod={(e) => suggestContacts(e.query)}
            field="name"
            onChange={(e) => onEdit({ contactScientists: e.value ?? [] })}
            placeholder={award.contactScientists.length === 0 ? 'Add a contact…' : undefined}
          />
        </dd>
      </dl>
    </section>
  );
}
