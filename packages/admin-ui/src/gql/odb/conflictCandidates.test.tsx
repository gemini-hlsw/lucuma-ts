import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { conflictMocks, observationCandidate, requestCandidate } from '@/test/conflicts';
import { renderWithContext } from '@/test/render';

import { type PositionedSource, useConflictCandidates } from './conflicts';

const source: PositionedSource = {
  id: 'x-125',
  programId: 'p-1',
  raDeg: 30,
  decDeg: -30,
  modeType: 'GMOS_SOUTH_LONG_SLIT',
};

function Harness() {
  const { candidates } = useConflictCandidates(source);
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
    const answers = {
      requests: { matches: [requestCandidate({ id: 'x-9', applicableObservations: [] })] },
      observations: { matches: [observationCandidate({ id: 'o-9' })] },
    };
    const screen = await renderWithContext(<Harness />, { mocks: conflictMocks(source, answers, '2026-12-16') });

    await expect.element(screen.getByTestId('candidates')).toHaveTextContent('x-9 | 0001');
  });
});
