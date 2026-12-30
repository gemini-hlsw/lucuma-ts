import type { MockLink } from '@apollo/client/testing';
import { fakeJwt, type MockedResponseOf, standardUser } from '@gemini-hlsw/lucuma-common-ui/testing';
import type { JSX } from 'react';
import { Link, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import type { ProgramItemFragment } from '@/gql/odb/gen/graphql';
import {
  mapPrograms,
  programPropertiesInput,
  PROGRAMS_QUERY,
  proposalTypeInput,
  UPDATE_PROGRAM_MUTATION,
  UPDATE_PROPOSAL_TYPE_MUTATION,
} from '@/gql/odb/programs';
import { exploreProgramUrl } from '@/lib/explore';
import { currentSemester } from '@/lib/semester';
import { emptyRoster, proposalCall } from '@/test/factories';
import { renderWithContext } from '@/test/render';

import ProgramsPage from './ProgramsPage';

const STAFF_TOKEN = fakeJwt(standardUser('staff'));

// The table defaults to the current semester (sc-9582), so the fixture has to
// sit in it — derived, not hardcoded, so this can't rot at the semester turn.
const REFERENCE = `G-${currentSemester()}-0397-D`;
const SECOND_REFERENCE = `G-${currentSemester()}-0398-Q`;
const THIRD_REFERENCE = `G-${currentSemester()}-0499-Q`;

/** A Director's Time program — the shape sc-10439 was reported against. Its
 *  proposal carries no Queue fields, and the mapper collapses the subtype to
 *  QUEUE in `programClass`, which is what made every save send a Queue block. */
const directorsTimeProgram = (): ProgramItemFragment => ({
  __typename: 'Program',
  id: 'p-1532',
  name: '2026-Sep-03 DD',
  proposalStatus: 'ACCEPTED',
  reference: { __typename: 'ScienceProgramReference', label: REFERENCE },
  pi: {
    __typename: 'ProgramUser',
    id: 'm-pi',
    user: {
      __typename: 'User',
      id: 'u-pi',
      profile: { __typename: 'UserProfile', givenName: 'Grace', familyName: 'Hopper' },
    },
  },
  active: { __typename: 'DateInterval', start: '2026-08-01', end: '2027-01-31' },
  status: 'ACTIVE',
  explicitStatus: null,
  defaultStatus: 'ACTIVE',
  tooActivationCeiling: 'NONE',
  resourceCount: 0,
  resourceLimit: 1000,
  allocations: [],
  goa: { __typename: 'GoaProperties', proprietaryMonths: 12, privateHeader: false },
  proposal: {
    __typename: 'Proposal',
    call: null,
    gemini: { __typename: 'DirectorsTime', scienceSubtype: 'DIRECTORS_TIME' },
  },
  notes: [],
  users: [],
});

/** A plain Queue program: the proposal-type fields are editable here, so the
 *  wrappers carry no title. Layout must hold in this case too -- it is the
 *  common one, and a width rule keyed on [title] would silently miss it. */
const queueProgram = (): ProgramItemFragment => ({
  ...directorsTimeProgram(),
  id: 'p-1533',
  proposal: {
    __typename: 'Proposal',
    call: null,
    gemini: {
      __typename: 'Queue',
      scienceSubtype: 'QUEUE',
      minPercentTime: 80,
      considerForBand3: 'CONSIDER',
    },
  },
});

const matchesMock = (...matches: ProgramItemFragment[]): MockedResponseOf<typeof PROGRAMS_QUERY> => ({
  request: { query: PROGRAMS_QUERY, variables: { offset: null } },
  result: { data: { programs: { __typename: 'ProgramSelectResult', matches, hasMore: false } } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

const programsMock = (): MockedResponseOf<typeof PROGRAMS_QUERY> => matchesMock(directorsTimeProgram());
const queueMock = (): MockedResponseOf<typeof PROGRAMS_QUERY> => matchesMock(queueProgram());

const renderPage = (...mocks: MockLink.MockedResponse[]) =>
  renderWithContext(<ProgramsPage />, { token: STAFF_TOKEN, mocks: [emptyRoster(), ...mocks] });

const renderLinked = (programId: string, ...mocks: MockLink.MockedResponse[]) =>
  renderWithContext(<ProgramsPage />, {
    token: STAFF_TOKEN,
    route: `/programs?program=${programId}`,
    mocks: [emptyRoster(), ...mocks],
  });

/** Records whether the proposal-type mutation went out at all. Sending it on a
 *  Director's Time program is the bug: the input is a oneOf, so the block
 *  rewrites the proposal as Queue and the ODB rejects it against the DD call. */
function proposalTypeRecorder(): {
  readonly mock: MockedResponseOf<typeof UPDATE_PROPOSAL_TYPE_MUTATION>;
  sent: boolean;
} {
  const rec: { mock: MockedResponseOf<typeof UPDATE_PROPOSAL_TYPE_MUTATION>; sent: boolean } = {
    sent: false,
    mock: {
      // The variables it would be sent with if the guard were removed: the
      // editor collapses a Director's Time subtype to QUEUE, so this is the
      // Queue block that used to go out and be rejected.
      request: {
        query: UPDATE_PROPOSAL_TYPE_MUTATION,
        variables: { programId: 'p-1532', gemini: proposalTypeInput(mapped()) },
      },
      result: () => {
        rec.sent = true;
        return {
          data: {
            updateProposal: {
              __typename: 'UpdateProposalResult',
              proposal: { __typename: 'Proposal', category: null },
            },
          },
        };
      },
      maxUsageCount: Number.POSITIVE_INFINITY,
    },
  };
  return rec;
}

describe(ProgramsPage, () => {
  it('links the program reference to Explore — sc-11847', async () => {
    const screen = await renderPage(programsMock());
    await expect
      .element(screen.getByRole('link', { name: REFERENCE }))
      .toHaveAttribute('href', exploreProgramUrl(REFERENCE));
  });

  describe('the type and Call for Proposals facets — sc-12124', () => {
    const OLD_REFERENCE = 'G-2019A-0001-F';
    const fastTurnaround = (): ProgramItemFragment => ({
      ...directorsTimeProgram(),
      id: 'p-1600',
      reference: { __typename: 'ScienceProgramReference', label: OLD_REFERENCE },
      proposal: {
        __typename: 'Proposal',
        call: proposalCall('c-1', 'January FT', '2019-01-31T22:00:00Z'),
        gemini: { __typename: 'FastTurnaround', scienceSubtype: 'FAST_TURNAROUND' },
      },
    });
    const queueWithCall = (): ProgramItemFragment => ({
      ...queueProgram(),
      proposal: { ...queueProgram().proposal!, call: proposalCall('c-2', 'Regular Semester', '2019-03-31T22:00:00Z') },
    });
    const open = async (screen: Awaited<ReturnType<typeof renderPage>>, facet: string) =>
      userEvent.click(screen.getByText(facet, { exact: true }).last());

    it('offers Fast Turnaround even when no program has that type', async () => {
      const screen = await renderPage(queueMock());
      await open(screen, 'All types');
      await expect.element(screen.getByRole('option', { name: 'Fast Turnaround' })).toBeVisible();
    });

    it('shows the programs of the chosen call, from whichever semester', async () => {
      const screen = await renderPage(matchesMock(queueWithCall(), fastTurnaround()));
      await expect.element(screen.getByRole('cell', { name: 'Regular Semester' })).toBeVisible();
      await expect.element(screen.getByRole('link', { name: OLD_REFERENCE })).not.toBeInTheDocument();
      await open(screen, 'All calls');
      await userEvent.click(screen.getByRole('option', { name: 'January FT' }));
      await expect.element(screen.getByRole('link', { name: OLD_REFERENCE })).toBeVisible();
      await expect.element(screen.getByRole('cell', { name: 'Regular Semester' })).not.toBeInTheDocument();
    });

    it('offers only calls of the chosen type', async () => {
      const screen = await renderPage(matchesMock(queueWithCall(), fastTurnaround()));
      await open(screen, 'All types');
      await userEvent.click(screen.getByRole('option', { name: 'Fast Turnaround' }));
      await open(screen, 'All calls');
      await expect.element(screen.getByRole('option', { name: 'January FT' })).toBeVisible();
      await expect.element(screen.getByRole('option', { name: 'Regular Semester' })).not.toBeInTheDocument();
    });
  });

  describe('the chosen call against the other facets — sc-12124', () => {
    const OLD_REFERENCE = 'G-2019A-0001-F';
    const older = (): ProgramItemFragment => ({
      ...directorsTimeProgram(),
      id: 'p-1600',
      reference: { __typename: 'ScienceProgramReference', label: OLD_REFERENCE },
      proposal: { ...directorsTimeProgram().proposal!, call: proposalCall('c-1', '2019A DD', '2019-01-31T22:00:00Z') },
    });
    const choose = async (screen: Awaited<ReturnType<typeof renderPage>>, facet: string, option: string) => {
      await userEvent.click(screen.getByText(facet, { exact: true }).last());
      await userEvent.click(screen.getByRole('listbox').getByRole('option', { name: option, exact: true }));
    };

    it('drops a chosen call the chosen type does not list', async () => {
      const screen = await renderPage(matchesMock(queueProgram(), older()));
      await choose(screen, 'All calls', '2019A DD');
      await expect.element(screen.getByRole('link', { name: OLD_REFERENCE })).toBeVisible();
      await choose(screen, 'All types', 'Queue');
      await expect.element(screen.getByRole('link', { name: REFERENCE })).toBeVisible();
    });

    it("widens past a linked program's semester", async () => {
      const screen = await renderLinked('p-1533', matchesMock(queueProgram(), older()));
      await expect.element(screen.getByText(`Selected Program · ${REFERENCE}`)).toBeVisible();
      await choose(screen, 'All calls', '2019A DD');
      await expect.element(screen.getByRole('link', { name: OLD_REFERENCE })).toBeVisible();
    });

    it("keeps the user's own semester choice", async () => {
      const screen = await renderPage(matchesMock(queueProgram(), older()));
      await choose(screen, currentSemester(), 'All semesters');
      await choose(screen, 'All semesters', currentSemester());
      await choose(screen, 'All calls', '2019A DD');
      await expect.element(screen.getByText('No programs match the filters.')).toBeVisible();
    });
  });

  describe('linked from another app', () => {
    const second: ProgramItemFragment = {
      ...queueProgram(),
      reference: { __typename: 'ScienceProgramReference', label: SECOND_REFERENCE },
    };
    const older: ProgramItemFragment = {
      ...queueProgram(),
      reference: { __typename: 'ScienceProgramReference', label: 'G-2019A-0001-Q' },
    };
    /** One page of the list walk: the ODB caps each page, so the newest programs arrive last, and OFFSET_AT
     *  repeats the cursor row. */
    const pageMock = (
      offset: string | null,
      hasMore: boolean,
      ...matches: ProgramItemFragment[]
    ): MockedResponseOf<typeof PROGRAMS_QUERY> => ({
      request: { query: PROGRAMS_QUERY, variables: { offset } },
      result: { data: { programs: { __typename: 'ProgramSelectResult', matches, hasMore } } },
      maxUsageCount: Number.POSITIVE_INFINITY,
    });
    const semesterFacet = (screen: Awaited<ReturnType<typeof renderLinked>>) =>
      screen.container.querySelector<HTMLElement>('.p-dropdown')!;

    it('selects the program the link names, not the first row', async () => {
      const screen = await renderLinked('p-1533', matchesMock(directorsTimeProgram(), second));
      await expect.element(screen.getByText(`Selected Program · ${SECOND_REFERENCE}`)).toBeVisible();
      await expect
        .element(screen.getByRole('row', { name: new RegExp(SECOND_REFERENCE) }))
        .toHaveAttribute('aria-selected', 'true');
      await expect.element(screen.getByText(/is not in this list/)).not.toBeInTheDocument();
    });

    it('lets the user pick another program after following a link', async () => {
      const screen = await renderLinked('p-1533', matchesMock(directorsTimeProgram(), second));
      await expect.element(screen.getByText(`Selected Program · ${SECOND_REFERENCE}`)).toBeVisible();
      await userEvent.click(screen.getByRole('row', { name: new RegExp(REFERENCE) }));
      await expect.element(screen.getByText(`Selected Program · ${REFERENCE}`)).toBeVisible();
    });

    it('keeps the linked program when the Programs rail link drops the query', async () => {
      // The rail's NavLink goes to bare /programs on the same route, so the page stays mounted.
      function Rail(): JSX.Element {
        const { search } = useLocation();
        return <Link to="/programs">{`Programs rail${search}`}</Link>;
      }
      const screen = await renderWithContext(
        <>
          <Rail />
          <ProgramsPage />
        </>,
        {
          token: STAFF_TOKEN,
          route: '/programs?program=p-1533',
          mocks: [emptyRoster(), matchesMock(directorsTimeProgram(), older)],
        },
      );
      await expect.element(screen.getByText('Selected Program · G-2019A-0001-Q')).toBeVisible();
      await userEvent.click(screen.getByRole('link', { name: 'Programs rail?program=p-1533' }));
      await expect.element(screen.getByRole('link', { name: 'Programs rail', exact: true })).toBeVisible();
      await expect.element(screen.getByText('Selected Program · G-2019A-0001-Q')).toBeVisible();
      await expect.element(screen.getByRole('cell', { name: 'G-2019A-0001-Q' })).toBeVisible();
    });

    it('shows a linked program from another semester instead of filtering it out', async () => {
      const screen = await renderLinked('p-1533', matchesMock(directorsTimeProgram(), older));
      await expect.element(screen.getByText('Selected Program · G-2019A-0001-Q')).toBeVisible();
    });

    it("lets the user's own semester choice override the linked program's", async () => {
      const screen = await renderLinked('p-1533', matchesMock(directorsTimeProgram(), older));
      await expect.element(screen.getByText('Selected Program · G-2019A-0001-Q')).toBeVisible();
      await userEvent.click(semesterFacet(screen).querySelector('.p-dropdown-trigger')!);
      await userEvent.click(screen.getByRole('option', { name: currentSemester() }));
      await expect.element(screen.getByRole('cell', { name: REFERENCE })).toBeVisible();
      await expect.element(screen.getByRole('cell', { name: 'G-2019A-0001-Q' })).not.toBeInTheDocument();
    });

    it('widens to all semesters for a linked program whose reference names none', async () => {
      const unreferenced: ProgramItemFragment = { ...queueProgram(), reference: null };
      const screen = await renderLinked('p-1533', matchesMock(directorsTimeProgram(), unreferenced));
      await expect.element(screen.getByText('Selected Program · p-1533')).toBeVisible();
      await expect
        .element(semesterFacet(screen).querySelector<HTMLElement>('.p-dropdown-label'))
        .toHaveTextContent('All semesters');
    });

    it('finds a linked program on a later page of the list', async () => {
      const screen = await renderLinked(
        'p-1533',
        pageMock(null, true, directorsTimeProgram()),
        pageMock('p-1532', false, directorsTimeProgram(), second),
      );
      await expect.element(screen.getByText(`Selected Program · ${SECOND_REFERENCE}`)).toBeVisible();
    });

    it('opens no other program while the linked one has not arrived', async () => {
      const screen = await renderLinked('p-1533', pageMock(null, true, directorsTimeProgram()), {
        ...pageMock('p-1532', false, directorsTimeProgram(), second),
        delay: Number.POSITIVE_INFINITY,
      });
      await expect.element(screen.getByRole('cell', { name: REFERENCE })).toBeVisible();
      await expect.element(screen.getByText(/Selected Program/)).not.toBeInTheDocument();
    });

    it('opens no unchosen program when the linked one arrives and its semester hides the picked row', async () => {
      // The user picks a row from the first page; the linked program then arrives from another semester, the
      // facet follows it, and the picked row is filtered away. Nothing may stand in for it.
      const sameSemester: ProgramItemFragment = {
        ...queueProgram(),
        id: 'p-1534',
        reference: { __typename: 'ScienceProgramReference', label: 'G-2019A-0002-Q' },
      };
      const linkedOlder: ProgramItemFragment = { ...older, id: 'p-1535' };
      const laterPage = Promise.withResolvers<undefined>();
      let requests = 0;
      const screen = await renderWithContext(<ProgramsPage />, {
        token: STAFF_TOKEN,
        route: '/programs?program=p-1535',
        hold: { AdminPrograms: () => (requests++ === 0 ? undefined : laterPage.promise) },
        mocks: [
          emptyRoster(),
          pageMock(null, true, directorsTimeProgram()),
          pageMock('p-1532', false, directorsTimeProgram(), sameSemester, linkedOlder),
        ],
      });
      await userEvent.click(screen.getByRole('row', { name: new RegExp(REFERENCE) }));
      await expect.element(screen.getByText(`Selected Program · ${REFERENCE}`)).toBeVisible();
      laterPage.resolve(undefined);
      await expect.element(screen.getByRole('cell', { name: 'G-2019A-0002-Q' })).toBeVisible();
      await expect.element(screen.getByText(/Selected Program/)).not.toBeInTheDocument();
    });

    it('says so when the linked program is not in the list, and opens no other in its place', async () => {
      const screen = await renderLinked('p-unlisted', matchesMock(directorsTimeProgram(), second));
      await expect.element(screen.getByText(/The linked program \(p-unlisted\) is not in this list\./)).toBeVisible();
      await expect.element(screen.getByText(/Selected Program/)).not.toBeInTheDocument();
    });

    it('does not call a link missing while the list is still loading', async () => {
      const screen = await renderLinked('p-1533', { ...matchesMock(), delay: Number.POSITIVE_INFINITY });
      await expect.element(screen.getByText('Loading programs…')).toBeVisible();
      await expect.element(screen.getByText(/is not in this list/)).not.toBeInTheDocument();
    });

    it('does not call a link missing when the list could not be read to the end', async () => {
      const screen = await renderLinked('p-1533', pageMock(null, true, directorsTimeProgram()), {
        request: { query: PROGRAMS_QUERY, variables: { offset: 'p-1532' } },
        error: new Error('page refused'),
      });
      await expect.element(screen.getByText('List incomplete')).toBeVisible();
      await expect.element(screen.getByText(/is not in this list/)).not.toBeInTheDocument();
    });

    it('does not call a link missing when the list failed to load', async () => {
      const screen = await renderLinked('p-1533', {
        request: { query: PROGRAMS_QUERY, variables: { offset: null } },
        error: new Error('list refused'),
      });
      await expect.element(screen.getByText(/list refused/).first()).toBeVisible();
      await expect.element(screen.getByText(/is not in this list/)).not.toBeInTheDocument();
    });

    it.each([
      ['there is no link', '/programs'],
      ['the link is empty', '/programs?program='],
    ])('starts on the first program, with no notice, when %s', async (_, route) => {
      const screen = await renderWithContext(<ProgramsPage />, {
        token: STAFF_TOKEN,
        route,
        mocks: [emptyRoster(), matchesMock(directorsTimeProgram(), second)],
      });
      await expect.element(screen.getByText(`Selected Program · ${REFERENCE}`)).toBeVisible();
      await expect.element(screen.getByText(/is not in this list/)).not.toBeInTheDocument();
    });
  });

  it('makes the proposal-type fields read-only on a Directors Time program', async () => {
    // The editor can only build the Queue and Classical arms of the oneOf, so
    // editing these on any other subtype would send the wrong arm and be
    // rejected. Read-only is the honest state until there is a type-aware input.
    const screen = await renderPage(programsMock());
    await expect.element(screen.getByRole('spinbutton', { name: /Minimum Time/ })).toBeDisabled();
    await expect.element(screen.getByRole('checkbox', { name: /Consider for Band 3/ })).toBeDisabled();
    // The ToO ceiling belongs to the program, not the proposal type, so it stays
    // editable here.
    await expect.element(screen.getByRole('textbox', { name: /ToO Status/ })).not.toBeDisabled();
    // Class most of all: it selects which arm of the oneOf is sent.
    await expect.element(screen.getByRole('textbox', { name: 'Class', exact: true })).toBeDisabled();
  });

  it('leaves the proposal type alone when an unrelated field is edited (sc-10439)', async () => {
    // Editing anything on a Director's Time program used to send a Queue
    // proposal-type block and fail. Nothing here touches the type, so the
    // mutation must not go out at all.
    const rec = proposalTypeRecorder();
    const draft = { ...mapped(), proprietaryMonths: 13 };
    const screen = await renderPage(
      programsMock(),
      {
        request: {
          query: UPDATE_PROGRAM_MUTATION,
          variables: { programId: 'p-1532', set: programPropertiesInput(draft, mapped()) },
        },
        result: {
          data: {
            updatePrograms: {
              __typename: 'UpdateProgramsResult',
              programs: [{ __typename: 'Program', id: 'p-1532' }],
            },
          },
        },
      },
      rec.mock,
    );

    const months = screen.getByRole('spinbutton', { name: /Proprietary Period/ });
    await expect.element(months).toHaveValue('12');
    await userEvent.fill(months, '13');
    await userEvent.tab();
    await userEvent.click(screen.getByRole('button', { name: /Save/ }));
    await expect.element(screen.getByText(/Program saved/)).toBeInTheDocument();
    expect(rec.sent).toBe(false);
  });

  it('still sends the proposal type when it was edited', async () => {
    // The other half of the guard: skipping an unchanged type must not swallow
    // a real edit. Minimum Time is a Queue field the editor can build.
    let sent = false;
    const original = mapped(queueProgram());
    const draft = { ...original, minPercentTime: 50 };
    const screen = await renderPage(
      queueMock(),
      {
        request: {
          query: UPDATE_PROGRAM_MUTATION,
          variables: { programId: 'p-1533', set: programPropertiesInput(draft, original) },
        },
        result: {
          data: {
            updatePrograms: {
              __typename: 'UpdateProgramsResult',
              programs: [{ __typename: 'Program', id: 'p-1533' }],
            },
          },
        },
      },
      {
        request: {
          query: UPDATE_PROPOSAL_TYPE_MUTATION,
          variables: { programId: 'p-1533', gemini: proposalTypeInput(draft) },
        },
        result: () => {
          sent = true;
          return {
            data: {
              updateProposal: {
                __typename: 'UpdateProposalResult',
                proposal: { __typename: 'Proposal', category: null },
              },
            },
          };
        },
      },
    );

    const minimum = screen.getByRole('spinbutton', { name: /Minimum Time/ });
    await expect.element(minimum).toHaveValue('80');
    await userEvent.fill(minimum, '50');
    await userEvent.tab();
    await userEvent.click(screen.getByRole('button', { name: /Save/ }));
    await expect.element(screen.getByText(/Program saved/)).toBeInTheDocument();
    expect(sent).toBe(true);
  });

  // Wrapping a control in a <span> for its tooltip makes the span the grid
  // child, and the control inside falls back to its content width unless the
  // wrapper hands the column on -- ~56px against a ~569px column. Both cases
  // matter: the wrapper carries a title only while the fields are gated, so a
  // rule keyed on [title] holds here and collapses on an editable program.
  it.each([
    ['gated', programsMock, true],
    ['editable', queueMock, false],
  ])('keeps the wrapped controls flush with the rest of the form (%s)', async (_case, mock, gated) => {
    const screen = await renderPage(mock());
    // Also pins the fixture: a Queue program that rendered gated would measure
    // the wrong case and quietly pass.
    const classField = screen.getByRole('textbox', { name: 'Class', exact: true });
    await expect.element(classField).toBeInTheDocument();
    expect((classField.element() as HTMLInputElement).disabled).toBe(gated);

    const width = (el: Element | null) => {
      if (!el) throw new Error('missing element for width measurement');
      return el.getBoundingClientRect().width;
    };
    const form = document.querySelector('.program-form');
    if (!form) throw new Error('form did not render');
    // The field column itself, not a sibling control: every grid child resolves
    // the same track, so this compares against the width the wrapper is meant
    // to hand on rather than against another element that could drift.
    const reference = width(form.querySelector('.p-autocomplete'));
    expect(reference).toBeGreaterThan(0);

    // Class is the only wrapped dropdown (the ToO ceiling is a program field and
    // needs no wrapper); the other wrapped controls are not dropdowns and the
    // rule does not reach them.
    const dropdowns = [...form.querySelectorAll(':scope > span > .p-dropdown')];
    expect(dropdowns).toHaveLength(1);
    for (const dropdown of dropdowns) {
      // Both read the same grid track, so these are bit-identical rather than
      // merely close; a collapsed dropdown misses by ~500px, not by a pixel.
      expect(width(dropdown.parentElement)).toBe(reference);
      expect(width(dropdown)).toBe(reference);
    }
  });

  it('leaves nothing selected when the selected program is deselected — sc-10137', async () => {
    const screen = await renderPage(programsMock());

    // The first row auto-selects on load, so the editor is open on it.
    const editorField = screen.getByRole('textbox', { name: 'Class', exact: true });
    await expect.element(editorField).toBeInTheDocument();

    // Re-clicking the selected row deselects it; the editor must close rather
    // than snapping back to the first row.
    await userEvent.click(screen.getByRole('row', { name: new RegExp(REFERENCE) }));
    await expect.element(editorField).not.toBeInTheDocument();
  });

  it('falls back to the first shown program when a filter hides the selected one — sc-10137', async () => {
    const program = (id: string, label: string): ProgramItemFragment => ({
      ...queueProgram(),
      id,
      reference: { __typename: 'ScienceProgramReference', label },
    });
    const screen = await renderPage(
      matchesMock(directorsTimeProgram(), program('p-1533', SECOND_REFERENCE), program('p-1534', THIRD_REFERENCE)),
    );

    await userEvent.click(screen.getByRole('row', { name: new RegExp(THIRD_REFERENCE) }));
    await expect.element(screen.getByText(`Selected Program · ${THIRD_REFERENCE}`)).toBeInTheDocument();

    // Filtering the selected program out, with two programs left, moves the
    // editor to the first of them — never to a row the user can't see, and not
    // to an empty panel (only an explicit deselect empties it).
    await userEvent.fill(screen.getByPlaceholder('Filter reference, PI, or title'), '-039');
    await expect.element(screen.getByRole('cell', { name: SECOND_REFERENCE })).toBeInTheDocument();
    await expect.element(screen.getByText(`Selected Program · ${REFERENCE}`)).toBeInTheDocument();
  });

  it('keeps nothing selected through a filter change after a deselect — sc-10137', async () => {
    const second: ProgramItemFragment = {
      ...queueProgram(),
      reference: { __typename: 'ScienceProgramReference', label: SECOND_REFERENCE },
    };
    const screen = await renderPage(matchesMock(directorsTimeProgram(), second));
    const anyEditor = screen.getByText(/^Selected Program · /);
    await expect.element(anyEditor).toBeInTheDocument();

    await userEvent.click(screen.getByRole('row', { name: new RegExp(REFERENCE) }));
    await expect.element(anyEditor).not.toBeInTheDocument();

    // A deselect is the user's choice, not a missing selection: a filter that
    // changes the rows must not quietly reselect the first remaining one. The
    // deselected row disappearing proves the filter has applied before the
    // editor is checked.
    await userEvent.fill(screen.getByPlaceholder('Filter reference, PI, or title'), SECOND_REFERENCE);
    await expect.element(screen.getByRole('cell', { name: REFERENCE })).not.toBeInTheDocument();
    await expect.element(screen.getByRole('cell', { name: SECOND_REFERENCE })).toBeInTheDocument();
    await expect.element(anyEditor).not.toBeInTheDocument();
  });
});

/** The mapped program a fixture yields, so a save mock can be built from the
 *  same values the page will send. */
function mapped(raw: ProgramItemFragment = directorsTimeProgram()) {
  const [p] = mapPrograms([raw]);
  if (!p) throw new Error('fixture did not map');
  return p;
}
