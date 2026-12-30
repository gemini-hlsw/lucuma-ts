import { describe, expect, it } from 'vitest';

import type { ProposalCall } from '@/gql/types';

import { callOptions } from './callOptions';

const call = (id: string, title: string, deadline: string | null): ProposalCall => ({ id, title, deadline });

describe(callOptions, () => {
  it('lists each call once, most recent deadline first and without a deadline last', () => {
    const july = call('c-1', 'July', '2027-07-31T22:00:00Z');
    const august = call('c-2', 'August', '2027-08-31T22:00:00Z');
    expect(callOptions([call('c-3', 'Draft', null), july, null, august, july])).toEqual([
      { label: 'August', value: 'c-2' },
      { label: 'July', value: 'c-1' },
      { label: 'Draft', value: 'c-3' },
    ]);
  });

  it('tells calls that share a title apart by their deadline', () => {
    expect(
      callOptions([
        call('c-1', 'Fast Turnaround', null),
        call('c-2', 'Fast Turnaround', '2027-08-31T22:00:00Z'),
        call('c-3', 'Poor Weather', '2027-07-31T22:00:00Z'),
      ]).map((o) => o.label),
    ).toEqual(['Fast Turnaround (due 2027-08-31)', 'Poor Weather', 'Fast Turnaround (no deadline)']);
  });
});
