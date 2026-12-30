import { describe, expect, it } from 'vitest';

import { observationItem, proposalCall } from '@/test/factories';

import type { GroupElementItemFragment, ProposalItemFragment } from './gen/graphql';
import { mapProposals } from './proposals';

function specialProgram(overrides: Partial<ProposalItemFragment>): ProposalItemFragment {
  return {
    __typename: 'Program',
    id: 'p-110',
    name: 'F2 telluric test',
    description: 'This is for testing F2 telluric generation.',
    proposalStatus: 'SUBMITTED',
    pi: {
      __typename: 'ProgramUser',
      id: 'm-pi',
      user: {
        __typename: 'User',
        id: 'u-pi',
        profile: { __typename: 'UserProfile', givenName: 'Bryan', familyName: 'Miller' },
      },
      partnerLink: { __typename: 'HasGeminiPartner', geminiPartner: 'US' },
    },
    allocations: [],
    proposal: {
      __typename: 'Proposal',
      reference: { __typename: 'ProposalReference', label: 'G-2027B-0042' },
      call: proposalCall('c-1', '2027B Special', '2027-06-30T22:00:00Z'),
      gemini: { __typename: 'DirectorsTime', scienceSubtype: 'DIRECTORS_TIME' },
    },
    observations: { __typename: 'ObservationSelectResult', matches: [] },
    allGroupElements: [],
    ...overrides,
  };
}

describe(mapProposals, () => {
  it('projects only special-subtype proposals, with abstract + observation rows', () => {
    const out = mapProposals([
      specialProgram({
        observations: {
          __typename: 'ObservationSelectResult',
          matches: [
            observationItem('o-1db', 'Gaia DR2 2342904698625661824', 0.4),
            observationItem('o-459a', 'HIP 3320', null),
          ],
        },
      }),
      // A regular Queue proposal — excluded even if the ODB's call filter
      // let it through, since the call's type and the proposal's subtype are
      // separate fields.
      specialProgram({
        id: 'p-999',
        proposal: {
          __typename: 'Proposal',
          reference: null,
          call: null,
          gemini: { __typename: 'Queue', scienceSubtype: 'QUEUE' },
        },
      }),
    ]);
    expect(out.length).toBe(1);
    const p = out[0];
    expect(p?.id).toBe('p-110');
    expect(p?.reference).toBe('G-2027B-0042');
    expect(p?.pi).toBe('Bryan Miller');
    expect(p?.abstract).toBe('This is for testing F2 telluric generation.');
    expect(p?.semester).toBe('2027B'); // parsed from the reference label
    expect(p?.activePeriod).toEqual({ start: '2027-08-01', end: '2028-01-31' });
    expect(p?.piPartner).toBe('US');
    expect(p?.call).toEqual({ id: 'c-1', title: '2027B Special', deadline: '2027-06-30T22:00:00Z' });
    // Rows carry the full shared shape; fields absent from the fixture (no
    // sidereal coordinates or mode) degrade to em-dashes.
    expect(p?.observations[0]).toMatchObject({
      id: 'o-1db',
      target: 'Gaia DR2 2342904698625661824',
      ra: '—',
      dec: '—',
      raDeg: null,
      modeType: null,
      instrument: 'Flamingos-2',
      config: 'Flamingos-2',
      hours: 0.4,
    });
    expect(p?.observations[1]).toMatchObject({ id: 'o-459a', target: 'HIP 3320', hours: 0 });
  });

  it('leaves the active period and partner empty when the proposal has no call and the PI no partner', () => {
    const [p] = mapProposals([
      specialProgram({
        pi: {
          __typename: 'ProgramUser',
          id: 'm-pi',
          user: null,
          partnerLink: { __typename: 'HasExchangePartner' },
        },
        proposal: {
          __typename: 'Proposal',
          reference: null,
          call: null,
          gemini: { __typename: 'PoorWeather', scienceSubtype: 'POOR_WEATHER' },
        },
      }),
    ]);
    expect(p?.activePeriod).toBeNull();
    expect(p?.call).toBeNull();
    expect(p?.piPartner).toBeNull();
  });

  it('includes Fast Turnaround proposals with the award already recorded (sc-12124)', () => {
    const [p] = mapProposals([
      specialProgram({
        proposal: {
          ...specialProgram({}).proposal!,
          gemini: { __typename: 'FastTurnaround', scienceSubtype: 'FAST_TURNAROUND' },
        },
        allocations: [
          {
            __typename: 'Allocation',
            category: 'US',
            scienceBand: 'BAND2',
            duration: { __typename: 'TimeSpan', hours: 3 },
          },
        ],
      }),
    ]);
    expect(p?.type).toBe('FAST_TURNAROUND');
    expect(p?.allocations).toEqual([{ category: 'US', scienceBand: 'BAND2', hours: 3 }]);
  });

  it("uses a science observation's telluric-group total for its Time (sc-9598)", () => {
    const telluricGroup: GroupElementItemFragment = {
      __typename: 'GroupElement',
      group: {
        __typename: 'Group',
        id: 'g-tel',
        system: true,
        calibrationRoles: ['TELLURIC'],
        timeEstimateRange: {
          __typename: 'CalculatedCategorizedTimeRange',
          value: {
            __typename: 'CategorizedTimeRange',
            maximum: { __typename: 'CategorizedTime', program: { __typename: 'TimeSpan', hours: 0.53 } },
          },
        },
      },
    };
    // The science observation's own digest is 0.27h, but it sits in a telluric
    // group whose combined estimate is 0.53h — that total is its Time.
    const science = { ...observationItem('o-sci', 'NGC 4038', 0.27), groupId: 'g-tel' };
    const [p] = mapProposals([
      specialProgram({
        observations: { __typename: 'ObservationSelectResult', matches: [science] },
        allGroupElements: [telluricGroup],
      }),
    ]);
    expect(p?.observations[0]).toMatchObject({ id: 'o-sci', hours: 0.5 });
  });
});
