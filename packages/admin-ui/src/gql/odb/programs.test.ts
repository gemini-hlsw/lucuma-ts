import { describe, expect, it } from 'vitest';

import { proposalCall } from '@/test/factories';

import type { Program } from '../types';
import type { ProgramItemFragment } from './gen/graphql';
import {
  allocationsInput,
  mapPrograms,
  programPropertiesInput,
  proposalTypeChanged,
  proposalTypeInput,
} from './programs';

type RawProgramUser = ProgramItemFragment['users'][number];

function programUser(
  id: string,
  role: RawProgramUser['role'],
  thesis: boolean,
  given: string,
  family: string,
): RawProgramUser {
  return {
    __typename: 'ProgramUser',
    id,
    role,
    thesis,
    user: {
      __typename: 'User',
      id: `u-${id}`,
      profile: { __typename: 'UserProfile', givenName: given, familyName: family },
    },
  };
}

function program(overrides: Partial<ProgramItemFragment>): ProgramItemFragment {
  return {
    __typename: 'Program',
    id: 'p-1322',
    name: null,
    resourceCount: 2,
    resourceLimit: 1000,
    proposalStatus: 'ACCEPTED',
    reference: { __typename: 'ScienceProgramReference', label: 'G-2027B-1322-Q' },
    pi: {
      __typename: 'ProgramUser',
      id: 'm-pi',
      user: {
        __typename: 'User',
        id: 'u-pi',
        profile: { __typename: 'UserProfile', givenName: 'Grace', familyName: 'Hopper' },
      },
    },
    active: { __typename: 'DateInterval', start: '1901-01-01', end: '2099-12-31' },
    status: 'INACTIVE',
    explicitStatus: null,
    defaultStatus: 'INACTIVE',
    allocations: [],
    goa: { __typename: 'GoaProperties', proprietaryMonths: 6, privateHeader: true },
    tooActivationCeiling: 'RAPID',
    proposal: {
      __typename: 'Proposal',
      call: null,
      gemini: {
        __typename: 'Queue',
        scienceSubtype: 'QUEUE',
        considerForBand3: 'CONSIDER',
        minPercentTime: 80,
      },
    },
    notes: [],
    users: [],
    ...overrides,
  };
}

