import type { MockedResponseOf } from '@gemini-hlsw/lucuma-common-ui/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithContext } from '@/test/render';

import { CONFLICTS_QUERY, similarModeTypes, useConflictCandidates } from './conflicts';

/** Only answers when `today` is exactly this date. */
const conflictsFor = (today: string): MockedResponseOf<typeof CONFLICTS_QUERY> => ({
  request: {
    query: CONFLICTS_QUERY,
    variables: { modeTypes: [...similarModeTypes('GMOS_SOUTH_LONG_SLIT')].sort(), today },
  },
  result: {
    data: {
      configurationRequests: {
        __typename: 'ConfigurationRequestSelectResult',
        matches: [
          {
            __typename: 'ConfigurationRequest',
            id: 'x-9',
            status: 'REQUESTED',
            applicableObservations: [],
            program: { __typename: 'Program', id: 'p-9', reference: null },
            configuration: { __typename: 'Configuration', target: null, observingMode: null },
          },
        ],
      },
      observations: { __typename: 'ObservationSelectResult', matches: [] },
    },
  },
  maxUsageCount: Number.POSITIVE_INFINITY,
});

function Harness() {
  const { candidates } = useConflictCandidates([{ modeType: 'GMOS_SOUTH_LONG_SLIT' }]);
  return <span data-testid="candidates">{candidates.map((c) => c.detailLabel).join(' | ')}</span>;
}

describe(useConflictCandidates, () => {
  beforeEach(() => {
    // The night of the 16th at Gemini North, but already that of the 17th at Gemini South
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T20:00:00Z') });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps programs that are still active at Gemini North, whatever the browser time zone', async () => {
    const screen = await renderWithContext(<Harness />, { mocks: [conflictsFor('2026-12-16')] });

    await expect.element(screen.getByTestId('candidates')).toHaveTextContent('x-9');
  });
});
