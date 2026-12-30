import type { MockLink } from '@apollo/client/testing';
import { fakeJwt, type MockedResponseOf, standardUser } from '@gemini-hlsw/lucuma-common-ui/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import {
  PROGRAM_CONFIGURATION_REQUESTS_QUERY,
  PROGRAM_OBSERVATIONS_QUERY,
  RESOLVE_PROPOSAL_REQUESTS_MUTATION,
} from '@/gql/odb/changeRequests';
import type {
  ConfigurationRequestStatus,
  ProposalItemFragment,
  ProposalStatus,
  ScienceBand,
  TimeAccountingCategory,
} from '@/gql/odb/gen/graphql';
import {
  ADD_PROGRAM_USER_MUTATION,
  LINK_USER_MUTATION,
  SET_ALLOCATIONS_MUTATION,
  UPDATE_PROGRAM_MUTATION,
  useAssignContactScientists,
} from '@/gql/odb/programs';
import { PROPOSALS_QUERY, SET_PROPOSAL_STATUS_MUTATION } from '@/gql/odb/proposals';
import { USERS_QUERY } from '@/gql/sso/roster';
import { exploreProgramUrl } from '@/lib/explore';
import { configurationRequest, emptyRoster, observationItem, proposalCall } from '@/test/factories';
import { renderWithContext } from '@/test/render';
import { boxOf, rowBoxes, ticks } from '@/test/requestTable';

import ProposalsPage from './ProposalsPage';

// Real, but replaceable per test to simulate a bug.
vi.mock(import('@/gql/odb/programs'), async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useAssignContactScientists: vi.fn(actual.useAssignContactScientists),
  };
});

const STAFF_TOKEN = fakeJwt(standardUser('staff'));

type Status = Extract<ProposalStatus, 'SUBMITTED' | 'ACCEPTED' | 'NOT_ACCEPTED'>;

const program = (id: string, reference: string, status: Status): ProposalItemFragment => ({
  __typename: 'Program' as const,
  id,
  name: 'A snap of a supernova',
  description: 'Time-critical imaging of a new SN.',
  proposalStatus: status,
  pi: {
    __typename: 'ProgramUser' as const,
    id: 'm-1',
    user: {
      __typename: 'User' as const,
      id: 'u-1',
      profile: { __typename: 'UserProfile' as const, givenName: 'Grace', familyName: 'Hopper' },
    },
    partnerLink: { __typename: 'HasUnspecifiedPartner' as const },
  },
  allocations: [],
  proposal: {
    __typename: 'Proposal' as const,
    reference: { __typename: 'ProposalReference' as const, label: reference },
    call: null,
    gemini: { __typename: 'DirectorsTime' as const, scienceSubtype: 'DIRECTORS_TIME' as const },
  },
  observations: { __typename: 'ObservationSelectResult' as const, matches: [] },
  allGroupElements: [],
});

const proposalsMock = (
  status: Status = 'SUBMITTED',
  withSecond = false,
  first: ProposalItemFragment = program('p-1', 'G-2027B-0042', status),
): MockedResponseOf<typeof PROPOSALS_QUERY> => ({
  request: { query: PROPOSALS_QUERY, variables: { offset: null } },
  // Accepting reloads the list.
  maxUsageCount: Infinity,
  result: {
    data: {
      programs: {
        __typename: 'ProgramSelectResult',
        hasMore: false,
        matches: [first, ...(withSecond ? [program('p-2', 'G-2027B-0043', 'SUBMITTED')] : [])],
      },
    },
  },
});

const requestsAnswer = (
  matches: ReturnType<typeof configurationRequest>[],
  programId = 'p-1',
): MockedResponseOf<typeof PROGRAM_CONFIGURATION_REQUESTS_QUERY> => ({
  request: { query: PROGRAM_CONFIGURATION_REQUESTS_QUERY, variables: { programId, offset: null } },
  // Accepting reloads this program's requests.
  maxUsageCount: Infinity,
  result: {
    data: { configurationRequests: { __typename: 'ConfigurationRequestSelectResult', matches, hasMore: false } },
  },
});

const observationsAnswer = (programId = 'p-1'): MockedResponseOf<typeof PROGRAM_OBSERVATIONS_QUERY> => ({
  request: { query: PROGRAM_OBSERVATIONS_QUERY, variables: { programId, offset: null } },
  result: { data: { observations: { __typename: 'ObservationSelectResult', matches: [], hasMore: false } } },
});

/** The page as staff; it auto-selects the first proposal, whose requests are `requests`. */
const renderPageWith = (
  proposals: MockedResponseOf<typeof PROPOSALS_QUERY>,
  requests: MockedResponseOf<typeof PROGRAM_CONFIGURATION_REQUESTS_QUERY> = requestsAnswer([]),
  ...more: MockLink.MockedResponse[]
) =>
  renderWithContext(<ProposalsPage />, {
    token: STAFF_TOKEN,
    mocks: [proposals, requests, observationsAnswer(), ...more, emptyRoster()],
  });

const renderPage = (
  requests?: MockedResponseOf<typeof PROGRAM_CONFIGURATION_REQUESTS_QUERY>,
  ...more: MockLink.MockedResponse[]
) => renderPageWith(proposalsMock(), requests, ...more);

type Screen = Awaited<ReturnType<typeof renderPage>>;

const statusSet = () => ({
  data: {
    setProposalStatus: {
      __typename: 'SetProposalStatusResult' as const,
      program: { __typename: 'Program' as const, id: 'p-1' },
    },
  },
});

const setStatusMock = (
  status: Extract<ProposalStatus, 'ACCEPTED' | 'NOT_ACCEPTED'>,
): MockedResponseOf<typeof SET_PROPOSAL_STATUS_MUTATION> => ({
  request: { query: SET_PROPOSAL_STATUS_MUTATION, variables: { programId: 'p-1', status } },
  result: statusSet(),
});

const programUpdated = () => ({
  data: {
    updatePrograms: {
      __typename: 'UpdateProgramsResult' as const,
      programs: [{ __typename: 'Program' as const, id: 'p-1' }],
    },
  },
});