describe(mapPrograms, () => {
  it('returns an empty array when there are no matches', () => {
    expect(mapPrograms([])).toEqual([]);
  });

  it('carries the resource count and limit through (sc-9090)', () => {
    const [p] = mapPrograms([program({ resourceCount: 84, resourceLimit: 1000 })]);
    expect(p?.resourceCount).toBe(84);
    expect(p?.resourceLimit).toBe(1000);
  });

  it('keeps a count that has passed its limit rather than clamping it', () => {
    // The ODB allows the limit to be set below the count — the program is
    // frozen, not corrected — so the form has to be able to show that state.
    const [p] = mapPrograms([program({ resourceCount: 84, resourceLimit: 1 })]);
    expect(p?.resourceCount).toBe(84);
    expect(p?.resourceLimit).toBe(1);
  });

  it('projects a Queue program, reading contact scientists from SUPPORT roles and thesis from ProgramUser', () => {
    const [p] = mapPrograms([
      program({
        allocations: [
          {
            __typename: 'Allocation',
            category: 'US',
            scienceBand: 'BAND1',
            duration: { __typename: 'TimeSpan', hours: 12.5 },
          },
          // A non-partner category (sc-9670): Calibration time must map like any
          // other, proving Allocation.category spans TimeAccountingCategory.
          {
            __typename: 'Allocation',
            category: 'CAL',
            scienceBand: 'BAND2',
            duration: { __typename: 'TimeSpan', hours: 4 },
          },
        ],
        notes: [
          { __typename: 'ProgramNote', id: 'n-1', text: 'internal note', isPrivate: true },
          { __typename: 'ProgramNote', id: 'n-2', text: 'PI-visible note', isPrivate: false },
        ],
        users: [
          programUser('m-1', 'PI', false, 'Ada', 'Lovelace'),
          programUser('m-2', 'SUPPORT_PRIMARY', false, 'Bob', 'Contact'),
          programUser('m-3', 'COI', true, 'Cleo', 'Student'),
        ],
      }),
    ]);
    expect(p?.id).toBe('p-1322');
    expect(p?.name).toBe('p-1322 (untitled)'); // name fallback
    expect(p?.reference).toBe('G-2027B-1322-Q');
    expect(p?.pi).toBe('Grace Hopper');
    expect(p?.programClass).toBe('QUEUE');
    expect(p?.programType).toBe('QUEUE');
    expect(p?.tooStatus).toBe('RAPID');
    expect(p?.considerForBand3).toBe(true);
    expect(p?.minPercentTime).toBe(80);
    // Only SUPPORT_PRIMARY/SUPPORT_SECONDARY are contact scientists — not the PI or a plain COI.
    expect(p?.contactScientists).toEqual([{ name: 'Bob Contact', userId: 'u-m-2', programUserId: 'm-2' }]);
    // Thesis is tracked per investigator (ProgramUser.thesis), not per program.
    expect(p?.thesisInvestigators).toEqual(['Cleo Student']);
    expect(p?.privateNote).toBe('internal note');
    expect(p?.privateNoteId).toBe('n-1');
    expect(p?.proprietaryMonths).toBe(6);
    expect(p?.privateHeader).toBe(true);
    // No override → effective status is the derived one, explicitStatus null (sc-10277).
    expect(p?.status).toBe('INACTIVE');
    expect(p?.explicitStatus).toBeNull();
    expect(p?.defaultStatus).toBe('INACTIVE');
    expect(p?.allocations).toEqual([
      { category: 'US', scienceBand: 'BAND1', hours: 12.5 },
      { category: 'CAL', scienceBand: 'BAND2', hours: 4 },
    ]);
  });

  it('carries a staff status override (sc-10277)', () => {
    const [p] = mapPrograms([program({ status: 'COMPLETE', explicitStatus: 'COMPLETE' })]);
    expect(p?.status).toBe('COMPLETE');
    expect(p?.explicitStatus).toBe('COMPLETE');
  });

  it('treats Classical proposals as CLASSICAL with no Band-3 (Queue-only), and a null ceiling as unrestricted', () => {
    const [p] = mapPrograms([
      program({
        tooActivationCeiling: null,
        proposal: {
          __typename: 'Proposal',
          call: null,
          gemini: { __typename: 'Classical', scienceSubtype: 'CLASSICAL', minPercentTime: 90 },
        },
        pi: null,
      }),
    ]);
    expect(p?.programClass).toBe('CLASSICAL');
    expect(p?.programType).toBe('CLASSICAL');
    expect(p?.tooStatus).toBeNull(); // a null ceiling is no restriction, not NONE
    expect(p?.considerForBand3).toBe(false);
    expect(p?.minPercentTime).toBe(90);
    expect(p?.pi).toBe('(unknown PI)');
  });

  it('keeps the real proposal type for non-Queue/Classical subtypes, collapsing only programClass', () => {
    const [p] = mapPrograms([
      program({
        proposal: {
          __typename: 'Proposal',
          call: null,
          gemini: { __typename: 'LargeProgram', scienceSubtype: 'LARGE_PROGRAM' },
        },
      }),
    ]);
    // programType carries the true subtype (sc-9581); programClass still
    // collapses to QUEUE, since the editor only offers Queue/Classical.
    expect(p?.programType).toBe('LARGE_PROGRAM');
    expect(p?.programClass).toBe('QUEUE');
  });

  it("carries the proposal's call with its latest deadline (sc-12124)", () => {
    const { proposal } = program({});
    const call = proposalCall('c-1', '2027B Fast Turnaround', '2027-06-30T22:00:00Z');
    const [p] = mapPrograms([
      program({
        proposal: {
          ...proposal!,
          call: {
            ...call,
            partners: [...call.partners, { ...call.partners[0]!, submissionDeadline: '2027-07-31T22:00:00Z' }],
          },
        },
      }),
    ]);
    expect(p?.call).toEqual({ id: 'c-1', title: '2027B Fast Turnaround', deadline: '2027-07-31T22:00:00Z' });
  });

  it('shows the 1901–2099 sentinel bounds as blank dates, keeps a real range', () => {
    const [sentinel, custom] = mapPrograms([
      program({ id: 'p-1' }),
      program({ id: 'p-2', active: { __typename: 'DateInterval', start: '2027-08-01', end: '2028-02-28' } }),
    ]);
    expect(sentinel?.activeStart).toBe('');
    expect(sentinel?.activeEnd).toBe('');
    expect(custom?.activeStart).toBe('2027-08-01');
    expect(custom?.activeEnd).toBe('2028-02-28');
  });
});

