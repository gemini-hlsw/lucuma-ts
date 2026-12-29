import { CombinedGraphQLErrors } from '@apollo/client/errors';
import type { MockedResponseOf } from '@gemini-hlsw/lucuma-common-ui/testing';
import { GraphQLError } from 'graphql';
import { type JSX, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import {
  ARCHIVE_DUPLICATIONS_QUERY,
  type DuplicateSource,
  REFRESH_ARCHIVE_DUPLICATION_MUTATION,
  runLimited,
} from '@/gql/odb/archiveDuplication';
import type { ArchiveDuplicationFieldsFragment } from '@/gql/odb/gen/graphql';
import { file, observation, snapshot, storedMock } from '@/test/archiveDuplications';
import { renderWithContext } from '@/test/render';

import { DuplicatesTable } from './DuplicatesTable';

function refreshMock(
  result: ArchiveDuplicationFieldsFragment | GraphQLError | Error,
  observationId = result instanceof Error ? 'o-1' : result.id,
): MockedResponseOf<typeof REFRESH_ARCHIVE_DUPLICATION_MUTATION> {
  if (result instanceof Error && !(result instanceof GraphQLError))
    return { request: { query: REFRESH_ARCHIVE_DUPLICATION_MUTATION, variables: { observationId } }, error: result };
  return {
    request: { query: REFRESH_ARCHIVE_DUPLICATION_MUTATION, variables: { observationId } },
    result:
      result instanceof GraphQLError
        ? { errors: [result] }
        : {
            data: {
              refreshArchiveDuplication: {
                __typename: 'RefreshArchiveDuplicationResult',
                observation: result,
              },
            },
          },
  };
}

/** A page switching its selection between o-1 and o-2, one request each. */
function Switcher(): JSX.Element {
  const [id, setId] = useState('o-1');
  return (
    <>
      <button type="button" onClick={() => setId((current) => (current === 'o-1' ? 'o-2' : 'o-1'))}>
        Switch
      </button>
      <DuplicatesTable title="Duplicates" sources={[{ id, observationIds: [id] }]} />
    </>
  );
}

const REQUEST: DuplicateSource = { id: 'x-1', observationIds: ['o-1', 'o-2'] };

describe(DuplicatesTable, () => {
  it('shows one row per archive observation, counting a file matched twice once', async () => {
    const shared = file('S1.fits', 'GS-2021A-Q-106-38', 'PASS', 36.8);
    const screen = await renderWithContext(<DuplicatesTable title="Duplicates" sources={[REQUEST]} />, {
      mocks: [
        storedMock(
          ['o-1', 'o-2'],
          [
            observation('o-1', snapshot('CHECKED', [shared, file('S2.fits', 'GS-2021A-Q-106-38', 'USABLE', 36.9)])),
            observation('o-2', snapshot('CHECKED', [shared])),
          ],
        ),
      ],
    });

    const row = screen.getByRole('row', { name: /GS-2021A-Q-106-38/ });
    await expect.element(row.getByRole('cell', { name: '1 / 2', exact: true })).toBeInTheDocument();
    await expect.element(row.getByRole('cell', { name: '36.8″', exact: true })).toBeInTheDocument();
    for (const cell of ['sn2021pfs', '14:03:26.04', '-06:01:50.5', 'GMOS-S', 'B600', '0.58', 'open']) {
      await expect.element(row.getByRole('cell', { name: cell, exact: true })).toBeInTheDocument();
    }
    await expect
      .element(screen.getByRole('link', { name: 'GS-2021A-Q-106-38' }))
      .toHaveAttribute('href', 'https://archive.gemini.edu/searchform/GS-2021A-Q-106-38');
    await expect.element(screen.getByText(/no up-to-date archive search/)).not.toBeInTheDocument();
  });

  it('re-runs the search for unchecked observations and shows what it found', async () => {
    const screen = await renderWithContext(
      <DuplicatesTable title="Duplicates" sources={[{ id: 'x-1', observationIds: ['o-1'] }]} />,
      {
        mocks: [
          storedMock(['o-1'], [observation('o-1', snapshot('NOT_CHECKED'))]),
          refreshMock(observation('o-1', snapshot('CHECKED', [file('S1.fits', 'GS-2021A-Q-106-38', 'PASS', 12)]))),
        ],
      },
    );

    await expect.element(screen.getByText(/^1 observation has no up-to-date archive search\./)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Search the archive' }));

    await expect.element(screen.getByRole('row', { name: /GS-2021A-Q-106-38/ })).toBeInTheDocument();
    await expect.element(screen.getByText(/no up-to-date archive search/)).not.toBeInTheDocument();
  });

  it('offers a re-run for a stale snapshot', async () => {
    const screen = await renderWithContext(
      <DuplicatesTable title="Duplicates" sources={[{ id: 'x-1', observationIds: ['o-1'] }]} />,
      { mocks: [storedMock(['o-1'], [observation('o-1', snapshot('CHECKED', [], { stale: true }))])] },
    );

    await expect.element(screen.getByRole('button', { name: 'Search the archive' })).toBeInTheDocument();
  });

  it('says why the ODB refused to re-run the search', async () => {
    const refusal = 'The Archive Duplication Search cannot be re-run because the proposal has been submitted.';
    const screen = await renderWithContext(
      <DuplicatesTable title="Duplicates" sources={[{ id: 'o-1', observationIds: ['o-1'] }]} />,
      {
        mocks: [
          storedMock(['o-1'], [observation('o-1', snapshot('NOT_CHECKED'))]),
          refreshMock(new GraphQLError(refusal)),
        ],
      },
    );

    await userEvent.click(screen.getByRole('button', { name: 'Search the archive' }));

    await expect.element(screen.getByText(refusal)).toBeInTheDocument();
  });

  it('reports failed, unsearchable, capped and observation-less sources', async () => {
    const screen = await renderWithContext(
      <DuplicatesTable title="Duplicates" sources={[REQUEST, { id: 'x-2', observationIds: [] }]} />,
      {
        mocks: [
          storedMock(
            ['o-1', 'o-2'],
            [
              observation('o-1', snapshot('ERROR', [], { error: 'GOA timed out', saturated: true })),
              observation('o-2', snapshot('NOT_APPLICABLE')),
            ],
          ),
        ],
      },
    );

    await expect.element(screen.getByText('The last search for o-1 failed: GOA timed out')).toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: 'Search the archive' })).toBeInTheDocument();
    await expect.element(screen.getByText(/1 observation can’t be searched/)).toBeInTheDocument();
    await expect.element(screen.getByText('1 of 2 selected has no observations to check.')).toBeInTheDocument();
    await expect.element(screen.getByText(/capped a search at 500 files/)).toBeInTheDocument();
  });

  it('does not call unsearched observations clean', async () => {
    const screen = await renderWithContext(
      <DuplicatesTable title="Duplicates" sources={[{ id: 'x-1', observationIds: ['o-1'] }]} />,
      { mocks: [storedMock(['o-1'], [observation('o-1', snapshot('NOT_CHECKED'))])] },
    );

    await expect.element(screen.getByText('No archive matches to show; see the notes above.')).toBeInTheDocument();
    await expect.element(screen.getByText('No potential duplicates found in the archive.')).not.toBeInTheDocument();
  });

  it('does not call observations that can’t be searched clean', async () => {
    const screen = await renderWithContext(
      <DuplicatesTable title="Duplicates" sources={[{ id: 'x-1', observationIds: ['o-1'] }]} />,
      { mocks: [storedMock(['o-1'], [observation('o-1', snapshot('NOT_APPLICABLE'))])] },
    );

    await expect.element(screen.getByText('No archive matches to show; see the notes above.')).toBeInTheDocument();
  });

  it('notes observations the ODB did not return', async () => {
    const screen = await renderWithContext(<DuplicatesTable title="Duplicates" sources={[REQUEST]} />, {
      mocks: [storedMock(['o-1', 'o-2'], [observation('o-1', snapshot('CHECKED'))])],
    });

    await expect.element(screen.getByText('1 observation could not be found in the ODB.')).toBeInTheDocument();
    await expect.element(screen.getByText('No archive matches to show; see the notes above.')).toBeInTheDocument();
  });

  it('drops the last selection’s refusal when the selection changes', async () => {
    const refusal = 'The Archive Duplication Search cannot be re-run because the proposal has been submitted.';
    const screen = await renderWithContext(<Switcher />, {
      mocks: [
        storedMock(['o-1'], [observation('o-1', snapshot('NOT_CHECKED'))]),
        storedMock(['o-2'], [observation('o-2', snapshot('CHECKED'))]),
        refreshMock(new GraphQLError(refusal)),
      ],
    });
    await userEvent.click(screen.getByRole('button', { name: 'Search the archive' }));
    await expect.element(screen.getByText(refusal)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Switch' }));

    await expect.element(screen.getByText('No potential duplicates found in the archive.')).toBeInTheDocument();
    await expect.element(screen.getByText(refusal)).not.toBeInTheDocument();
  });

  it('keeps each selection’s search to itself', async () => {
    const refusal = 'The Archive Duplication Search cannot be re-run because the proposal has been submitted.';
    // Coming back to o-1 refetches its snapshot; the refetch brings a row, so
    // the test can tell that loading is over and only the search disables.
    const stale = snapshot('CHECKED', [file('S1.fits', 'GS-2021A-Q-1-1', 'PASS', 12)], { stale: true });
    const screen = await renderWithContext(<Switcher />, {
      mocks: [
        storedMock(['o-1'], [observation('o-1', snapshot('NOT_CHECKED'))]),
        { ...storedMock(['o-1'], [observation('o-1', stale)]), maxUsageCount: Infinity },
        { ...storedMock(['o-2'], [observation('o-2', snapshot('NOT_CHECKED'))]), maxUsageCount: Infinity },
        { ...refreshMock(observation('o-1', snapshot('CHECKED'))), delay: Infinity },
        refreshMock(new GraphQLError(refusal), 'o-2'),
      ],
    });
    const search = screen.getByRole('button', { name: 'Search the archive' });

    await userEvent.click(search);
    await expect.element(search).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Switch' }));
    await expect.element(search).toBeEnabled();
    await userEvent.click(search);
    await expect.element(screen.getByText(refusal)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Switch' }));
    await expect.element(screen.getByRole('row', { name: /GS-2021A-Q-1-1/ })).toBeInTheDocument();
    await expect.element(search).toBeDisabled();
    await expect.element(screen.getByText(refusal)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Switch' }));
    await expect.element(screen.getByText(refusal)).toBeInTheDocument();
  });

  it('brings back a selection’s refusal after another selection searched', async () => {
    const refusal = (id: string) => `Observation ${id} is complete; its search cannot be re-run.`;
    // Coming back to a selection refetches its snapshots.
    const screen = await renderWithContext(<Switcher />, {
      mocks: [
        { ...storedMock(['o-1'], [observation('o-1', snapshot('NOT_CHECKED'))]), maxUsageCount: Infinity },
        { ...storedMock(['o-2'], [observation('o-2', snapshot('NOT_CHECKED'))]), maxUsageCount: Infinity },
        refreshMock(new GraphQLError(refusal('o-1')), 'o-1'),
        refreshMock(new GraphQLError(refusal('o-2')), 'o-2'),
      ],
    });
    const search = screen.getByRole('button', { name: 'Search the archive' });

    await userEvent.click(search);
    await expect.element(screen.getByText(refusal('o-1'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Switch' }));
    await userEvent.click(search);
    await expect.element(screen.getByText(refusal('o-2'))).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Switch' }));
    await expect.element(screen.getByText(refusal('o-1'))).toBeInTheDocument();
    await expect.element(screen.getByText(refusal('o-2'))).not.toBeInTheDocument();
  });

  it('shows each archive observation at its nearest file, whichever observation found it first', async () => {
    const screen = await renderWithContext(<DuplicatesTable title="Duplicates" sources={[REQUEST]} />, {
      mocks: [
        storedMock(
          ['o-1', 'o-2'],
          [
            observation(
              'o-1',
              snapshot('CHECKED', [
                file('B1.fits', 'GS-2021A-Q-2-1', 'PASS', '5'),
                file('A2.fits', 'GS-2021A-Q-1-1', 'PASS', 30),
                file('A1.fits', 'GS-2021A-Q-1-1', 'PASS', 50),
              ]),
            ),
            observation(
              'o-2',
              snapshot('CHECKED', [
                file('A1.fits', 'GS-2021A-Q-1-1', 'PASS', '0'),
                file('B1.fits', 'GS-2021A-Q-2-1', 'PASS', 40),
              ]),
            ),
          ],
        ),
      ],
    });

    const a = screen.getByRole('row', { name: /GS-2021A-Q-1-1/ });
    await expect.element(a.getByRole('cell', { name: '2 / 2', exact: true })).toBeInTheDocument();
    await expect.element(a.getByRole('cell', { name: '0.0″', exact: true })).toBeInTheDocument();
    const b = screen.getByRole('row', { name: /GS-2021A-Q-2-1/ });
    await expect.element(b.getByRole('cell', { name: '5.0″', exact: true })).toBeInTheDocument();
    // Nearest first, though the archive listed the 5″ observation first.
    await expect
      .element(screen.getByRole('row').nth(1).getByRole('cell', { name: 'GS-2021A-Q-1-1', exact: true }))
      .toBeInTheDocument();
  });

  it('reports a search that could not be reached apart from the ODB declining it', async () => {
    const screen = await renderWithContext(
      <DuplicatesTable title="Duplicates" sources={[{ id: 'o-1', observationIds: ['o-1'] }]} />,
      {
        mocks: [
          storedMock(['o-1'], [observation('o-1', snapshot('NOT_CHECKED'))]),
          refreshMock(new Error('Failed to fetch')),
        ],
      },
    );

    await userEvent.click(screen.getByRole('button', { name: 'Search the archive' }));

    await expect.element(screen.getByText(/The search could not be run: Failed to fetch/)).toBeInTheDocument();
  });

  it('shows a frozen snapshot read-only', async () => {
    const screen = await renderWithContext(
      <DuplicatesTable title="Duplicates" sources={[{ id: 'o-1', observationIds: ['o-1'] }]} frozen />,
      { mocks: [storedMock(['o-1'], [observation('o-1', snapshot('NOT_CHECKED'))])] },
    );

    await expect.element(screen.getByText('1 observation was not searched before submission.')).toBeInTheDocument();
    await expect.element(screen.getByRole('button', { name: 'Search the archive' })).not.toBeInTheDocument();
  });

  it('names a failure the ODB gave no reason for', async () => {
    const screen = await renderWithContext(
      <DuplicatesTable title="Duplicates" sources={[{ id: 'o-1', observationIds: ['o-1'] }]} />,
      { mocks: [storedMock(['o-1'], [observation('o-1', snapshot('ERROR'))])] },
    );

    await expect
      .element(screen.getByText('The last search for o-1 failed: no reason was reported'))
      .toBeInTheDocument();
  });

  it('says when the ODB’s page was full rather than calling the rest missing or clean', async () => {
    const screen = await renderWithContext(<DuplicatesTable title="Duplicates" sources={[REQUEST]} />, {
      mocks: [storedMock(['o-1', 'o-2'], [observation('o-1', snapshot('CHECKED'))], true)],
    });

    await expect.element(screen.getByText('Only the first 1000 observations were checked.')).toBeInTheDocument();
    await expect.element(screen.getByText('No archive matches to show; see the notes above.')).toBeInTheDocument();
    await expect.element(screen.getByText(/could not be found in the ODB/)).not.toBeInTheDocument();
  });

  it('does not call a failed load clean', async () => {
    const failed = await renderWithContext(
      <DuplicatesTable title="Duplicates" sources={[{ id: 'x-1', observationIds: ['o-1'] }]} />,
      {
        mocks: [
          {
            request: { query: ARCHIVE_DUPLICATIONS_QUERY, variables: { ids: ['o-1'] } },
            error: new Error('ODB down'),
          },
        ],
      },
    );
    await expect.element(failed.getByText(/Archive results could not be loaded: ODB down/)).toBeInTheDocument();
    await expect.element(failed.getByText('No archive matches to show; see the notes above.')).toBeInTheDocument();
  });

  it('does not call a selection with observation-less requests clean', async () => {
    const empty = await renderWithContext(
      <DuplicatesTable
        title="Duplicates"
        sources={[
          { id: 'x-1', observationIds: ['o-1'] },
          { id: 'x-2', observationIds: [] },
        ]}
      />,
      { mocks: [storedMock(['o-1'], [observation('o-1', snapshot('CHECKED'))])] },
    );
    await expect.element(empty.getByText('1 of 2 selected has no observations to check.')).toBeInTheDocument();
    await expect.element(empty.getByText('No archive matches to show; see the notes above.')).toBeInTheDocument();
  });

  it('shows a match without coordinates or separation as dashes', async () => {
    const bare = { ...file('S9.fits', 'GS-2020B-Q-1-1', 'PASS', 0), coordinates: null, distance: null };
    const screen = await renderWithContext(
      <DuplicatesTable title="Duplicates" sources={[{ id: 'x-1', observationIds: ['o-1'] }]} />,
      { mocks: [storedMock(['o-1'], [observation('o-1', snapshot('CHECKED', [bare]))])] },
    );

    const row = screen.getByRole('row', { name: /GS-2020B-Q-1-1/ });
    await expect.element(row).toBeInTheDocument();
    // RA, Dec and Sep.
    expect(row.getByRole('cell', { name: '—', exact: true }).elements()).toHaveLength(3);
  });
});

describe(runLimited, () => {
  it('runs at most the limit at once and sorts refusals from failures', async () => {
    let running = 0;
    let peak = 0;
    const outcome = await runLimited(['a', 'b', 'c', 'd', 'e', 'f'], 2, async (item) => {
      running += 1;
      peak = Math.max(peak, running);
      await Promise.resolve();
      running -= 1;
      if (item === 'a') throw new CombinedGraphQLErrors({ errors: [{ message: 'frozen' }] });
      if (item === 'b') throw new Error('offline');
    });

    expect(peak).toBe(2);
    expect(outcome).toEqual({ declined: ['frozen'], failed: ['offline'] });
  });

  it('counts a task that throws before returning a promise as failed', async () => {
    const outcome = await runLimited(['a'], 1, () => {
      throw new Error('bad input');
    });

    expect(outcome).toEqual({ declined: [], failed: ['bad input'] });
  });

  it('keeps nothing from tasks that succeed', async () => {
    const outcome = await runLimited(['a', 'b'], 4, () => Promise.resolve());

    expect(outcome).toEqual({ declined: [], failed: [] });
  });
});