const updateProgramMock = (): MockedResponseOf<typeof UPDATE_PROGRAM_MUTATION> => ({
  request: { query: UPDATE_PROGRAM_MUTATION, variables: { programId: 'p-1', set: { goa: { proprietaryMonths: 12 } } } },
  result: programUpdated(),
});

const requestsDecided = (approved: string[], denied: string[]) => {
  const outcome = (ids: string[], status: Extract<ConfigurationRequestStatus, 'APPROVED' | 'DENIED'>) => ({
    __typename: 'UpdateConfigurationRequestsResult' as const,
    requests: ids.map((id) => ({ __typename: 'ConfigurationRequest' as const, id, status, feedback: null })),
  });
  return { data: { approved: outcome(approved, 'APPROVED'), denied: outcome(denied, 'DENIED') } };
};

const resolveRequestsMock = (
  approved: string[],
  denied: string[],
): MockedResponseOf<typeof RESOLVE_PROPOSAL_REQUESTS_MUTATION> => ({
  request: { query: RESOLVE_PROPOSAL_REQUESTS_MUTATION, variables: { approved, denied } },
  result: requestsDecided(approved, denied),
});

const ODB_DOWN = new Error('ODB unavailable');

describe(ProposalsPage, () => {
  beforeEach(() => {
    vi.mocked(useAssignContactScientists).mockReset();
  });

  it('lists special proposals with the master-list columns', async () => {
    const screen = await renderPage();
    await expect.element(screen.getByText('Proposals', { exact: true })).toBeInTheDocument();
    for (const h of ['Reference', 'Semester', 'PI', 'Type', 'Call for Proposals', 'Status', 'Title']) {
      await expect.element(screen.getByText(h, { exact: true })).toBeInTheDocument();
    }
    await expect
      .element(screen.getByRole('link', { name: 'G-2027B-0042' }))
      .toHaveAttribute('href', exploreProgramUrl('G-2027B-0042'));
    await expect.element(screen.getByRole('cell', { name: 'Grace Hopper' })).toBeInTheDocument();
  });

  it('offers status / type / semester facets instead of a resolved toggle', async () => {
    const screen = await renderPage();
    await expect.element(screen.getByText('All statuses').first()).toBeInTheDocument();
    await expect.element(screen.getByText('All types').first()).toBeInTheDocument();
    await expect.element(screen.getByText('All semesters').first()).toBeInTheDocument();
    await expect.element(screen.getByText('Unresolved')).not.toBeInTheDocument();
  });

  describe('the Call for Proposals facet — sc-12124', () => {
    const submitted = (
      n: number,
      gemini: NonNullable<ProposalItemFragment['proposal']>['gemini'],
      call: ReturnType<typeof proposalCall>,
    ): ProposalItemFragment => {
      const base = program(`p-${n}`, `G-2027B-000${n}`, 'SUBMITTED');
      return { ...base, proposal: { ...base.proposal!, call, gemini } };
    };
    const fastTurnaround = { __typename: 'FastTurnaround', scienceSubtype: 'FAST_TURNAROUND' } as const;
    const listMock = (): MockedResponseOf<typeof PROPOSALS_QUERY> => ({
      request: { query: PROPOSALS_QUERY, variables: { offset: null } },
      result: {
        data: {
          programs: {
            __typename: 'ProgramSelectResult',
            hasMore: false,
            matches: [
              submitted(1, fastTurnaround, proposalCall('c-1', 'July FT', '2027-07-31T22:00:00Z')),
              submitted(2, fastTurnaround, proposalCall('c-2', 'August FT', '2027-08-31T22:00:00Z')),
              submitted(
                3,
                { __typename: 'DirectorsTime', scienceSubtype: 'DIRECTORS_TIME' },
                proposalCall('c-3', '2027B DD', '2027-12-31T22:00:00Z'),
              ),
            ],
          },
        },
      },
    });
    const choose = async (screen: Screen, facet: string, option: string) => {
      await userEvent.click(screen.getByText(facet, { exact: true }).last());
      await userEvent.click(screen.getByRole('option', { name: option }));
    };
    const reference = (screen: Screen, n: number) => screen.getByRole('link', { name: `G-2027B-000${n}` });

    it('names the call of each proposal and lists the calls by most recent deadline', async () => {
      const screen = await renderPageWith(listMock());
      await expect.element(screen.getByRole('cell', { name: 'August FT' })).toBeVisible();
      await userEvent.click(screen.getByText('All calls', { exact: true }).last());
      await expect.element(screen.getByRole('option', { name: 'August FT' })).toBeVisible();
      expect(
        screen
          .getByRole('listbox')
          .getByRole('option')
          .elements()
          .map((o) => o.textContent),
      ).toEqual(['All calls', '2027B DD', 'August FT', 'July FT']);
    });

    it('shows only the proposals of the chosen call', async () => {
      const screen = await renderPageWith(listMock());
      await choose(screen, 'All calls', 'July FT');
      await expect.element(reference(screen, 2)).not.toBeInTheDocument();
      await expect.element(reference(screen, 1)).toBeVisible();
    });

    it('offers only calls of the chosen type, and drops a chosen call the type does not list', async () => {
      const screen = await renderPageWith(listMock(), undefined, requestsAnswer([], 'p-3'), observationsAnswer('p-3'));
      await choose(screen, 'All calls', '2027B DD');
      await expect.element(reference(screen, 1)).not.toBeInTheDocument();
      await choose(screen, 'All types', 'Fast Turnaround');
      await expect.element(reference(screen, 1)).toBeVisible();
      await expect.element(reference(screen, 2)).toBeVisible();
      await expect.element(reference(screen, 3)).not.toBeInTheDocument();
      await userEvent.click(screen.getByText('All calls', { exact: true }).last());
      await expect.element(screen.getByRole('option', { name: 'July FT' })).toBeVisible();
      await expect.element(screen.getByRole('option', { name: '2027B DD' })).not.toBeInTheDocument();
    });
  });

  it('leaves nothing selected when the selected row is deselected — sc-10137', async () => {
    const screen = await renderPage();
    const row = screen.getByRole('row', { name: /G-2027B-0042/ });
    await expect.element(row).toBeInTheDocument();

    // The first row auto-selects on load.
    const detail = screen.getByText('G-2027B-0042 · Grace Hopper');
    await expect.element(detail).toBeInTheDocument();

    // A plain re-click toggles the row off (PrimeReact's metaKeySelection=false).
    await userEvent.click(row);
    await expect.element(detail).not.toBeInTheDocument();
  });

  it('offers a roster contact-scientist picker in the award — sc-9624', async () => {
    const screen = await renderPage();
    await userEvent.click(screen.getByRole('button', { name: 'Accept' }));

    await expect.element(screen.getByText('Contact Scientists')).toBeInTheDocument();
    // The roster AutoComplete, not the old free-text Chips.
    const contacts = screen.container.querySelector('#award-contacts');
    expect(contacts, 'contact-scientist input should be rendered').not.toBeNull();
    expect(contacts?.closest('.p-autocomplete')).not.toBeNull();
    expect(contacts?.closest('.p-chips')).toBeNull();
  });

  describe('accepting with configuration requests — sc-9595', () => {
    const requests = () => requestsAnswer([configurationRequest('x-1'), configurationRequest('x-2')]);

    async function accept(screen: Screen) {
      await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
      await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
    }

    /** Accept is chosen, Resolve is disabled, and its hint gives `reason`. */
    async function expectBlocked(screen: Screen, reason: string | RegExp) {
      await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
      await expect.element(screen.getByRole('button', { name: 'Resolve' })).toBeDisabled();
      await expect.element(screen.getByTitle(reason)).toBeInTheDocument();
    }

    it('approves the ticked requests and denies the unticked ones', async () => {
      const screen = await renderPage(
        requests(),
        setStatusMock('ACCEPTED'),
        updateProgramMock(),
        resolveRequestsMock(['x-1'], ['x-2']),
      );
      await userEvent.click(boxOf(screen, 'x-2'));
      await accept(screen);
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
    });

    it('denies every request when all are unticked', async () => {
      const screen = await renderPage(
        requests(),
        setStatusMock('ACCEPTED'),
        updateProgramMock(),
        resolveRequestsMock([], ['x-1', 'x-2']),
      );
      await userEvent.click(boxOf(screen, 'x-1'));
      await userEvent.click(boxOf(screen, 'x-2'));
      await accept(screen);
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
    });

    it('approves every request when none is unticked', async () => {
      const screen = await renderPage(
        requests(),
        setStatusMock('ACCEPTED'),
        updateProgramMock(),
        resolveRequestsMock(['x-1', 'x-2'], []),
      );
      await expect.element(screen.getByText('x-2', { exact: true })).toBeVisible();
      await accept(screen);
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
    });

    it('sends only the pending requests', async () => {
      const screen = await renderPage(
        requestsAnswer([
          configurationRequest('x-1'),
          configurationRequest('x-2', 'DENIED'),
          configurationRequest('x-3', 'WITHDRAWN'),
        ]),
        setStatusMock('ACCEPTED'),
        updateProgramMock(),
        resolveRequestsMock(['x-1'], []),
      );
      await expect.poll(() => rowBoxes(screen).length).toBe(3);
      await accept(screen);
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
    });

    it('leaves the requests alone on Reject', async () => {
      // No requests mutation mock: sending one would fail the resolve.
      const screen = await renderPage(requests(), setStatusMock('NOT_ACCEPTED'));
      await userEvent.click(boxOf(screen, 'x-2'));
      await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
      await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
      await expect.element(screen.getByText('Proposal rejected', { exact: true })).toBeVisible();
    });

    it('stops when the status change fails, keeping the draft for a retry', async () => {
      const decide = vi.fn(() => requestsDecided(['x-1', 'x-2'], []));
      const screen = await renderPage(
        requests(),
        { request: setStatusMock('ACCEPTED').request, error: ODB_DOWN },
        setStatusMock('ACCEPTED'),
        { ...resolveRequestsMock(['x-1', 'x-2'], []), result: decide, maxUsageCount: 2 },
        updateProgramMock(),
      );
      await accept(screen);
      await expect.element(screen.getByText('Resolve failed')).toBeVisible();
      // The retry needs the kept draft, and only it may send the later steps.
      await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
      expect(decide).toHaveBeenCalledTimes(1);
    });

    it('reloads the proposal and its requests after accepting', async () => {
      const screen = await renderPageWith(
        { ...proposalsMock('SUBMITTED'), maxUsageCount: 1 },
        { ...requestsAnswer([configurationRequest('x-1')]), maxUsageCount: 1 },
        setStatusMock('ACCEPTED'),
        resolveRequestsMock(['x-1'], []),
        updateProgramMock(),
        proposalsMock('ACCEPTED'),
        requestsAnswer([configurationRequest('x-1', 'APPROVED')]),
      );
      await accept(screen);
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
      await expect.element(screen.getByRole('cell', { name: 'ACCEPTED' })).toBeVisible();
      await expect.element(screen.getByTitle('Approved')).toBeInTheDocument();
    });

    it('reloads the accepted program’s requests, not the one selected meanwhile', async () => {
      const held = Promise.withResolvers<undefined>();
      const screen = await renderWithContext(<ProposalsPage />, {
        token: STAFF_TOKEN,
        hold: { AdminResolveProposalRequests: held.promise },
        mocks: [
          proposalsMock('SUBMITTED', true),
          { ...requestsAnswer([configurationRequest('x-1')]), maxUsageCount: 1 },
          observationsAnswer(),
          setStatusMock('ACCEPTED'),
          resolveRequestsMock(['x-1'], []),
          updateProgramMock(),
          // Answers p-2 once: reloading it too would go unanswered and fail the test.
          { ...requestsAnswer([], 'p-2'), maxUsageCount: 1 },
          observationsAnswer('p-2'),
          requestsAnswer([configurationRequest('x-1', 'APPROVED')]),
          observationsAnswer(),
          emptyRoster(),
        ],
      });
      await accept(screen);
      await userEvent.click(screen.getByRole('row', { name: /G-2027B-0043/ }));
      await expect.element(screen.getByText('G-2027B-0043 · Grace Hopper')).toBeVisible();
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).not.toBeInTheDocument();

      held.resolve(undefined);
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
      // The buttons unlock once the reload has settled; the other program was not reloaded.
      await expect.element(screen.getByRole('button', { name: 'Accept' })).toBeEnabled();
      expect(screen.getByText(/Could not load/).query()).toBeNull();
      // Reopened, the accepted program shows its outcome.
      await userEvent.click(screen.getByRole('row', { name: /G-2027B-0042/ }));
      await expect.element(screen.getByTitle('Approved')).toBeInTheDocument();
    });

    it('keeps the requests on screen while a two-page reload walks', async () => {
      type RequestStatus = Extract<ConfigurationRequestStatus, 'REQUESTED' | 'APPROVED'>;
      const pageOf = (offset: string | null, status: RequestStatus) => ({
        data: {
          configurationRequests: {
            __typename: 'ConfigurationRequestSelectResult' as const,
            // OFFSET_AT repeats the cursor row.
            matches: (offset === null ? ['x-1'] : ['x-1', 'x-2']).map((id) => configurationRequest(id, status)),
            hasMore: offset === null,
          },
        },
      });
      const page = (
        offset: string | null,
        status: RequestStatus,
        maxUsageCount = 1,
      ): MockedResponseOf<typeof PROGRAM_CONFIGURATION_REQUESTS_QUERY> => ({
        request: { query: PROGRAM_CONFIGURATION_REQUESTS_QUERY, variables: { programId: 'p-1', offset } },
        maxUsageCount,
        result: pageOf(offset, status),
      });
      // Spied on, so the test waits for the reload's walk to finish.
      const lastPage = vi.fn(() => pageOf('x-1', 'APPROVED'));
      const reloadEnd = { ...page('x-1', 'APPROVED', Infinity), result: lastPage };
      const screen = await renderPage(
        page(null, 'REQUESTED'),
        page('x-1', 'REQUESTED'),
        setStatusMock('ACCEPTED'),
        resolveRequestsMock(['x-1', 'x-2'], []),
        updateProgramMock(),
        page(null, 'APPROVED', Infinity),
        reloadEnd,
      );
      await expect.poll(() => rowBoxes(screen).length).toBe(2);
      const dots = () => screen.container.querySelectorAll('.cr-dot').length;
      const counts: number[] = [];
      const observer = new MutationObserver(() => counts.push(dots()));
      observer.observe(screen.container, { subtree: true, childList: true });

      await accept(screen);
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
      await expect.poll(() => lastPage).toHaveBeenCalled();
      await expect.poll(() => screen.container.querySelectorAll('[title="Approved"]').length).toBe(2);
      observer.disconnect();
      expect(counts).not.toContain(0);
    });

    it('locks the decision while a resolve is in flight', async () => {
      const held = Promise.withResolvers<undefined>();
      const setStatus = vi.fn(statusSet);
      const screen = await renderWithContext(<ProposalsPage />, {
        token: STAFF_TOKEN,
        hold: { AdminSetProposalStatus: held.promise },
        mocks: [
          proposalsMock(),
          requests(),
          observationsAnswer(),
          { ...setStatusMock('ACCEPTED'), result: setStatus, maxUsageCount: 2 },
          resolveRequestsMock(['x-1', 'x-2'], []),
          updateProgramMock(),
          emptyRoster(),
        ],
      });
      await accept(screen);
      await expect.element(screen.getByRole('button', { name: 'Reject' })).toBeDisabled();
      (screen.getByRole('button', { name: 'Reject' }).element() as HTMLButtonElement).click();
      expect(screen.container.querySelector<HTMLTextAreaElement>('.review-response')?.value).toMatch(
        /has been accepted/,
      );

      held.resolve(undefined);
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
      expect(setStatus).toHaveBeenCalledTimes(1);
    });

    it('locks the ticks while a resolve is in flight', async () => {
      const held = Promise.withResolvers<undefined>();
      const screen = await renderWithContext(<ProposalsPage />, {
        token: STAFF_TOKEN,
        hold: { AdminSetProposalStatus: held.promise },
        mocks: [
          proposalsMock(),
          requests(),
          observationsAnswer(),
          setStatusMock('ACCEPTED'),
          resolveRequestsMock(['x-1', 'x-2'], []),
          updateProgramMock(),
          emptyRoster(),
        ],
      });
      await expect.poll(() => ticks(screen)).toEqual([true, true]);
      await accept(screen);
      const selectAll = screen.container.querySelector<HTMLInputElement>('thead input[type="checkbox"]')!;
      await expect.poll(() => rowBoxes(screen).map((box) => box.disabled)).toEqual([true, true]);
      expect(selectAll.disabled).toBe(true);
      rowBoxes(screen)[1]!.click();
      selectAll.click();
      expect(ticks(screen)).toEqual([true, true]);

      held.resolve(undefined);
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
    });

    it('keeps the buttons locked until the list shows the decision', async () => {
      const reloaded = Promise.withResolvers<undefined>();
      let loads = 0;
      const screen = await renderWithContext(<ProposalsPage />, {
        token: STAFF_TOKEN,
        // The first load goes through; the reload waits.
        hold: { AdminProposals: () => (++loads > 1 ? reloaded.promise : undefined) },
        mocks: [
          { ...proposalsMock('SUBMITTED'), maxUsageCount: 1 },
          requests(),
          observationsAnswer(),
          setStatusMock('ACCEPTED'),
          resolveRequestsMock(['x-1', 'x-2'], []),
          updateProgramMock(),
          proposalsMock('ACCEPTED'),
          emptyRoster(),
        ],
      });
      await accept(screen);
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
      await expect.element(screen.getByRole('button', { name: 'Accept' })).toBeDisabled();

      reloaded.resolve(undefined);
      await expect.element(screen.getByRole('cell', { name: 'ACCEPTED' })).toBeVisible();
      await expect.element(screen.getByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
    });

    it('does not wait for the observations before Accept', async () => {
      const screen = await renderWithContext(<ProposalsPage />, {
        token: STAFF_TOKEN,
        mocks: [proposalsMock(), requests(), { ...observationsAnswer(), delay: 60_000 }, emptyRoster()],
      });
      await expect.poll(() => rowBoxes(screen).length).toBe(2);
      await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
      await expect.element(screen.getByRole('button', { name: 'Resolve' })).toBeEnabled();
    });

    it('never shows one program’s requests while another’s walk is partial', async () => {
      const bPage = (offset: string | null): MockedResponseOf<typeof PROGRAM_CONFIGURATION_REQUESTS_QUERY> => ({
        request: { query: PROGRAM_CONFIGURATION_REQUESTS_QUERY, variables: { programId: 'p-2', offset } },
        maxUsageCount: Infinity,
        // The second page never arrives within the test.
        ...(offset === null ? {} : { delay: 60_000 }),
        result: {
          data: {
            configurationRequests: {
              __typename: 'ConfigurationRequestSelectResult',
              matches: [configurationRequest('y-1')],
              hasMore: true,
            },
          },
        },
      });
      const screen = await renderWithContext(<ProposalsPage />, {
        token: STAFF_TOKEN,
        mocks: [
          proposalsMock('SUBMITTED', true),
          requestsAnswer([configurationRequest('x-1')]),
          { ...observationsAnswer(), maxUsageCount: Infinity },
          bPage(null),
          bPage('y-1'),
          { ...observationsAnswer('p-2'), maxUsageCount: Infinity },
          emptyRoster(),
        ],
      });
      const open = async (reference: string) => {
        await userEvent.click(screen.getByRole('row', { name: new RegExp(reference) }));
        // The request fixtures' program has no PI, so only the reference is checked.
        await expect.element(screen.getByText(new RegExp(`^${reference} · `))).toBeVisible();
      };
      await expect.element(screen.getByText('x-1', { exact: true })).toBeVisible();
      // Visit B, so its partial first page is cached, then A, then B again.
      await open('G-2027B-0043');
      await open('G-2027B-0042');
      await expect.element(screen.getByText('x-1', { exact: true })).toBeVisible();
      await open('G-2027B-0043');
      // Checked in the commit that shows B: A's list must not stand in for it.
      expect(screen.getByText('x-1', { exact: true }).query()).toBeNull();
    });

    it('reloads the list after rejecting', async () => {
      const screen = await renderPageWith(
        { ...proposalsMock('SUBMITTED'), maxUsageCount: 1 },
        requests(),
        setStatusMock('NOT_ACCEPTED'),
        proposalsMock('NOT_ACCEPTED'),
      );
      await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
      await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
      await expect.element(screen.getByRole('cell', { name: 'NOT_ACCEPTED' })).toBeVisible();
    });

    it.each([
      'AdminResolveProposalRequests',
      'AdminSetAllocations',
      'AdminUpdateProgram',
      'AdminAddContact',
      'AdminLinkContact',
    ])('keeps the decision locked while %s is in flight', async (operation) => {
      const held = Promise.withResolvers<undefined>();
      let reached = false;
      const screen = await renderWithContext(<ProposalsPage />, {
        token: STAFF_TOKEN,
        hold: {
          [operation]: () => {
            reached = true;
            return held.promise;
          },
        },
        mocks: [
          proposalsMock(),
          requests(),
          observationsAnswer(),
          setStatusMock('ACCEPTED'),
          resolveRequestsMock(['x-1', 'x-2'], []),
          roster,
          ...awardMocks([]),
          emptyRoster(),
        ],
      });
      await acceptWithAward(screen);
      await expect.poll(() => reached).toBe(true);
      await expect.element(screen.getByRole('button', { name: 'Reject' })).toBeDisabled();
      held.resolve(undefined);
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
    });

    it('stops at a failed requests step and still reloads', async () => {
      const award = vi.fn(programUpdated);
      // The reloads return the server's state: accepted, with x-1 approved before the error.
      const screen = await renderPageWith(
        { ...proposalsMock('SUBMITTED'), maxUsageCount: 1 },
        { ...requests(), maxUsageCount: 1 },
        setStatusMock('ACCEPTED'),
        { request: resolveRequestsMock(['x-1', 'x-2'], []).request, error: ODB_DOWN },
        { ...updateProgramMock(), result: award },
        proposalsMock('ACCEPTED'),
        requestsAnswer([configurationRequest('x-1', 'APPROVED'), configurationRequest('x-2')]),
      );
      await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
      await expect.element(screen.getByText('Time Awards')).toBeVisible();
      await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
      await expect
        .element(screen.getByText('Proposal accepted, but deciding the configuration requests failed'))
        .toBeVisible();
      await expect.element(screen.getByText('ODB unavailable', { exact: true })).toBeVisible();
      await expect.element(screen.getByRole('cell', { name: 'ACCEPTED' })).toBeVisible();
      await expect.element(screen.getByTitle('Approved')).toBeInTheDocument();
      expect(award).not.toHaveBeenCalled();
      // The award form is for an undecided proposal.
      await expect.element(screen.getByText('Time Awards')).not.toBeInTheDocument();
    });

    it('decides the requests before the award, and names the award step when it fails', async () => {
      const decide = vi.fn(() => requestsDecided(['x-1', 'x-2'], []));
      const screen = await renderPage(
        requests(),
        setStatusMock('ACCEPTED'),
        { ...resolveRequestsMock(['x-1', 'x-2'], []), result: decide },
        { request: updateProgramMock().request, error: ODB_DOWN },
      );
      await accept(screen);
      await expect
        .element(screen.getByText('Proposal accepted, but setting the active and proprietary periods failed'))
        .toBeVisible();
      await expect.element(screen.getByText('ODB unavailable', { exact: true })).toBeVisible();
      expect(decide).toHaveBeenCalledTimes(1);
    });

    it('still accepts, and shows the error, when only the requests reload fails', async () => {
      const screen = await renderPage(
        { ...requests(), maxUsageCount: 1 },
        setStatusMock('ACCEPTED'),
        resolveRequestsMock(['x-1', 'x-2'], []),
        updateProgramMock(),
        { request: requests().request, error: ODB_DOWN, maxUsageCount: Infinity },
      );
      await accept(screen);
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
      await expect.element(screen.getByText(/Could not load this proposal’s configuration requests/)).toBeVisible();
    });

    const roster: MockedResponseOf<typeof USERS_QUERY> = {
      request: { query: USERS_QUERY },
      maxUsageCount: Infinity,
      result: {
        data: {
          users: {
            __typename: 'UserSelectResult',
            hasMore: false,
            matches: [
              {
                __typename: 'User',
                id: 'u-7',
                orcidId: null,
                profile: {
                  __typename: 'UserProfile',
                  givenName: 'Ada',
                  familyName: 'Lovelace',
                  email: 'ada@example.org',
                },
                roles: [],
              },
            ],
          },
        },
      },
    };

    /** Mocks for the award steps, logging each one's name to `log` as it is sent. */
    const awardMocks = (log: string[], failAllocations = false): MockLink.MockedResponse[] => {
      const allocations: MockedResponseOf<typeof SET_ALLOCATIONS_MUTATION> = {
        request: { query: SET_ALLOCATIONS_MUTATION, variables: (v) => v.programId === 'p-1' },
        ...(failAllocations
          ? { error: ODB_DOWN }
          : {
              result: () => {
                log.push('allocations');
                return {
                  data: {
                    setAllocations: {
                      __typename: 'SetAllocationsResult',
                      allocations: [{ __typename: 'Allocation', category: 'CAL' }],
                    },
                  },
                };
              },
            }),
      };
      const addUser: MockedResponseOf<typeof ADD_PROGRAM_USER_MUTATION> = {
        request: { query: ADD_PROGRAM_USER_MUTATION, variables: { programId: 'p-1' } },
        result: () => {
          log.push('contacts');
          return {
            data: {
              addProgramUser: {
                __typename: 'AddProgramUserResult',
                programUser: { __typename: 'ProgramUser', id: 'm-9' },
              },
            },
          };
        },
      };
      const link: MockedResponseOf<typeof LINK_USER_MUTATION> = {
        request: { query: LINK_USER_MUTATION, variables: { programUserId: 'm-9', userId: 'u-7' } },
        result: {
          data: { linkUser: { __typename: 'LinkUserResult', user: { __typename: 'ProgramUser', id: 'm-9' } } },
        },
      };
      return [
        allocations,
        {
          ...updateProgramMock(),
          result: () => {
            log.push('periods');
            return programUpdated();
          },
        },
        addUser,
        link,
      ];
    };

    /** Accept with two hours of Director's Time and Ada Lovelace as contact scientist. */
    async function acceptWithAward(screen: Screen) {
      await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
      await userEvent.fill(screen.getByRole('spinbutton').first(), '2');
      await userEvent.tab();
      await userEvent.fill(screen.container.querySelector('#award-contacts')!, 'Ada');
      await userEvent.click(screen.getByText('Ada Lovelace'));
      await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
    }

    it('runs every step in order', async () => {
      const log: string[] = [];
      const screen = await renderPage(
        requests(),
        setStatusMock('ACCEPTED'),
        {
          ...resolveRequestsMock(['x-1', 'x-2'], []),
          result: () => {
            log.push('requests');
            return requestsDecided(['x-1', 'x-2'], []);
          },
        },
        roster,
        ...awardMocks(log),
      );
      await acceptWithAward(screen);
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
      expect(log).toEqual(['requests', 'allocations', 'periods', 'contacts']);
    });

    it('reports a step that throws at once like any failed step', async () => {
      vi.mocked(useAssignContactScientists).mockImplementation(() => ({
        assign: () => {
          throw new Error('Broken assign');
        },
        loading: false,
      }));
      const screen = await renderPageWith(
        { ...proposalsMock('SUBMITTED'), maxUsageCount: 1 },
        requests(),
        setStatusMock('ACCEPTED'),
        resolveRequestsMock(['x-1', 'x-2'], []),
        roster,
        ...awardMocks([]),
        proposalsMock('ACCEPTED'),
      );
      await acceptWithAward(screen);
      await expect
        .element(screen.getByText('Proposal accepted, but assigning the contact scientists failed'))
        .toBeVisible();
      await expect.element(screen.getByRole('cell', { name: 'ACCEPTED' })).toBeVisible();
    });

    it('stops at the first failed step', async () => {
      const log: string[] = [];
      const screen = await renderPage(undefined, setStatusMock('ACCEPTED'), roster, ...awardMocks(log, true));
      await acceptWithAward(screen);
      await expect.element(screen.getByText('Proposal accepted, but setting the time awards failed')).toBeVisible();
      await expect.element(screen.getByText('ODB unavailable', { exact: true })).toBeVisible();
      expect(log).toEqual([]);
    });

    it('blocks Accept while the requests load', async () => {
      const screen = await renderPage({ ...requests(), delay: 60_000 });
      await expectBlocked(screen, 'Waiting for this proposal’s configuration requests to load.');
    });

    it('blocks Accept while only some pages are in', async () => {
      const page = (
        offset: string | null,
        delay = 0,
      ): MockedResponseOf<typeof PROGRAM_CONFIGURATION_REQUESTS_QUERY> => ({
        request: { query: PROGRAM_CONFIGURATION_REQUESTS_QUERY, variables: { programId: 'p-1', offset } },
        delay,
        result: {
          data: {
            configurationRequests: {
              __typename: 'ConfigurationRequestSelectResult',
              matches: [configurationRequest('x-1')],
              hasMore: true,
            },
          },
        },
      });
      // The second page never arrives within the test.
      const screen = await renderPage(page(null), page('x-1', 60_000));
      await expectBlocked(screen, 'Waiting for this proposal’s configuration requests to load.');
    });

    it('blocks Accept when the page walk cannot finish', async () => {
      // A cursor answered with itself and hasMore stalls the walk (sc-10723).
      const page = (offset: string | null): MockedResponseOf<typeof PROGRAM_CONFIGURATION_REQUESTS_QUERY> => ({
        request: { query: PROGRAM_CONFIGURATION_REQUESTS_QUERY, variables: { programId: 'p-1', offset } },
        result: {
          data: {
            configurationRequests: {
              __typename: 'ConfigurationRequestSelectResult',
              matches: [configurationRequest('x-1')],
              hasMore: true,
            },
          },
        },
      });
      const screen = await renderPage(page(null), page('x-1'));
      await expect.element(screen.getByText(/Could not load this proposal’s configuration requests\./)).toBeVisible();
      await expectBlocked(screen, 'Could not load all of this proposal’s configuration requests.');
    });

    it('blocks Accept with the error when the requests fail to load, but not Reject', async () => {
      const screen = await renderPage({ request: requests().request, error: ODB_DOWN }, setStatusMock('NOT_ACCEPTED'));
      await expect.element(screen.getByText(/Could not load this proposal’s configuration requests/)).toBeVisible();
      await expectBlocked(screen, /^Could not load this proposal’s configuration requests: .*ODB unavailable/);

      await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
      await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
      await expect.element(screen.getByText('Proposal rejected', { exact: true })).toBeVisible();
    });

    it('accepts a proposal with no requests without the requests mutation', async () => {
      const screen = await renderPage(undefined, setStatusMock('ACCEPTED'), updateProgramMock());
      await accept(screen);
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
    });
  });

  describe('the default award — sc-11159, sc-11161', () => {
    const GEMINI_TYPE = {
      DIRECTORS_TIME: { __typename: 'DirectorsTime', scienceSubtype: 'DIRECTORS_TIME' },
      FAST_TURNAROUND: { __typename: 'FastTurnaround', scienceSubtype: 'FAST_TURNAROUND' },
      POOR_WEATHER: { __typename: 'PoorWeather', scienceSubtype: 'POOR_WEATHER' },
    } as const;

    /** A submitted proposal of `type` under a call active over 2027B, one observation per `hours`. */
    const proposal = (
      type: 'DIRECTORS_TIME' | 'FAST_TURNAROUND' | 'POOR_WEATHER',
      pi: ProposalItemFragment['pi'],
      hours: readonly number[] = [1.5],
      overrides: Partial<ProposalItemFragment> = {},
    ) => {
      const base = program('p-1', 'G-2027B-0042', 'SUBMITTED');
      return proposalsMock('SUBMITTED', false, {
        ...base,
        pi,
        proposal: {
          __typename: 'Proposal',
          reference: base.proposal!.reference,
          call: proposalCall('c-1', '2027B Special', '2027-06-30T22:00:00Z'),
          gemini: GEMINI_TYPE[type],
        },
        observations: {
          __typename: 'ObservationSelectResult',
          matches: hours.map((h, i) => observationItem(`o-${i}`, 'SN 2027abc', h)),
        },
        ...overrides,
      });
    };

    const pi = (partnerLink: NonNullable<ProposalItemFragment['pi']>['partnerLink']) => ({
      ...program('p-1', 'G-2027B-0042', 'SUBMITTED').pi!,
      partnerLink,
    });

    const allocationsMock = (
      category: TimeAccountingCategory,
      scienceBand: ScienceBand,
      hours = 1.5,
    ): MockedResponseOf<typeof SET_ALLOCATIONS_MUTATION> => ({
      request: {
        query: SET_ALLOCATIONS_MUTATION,
        variables: { programId: 'p-1', allocations: [{ category, scienceBand, duration: { hours } }] },
      },
      result: {
        data: {
          setAllocations: {
            __typename: 'SetAllocationsResult',
            allocations: [{ __typename: 'Allocation', category }],
          },
        },
      },
    });

    const periodsMock = (activeStart: string): MockedResponseOf<typeof UPDATE_PROGRAM_MUTATION> => ({
      request: {
        query: UPDATE_PROGRAM_MUTATION,
        variables: { programId: 'p-1', set: { goa: { proprietaryMonths: 12 }, activeStart, activeEnd: '2028-01-31' } },
      },
      result: programUpdated(),
    });

    it("gives Director's Time the call's active period and the requested time in Band 1", async () => {
      const screen = await renderPageWith(
        proposal('DIRECTORS_TIME', pi({ __typename: 'HasGeminiPartner', geminiPartner: 'US' })),
        undefined,
        setStatusMock('ACCEPTED'),
        allocationsMock('DD', 'BAND1'),
        periodsMock('2027-08-01'),
      );
      await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
      await expect.element(screen.getByPlaceholder('YYYY-MM-DD').first()).toHaveValue('2027-08-01');
      await expect.element(screen.getByPlaceholder('YYYY-MM-DD').last()).toHaveValue('2028-01-31');
      await expect.element(screen.getByRole('cell', { name: "DD Director's Time" })).toBeVisible();
      await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
    });

    it("gives Poor Weather the requested time in Band 4 under the PI's partner", async () => {
      const screen = await renderPageWith(
        proposal('POOR_WEATHER', pi({ __typename: 'HasGeminiPartner', geminiPartner: 'US' })),
        undefined,
        setStatusMock('ACCEPTED'),
        allocationsMock('US', 'BAND4'),
        periodsMock('2027-08-01'),
      );
      await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
      await expect.element(screen.getByRole('cell', { name: 'US United States' })).toBeVisible();
      await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
    });

    it("gives Fast Turnaround an empty row for the PI's partner, for the reviewer to fill — sc-12124", async () => {
      const screen = await renderPageWith(
        proposal('FAST_TURNAROUND', pi({ __typename: 'HasGeminiPartner', geminiPartner: 'US' })),
        undefined,
        setStatusMock('ACCEPTED'),
        allocationsMock('US', 'BAND2', 2),
        periodsMock('2027-08-01'),
      );
      await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
      await expect.element(screen.getByRole('cell', { name: 'US United States' })).toBeVisible();
      await expect.element(screen.getByText(/1\.5 hours requested · 0\.0 awarded/)).toBeVisible();
      await userEvent.fill(screen.getByRole('spinbutton').nth(1), '2');
      await userEvent.tab();
      await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
    });

    it("gives Director's Time the requested time even when an award is recorded", async () => {
      const screen = await renderPageWith(
        proposal('DIRECTORS_TIME', pi({ __typename: 'HasUnspecifiedPartner' }), [1.5], {
          allocations: [
            {
              __typename: 'Allocation',
              category: 'CA',
              scienceBand: 'BAND2',
              duration: { __typename: 'TimeSpan', hours: 1 },
            },
          ],
        }),
      );
      await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
      await expect.element(screen.getByText(/1\.5 hours requested · 1\.5 awarded/)).toBeVisible();
      await expect.element(screen.getByRole('cell', { name: 'CA Canada' })).not.toBeInTheDocument();
    });

    describe('a Fast Turnaround award already recorded — sc-12124', () => {
      const allocations: ProposalItemFragment['allocations'] = [
        {
          __typename: 'Allocation',
          category: 'CA',
          scienceBand: 'BAND2',
          duration: { __typename: 'TimeSpan', hours: 1.25 },
        },
      ];
      const us = pi({ __typename: 'HasGeminiPartner', geminiPartner: 'US' });
      const recorded = () => proposal('FAST_TURNAROUND', us, [1.5], { allocations });

      it('is shown when it arrives after the reviewer edited another field', async () => {
        const second = program('p-2', 'G-2027B-0043', 'SUBMITTED');
        const listOf = (first: ProposalItemFragment): MockedResponseOf<typeof PROPOSALS_QUERY> => ({
          request: { query: PROPOSALS_QUERY, variables: { offset: null } },
          result: {
            data: { programs: { __typename: 'ProgramSelectResult', hasMore: false, matches: [first, second] } },
          },
        });
        const base = program('p-1', 'G-2027B-0042', 'SUBMITTED');
        const first: ProposalItemFragment = {
          ...base,
          pi: us,
          proposal: {
            ...base.proposal!,
            call: proposalCall('c-1', 'July FT', '2027-07-31T22:00:00Z'),
            gemini: GEMINI_TYPE.FAST_TURNAROUND,
          },
        };
        const screen = await renderPageWith(
          listOf(first),
          undefined,
          listOf({ ...first, allocations }),
          requestsAnswer([], 'p-2'),
          observationsAnswer('p-2'),
          {
            request: { query: SET_PROPOSAL_STATUS_MUTATION, variables: { programId: 'p-2', status: 'NOT_ACCEPTED' } },
            result: statusSet(),
          },
        );
        await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
        await userEvent.fill(screen.getByPlaceholder('YYYY-MM-DD').first(), '2027-09-01');

        // Rejecting the other proposal reloads the list, which now has the award.
        await userEvent.click(screen.getByRole('row', { name: /G-2027B-0043/ }));
        await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
        await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
        await expect.element(screen.getByText('Proposal rejected', { exact: true })).toBeVisible();

        await userEvent.click(screen.getByRole('row', { name: /G-2027B-0042/ }));
        await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
        await expect.element(screen.getByRole('cell', { name: 'CA Canada' })).toBeVisible();
        await expect.element(screen.getByPlaceholder('YYYY-MM-DD').first()).toHaveValue('2027-09-01');
      });

      it('is shown, and left as it is when the reviewer does not edit it', async () => {
        const screen = await renderPageWith(
          recorded(),
          undefined,
          setStatusMock('ACCEPTED'),
          periodsMock('2027-08-01'),
        );
        await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
        await expect.element(screen.getByRole('cell', { name: 'CA Canada' })).toBeVisible();
        await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
        await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
      });

      it('is cleared when the reviewer removes it', async () => {
        const clear = vi.fn(() => ({
          data: { setAllocations: { __typename: 'SetAllocationsResult' as const, allocations: [] } },
        }));
        const cleared: MockedResponseOf<typeof SET_ALLOCATIONS_MUTATION> = {
          request: { query: SET_ALLOCATIONS_MUTATION, variables: { programId: 'p-1', allocations: [] } },
          result: clear,
        };
        const screen = await renderPageWith(
          recorded(),
          undefined,
          setStatusMock('ACCEPTED'),
          cleared,
          periodsMock('2027-08-01'),
        );
        await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
        await userEvent.click(screen.getByTitle(/^Remove /));
        await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
        await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
        expect(clear).toHaveBeenCalledOnce();
      });
    });

    it('leaves the time awards to the reviewer when a Poor Weather PI has no partner', async () => {
      const screen = await renderPageWith(
        proposal('POOR_WEATHER', pi({ __typename: 'HasNonPartner' })),
        undefined,
        setStatusMock('ACCEPTED'),
        periodsMock('2027-08-01'),
      );
      await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
      await expect.element(screen.getByPlaceholder('YYYY-MM-DD').first()).toHaveValue('2027-08-01');
      await expect.element(screen.getByTitle(/^Remove /)).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
    });

    it('sends the requested time as the grid shows it', async () => {
      // 0.1 + 0.2 is 0.30000000000000004 in floating point; the grid shows 0.3.
      const screen = await renderPageWith(
        proposal('DIRECTORS_TIME', pi({ __typename: 'HasUnspecifiedPartner' }), [0.1, 0.2]),
        undefined,
        setStatusMock('ACCEPTED'),
        allocationsMock('DD', 'BAND1', 0.3),
        periodsMock('2027-08-01'),
      );
      await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
      await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
    });

    it("sends the reviewer's hours in place of the default", async () => {
      const screen = await renderPageWith(
        proposal('DIRECTORS_TIME', pi({ __typename: 'HasUnspecifiedPartner' })),
        undefined,
        setStatusMock('ACCEPTED'),
        allocationsMock('DD', 'BAND1', 2),
        periodsMock('2027-08-01'),
      );
      await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
      await userEvent.fill(screen.getByRole('spinbutton').first(), '2');
      await userEvent.tab();
      await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
    });

    it("keeps the reviewer's change to a default", async () => {
      const screen = await renderPageWith(
        proposal('DIRECTORS_TIME', pi({ __typename: 'HasUnspecifiedPartner' })),
        undefined,
        setStatusMock('ACCEPTED'),
        allocationsMock('DD', 'BAND1'),
        periodsMock('2027-09-01'),
      );
      await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
      await userEvent.fill(screen.getByPlaceholder('YYYY-MM-DD').first(), '2027-09-01');
      await userEvent.click(screen.getByRole('button', { name: 'Reject' }));
      await userEvent.click(screen.getByRole('button', { name: 'Accept' }));
      await expect.element(screen.getByPlaceholder('YYYY-MM-DD').first()).toHaveValue('2027-09-01');
      await userEvent.click(screen.getByRole('button', { name: 'Resolve' }));
      await expect.element(screen.getByText('Proposal accepted', { exact: true })).toBeVisible();
    });
  });
});