describe(proposalTypeInput, () => {
  const base: Program = {
    id: 'p-1',
    reference: 'R',
    name: 'N',
    resourceCount: 0,
    resourceLimit: 1000,
    pi: 'PI',
    programClass: 'QUEUE',
    programType: 'QUEUE',
    call: null,
    tooStatus: 'RAPID',
    contactScientists: [],
    activeStart: '',
    activeEnd: '',
    status: 'INACTIVE',
    explicitStatus: null,
    defaultStatus: 'INACTIVE',
    proprietaryMonths: 6,
    considerForBand3: true,
    minPercentTime: 75,
    privateHeader: false,
    thesisInvestigators: [],
    allocations: [],
    privateNote: '',
    privateNoteId: null,
  };

  it('builds the queue arm of the oneOf for Queue programs', () => {
    expect(proposalTypeInput(base)).toEqual({
      queue: { minPercentTime: 75, considerForBand3: 'CONSIDER' },
    });
  });

  it('builds the classical arm for Classical programs', () => {
    expect(proposalTypeInput({ ...base, programClass: 'CLASSICAL' })).toEqual({
      classical: { minPercentTime: 75 },
    });
  });
});

describe(proposalTypeChanged, () => {
  // sc-10439: a Director's Time program reaches the editor with its subtype
  // preserved in programType but collapsed to QUEUE in programClass. Saving an
  // edit that leaves the proposal type alone must not send the type block at
  // all, or the ODB rejects the Queue proposal against the Director's Time call.
  const base: Program = {
    id: 'p-1',
    reference: 'R',
    name: 'N',
    pi: 'PI',
    programClass: 'QUEUE',
    programType: 'QUEUE',
    call: null,
    tooStatus: 'RAPID',
    resourceCount: 0,
    resourceLimit: 1000,
    contactScientists: [],
    activeStart: '2027-08-01',
    activeEnd: '2028-02-01',
    status: 'INACTIVE',
    explicitStatus: null,
    defaultStatus: 'INACTIVE',
    proprietaryMonths: 12,
    considerForBand3: true,
    minPercentTime: 75,
    privateHeader: true,
    thesisInvestigators: [],
    allocations: [],
    privateNote: '',
    privateNoteId: null,
  };
  const dd: Program = { ...base, programType: 'DIRECTORS_TIME' };

  it('stays quiet when an unrelated field is edited on a Directors Time program', () => {
    expect(
      proposalTypeChanged(dd, { ...dd, contactScientists: [{ programUserId: 'pu-1', userId: 'u-1', name: 'CS' }] }),
    ).toBe(false);
    expect(proposalTypeChanged(dd, { ...dd, allocations: [{ category: 'US', scienceBand: 'BAND1', hours: 3 }] })).toBe(
      false,
    );
    expect(proposalTypeChanged(dd, { ...dd, privateNote: 'note' })).toBe(false);
  });

  // The ToO ceiling lives on the program, so editing it is a program update,
  // never a proposal-type rewrite.
  it('stays quiet when the ToO ceiling is edited', () => {
    expect(proposalTypeChanged(base, { ...base, tooStatus: 'NONE' })).toBe(false);
    expect(proposalTypeChanged(base, { ...base, tooStatus: null })).toBe(false);
  });

  it('stays quiet when nothing at all changed', () => {
    expect(proposalTypeChanged(base, { ...base })).toBe(false);
  });

  // Every field the Queue branch of `proposalTypeInput` sends, each flipped on
  // its own. The guard compares built payloads, so these also pin down that
  // each field actually reaches the input.
  it.each([
    ['programClass', { programClass: 'CLASSICAL' } as const],
    ['minPercentTime', { minPercentTime: 50 } as const],
    ['considerForBand3', { considerForBand3: false } as const],
  ])('reports a change when %s is edited', (_field, patch) => {
    expect(proposalTypeChanged(base, { ...base, ...patch })).toBe(true);
  });

  // The Classical branch sends only minPercentTime, so a difference in a field
  // it never sends is not a change worth a mutation. The editor disables
  // band-3 off Queue, so this is defence in depth rather than a live path.
  it('ignores fields the Classical branch never sends', () => {
    const classical: Program = { ...base, programClass: 'CLASSICAL', programType: 'CLASSICAL' };
    expect(proposalTypeChanged(classical, { ...classical, considerForBand3: false })).toBe(false);
    expect(proposalTypeChanged(classical, { ...classical, minPercentTime: 50 })).toBe(true);
  });
});

describe(allocationsInput, () => {
  it('sends only positive awards, keeping zero cells as grid-only editing state', () => {
    // Regression: a zeroed cell keeps the category's row visible in the grid;
    // it must not become a zero-duration allocation in the mutation. A
    // non-partner category (ENG, sc-9670) serializes like any other.
    expect(
      allocationsInput([
        { category: 'US', scienceBand: 'BAND1', hours: 0 },
        { category: 'US', scienceBand: 'BAND2', hours: 2.5 },
        { category: 'ENG', scienceBand: 'BAND1', hours: 1.5 },
      ]),
    ).toEqual([
      { category: 'US', scienceBand: 'BAND2', duration: { hours: 2.5 } },
      { category: 'ENG', scienceBand: 'BAND1', duration: { hours: 1.5 } },
    ]);
  });
});

describe(programPropertiesInput, () => {
  const base: Program = {
    id: 'p-1',
    reference: 'R',
    name: 'N',
    resourceCount: 0,
    resourceLimit: 1000,
    pi: 'PI',
    programClass: 'QUEUE',
    programType: 'QUEUE',
    call: null,
    tooStatus: 'NONE',
    contactScientists: [],
    activeStart: '2027-08-01',
    activeEnd: '2028-02-01',
    status: 'INACTIVE',
    explicitStatus: null,
    defaultStatus: 'INACTIVE',
    proprietaryMonths: 12,
    considerForBand3: false,
    minPercentTime: 100,
    privateHeader: true,
    thesisInvestigators: [],
    allocations: [],
    privateNote: '',
    privateNoteId: null,
  };

  it('carries the GOA properties, active period, and status override', () => {
    expect(programPropertiesInput(base, base)).toEqual({
      goa: { proprietaryMonths: 12, privateHeader: true },
      activeStart: '2027-08-01',
      activeEnd: '2028-02-01',
      explicitStatus: null, // no override → clear it back to the derived status
    });
  });

  it('omits blank active dates rather than sending empty strings', () => {
    expect(programPropertiesInput({ ...base, activeStart: '', activeEnd: '' }, base)).toEqual({
      goa: { proprietaryMonths: 12, privateHeader: true },
      explicitStatus: null,
    });
  });

  it('sends the ToO ceiling only when it was edited', () => {
    expect(programPropertiesInput(base, base)).not.toHaveProperty('tooActivationCeiling');
    expect(programPropertiesInput({ ...base, tooStatus: 'INTERRUPTING' }, base)).toMatchObject({
      tooActivationCeiling: 'INTERRUPTING',
    });
  });

  it('sends null to lift the ceiling, since omitting the key would leave the old one in place', () => {
    expect(programPropertiesInput({ ...base, tooStatus: null }, base)).toHaveProperty('tooActivationCeiling', null);
  });

  it('sends an explicit status override when one is set (sc-10277)', () => {
    expect(programPropertiesInput({ ...base, explicitStatus: 'COMPLETE' }, base)).toMatchObject({
      explicitStatus: 'COMPLETE',
    });
  });
});
