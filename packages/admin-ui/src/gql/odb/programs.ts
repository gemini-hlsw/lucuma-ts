/*
 * Programs view (sc-9090): codegen-typed query/mutations + the mapper onto
 * the editable Program shape. See Program's doc comments in types.ts for
 * where each field lives in the schema.
 */
import { useMutation, useQuery } from '@apollo/client/react';
import { parseNumber, useAllPages } from '@gemini-hlsw/lucuma-common-ui';

import type { Allocation, Program } from '../types';
import { mapProposalCall } from './cfp';
import { graphql } from './gen';
import type {
  AllocationInput,
  AllocationItemFragment,
  GeminiProposalTypeInput,
  ProgramItemFragment,
  ProgramPropertiesInput,
} from './gen/graphql';

/** One cell of the time-awards grid, for the Programs and Proposals views. */
export const ALLOCATION_ITEM_FRAGMENT = graphql(`
  fragment AllocationItem on Allocation {
    category
    scienceBand
    duration {
      hours
    }
  }
`);

export const PROGRAM_ITEM_FRAGMENT = graphql(`
  fragment ProgramItem on Program {
    id
    name
    resourceCount
    resourceLimit
    reference {
      label
    }
    proposalStatus
    pi {
      id
      user {
        id
        profile {
          givenName
          familyName
        }
      }
    }
    active {
      start
      end
    }
    # Program status (sc-10277). explicitStatus is the staff override (null =
    # use the date-derived defaultStatus); status is the effective value the
    # dropdown shows when no override is set.
    status
    explicitStatus
    defaultStatus
    allocations {
      ...AllocationItem
    }
    goa {
      proprietaryMonths
      privateHeader
    }
    # The most disruptive ToO activation the program's observations may declare;
    # null means no restriction.
    tooActivationCeiling
    proposal {
      call {
        ...ProposalCall
      }
      gemini {
        __typename
        scienceSubtype
        ... on Queue {
          considerForBand3
          minPercentTime
        }
        ... on Classical {
          minPercentTime
        }
      }
    }
    notes {
      id
      text
      isPrivate
    }
    users {
      id
      role
      thesis
      user {
        id
        profile {
          givenName
          familyName
        }
      }
    }
  }
`);

export const PROGRAMS_QUERY = graphql(`
  query AdminPrograms($offset: ProgramId) {
    programs(WHERE: { proposalStatus: { EQ: ACCEPTED } }, OFFSET_AT: $offset) {
      matches {
        ...ProgramItem
      }
      hasMore
    }
  }
`);

/** The accepted-programs list — cached rows render immediately, refreshed in
 *  background. Saving is multi-step, so pages refetch() once at the end
 *  rather than per mutation. Follows `hasMore` to the last page (`useAllPages`),
 *  as the other lists do: a single capped read dropped the newest programs. */
export function usePrograms() {
  const result = useQuery(PROGRAMS_QUERY, { variables: { offset: null }, fetchPolicy: 'cache-and-network' });
  return useAllPages(result, 'programs');
}

const CONTACT_SCIENTIST_ROLES = new Set(['SUPPORT_PRIMARY', 'SUPPORT_SECONDARY']);

/** The updatePrograms SET for a draft's directly-editable program properties. */
export function programPropertiesInput(draft: Program, original: Program): ProgramPropertiesInput {
  return {
    goa: { proprietaryMonths: draft.proprietaryMonths, privateHeader: draft.privateHeader },
    ...(draft.activeStart ? { activeStart: draft.activeStart } : {}),
    ...(draft.activeEnd ? { activeEnd: draft.activeEnd } : {}),
    // sc-10277: send the status override; null clears it back to the derived
    // status (per the schema's explicitStatus contract).
    explicitStatus: draft.explicitStatus,
    // The ToO ceiling is a program property; null lifts it (no restriction).
    // Sent only when edited: the ODB restricts writing it to staff and, on a
    // change, withdraws ToO triggers above it and recalculates the program.
    ...(draft.tooStatus !== original.tooStatus ? { tooActivationCeiling: draft.tooStatus } : {}),
  };
}

export const UPDATE_PROGRAM_MUTATION = graphql(`
  mutation AdminUpdateProgram($programId: ProgramId!, $set: ProgramPropertiesInput!) {
    updatePrograms(input: { WHERE: { id: { EQ: $programId } }, SET: $set }) {
      programs {
        id
      }
    }
  }
`);

export function useUpdateProgram() {
  return useMutation(UPDATE_PROGRAM_MUTATION);
}

/** Set the program's resource cap.
 *
 *  Separate from `updateProgram` because the ODB exposes it as its own
 *  mutation rather than a field of `ProgramPropertiesInput`, and staff-only
 *  (`requireStaffAccess`) where the properties update is not.
 *
 *  Lowering the cap below the current count is a supported action — it freezes
 *  the program rather than deleting anything — so the ODB answers with the
 *  updated program *and* a `program_resource_limit_exceeded` warning. That is
 *  why the hook reads `errorPolicy: 'all'`: the default would discard the data
 *  and throw, reporting a write that actually landed as a failure. */
export const SET_PROGRAM_RESOURCE_LIMIT_MUTATION = graphql(`
  mutation AdminSetProgramResourceLimit($programId: ProgramId!, $limit: NonNegInt!) {
    setProgramResourceLimit(input: { programId: $programId, limit: $limit }) {
      program {
        id
        resourceCount
        resourceLimit
      }
    }
  }
`);

export function useSetProgramResourceLimit() {
  return useMutation(SET_PROGRAM_RESOURCE_LIMIT_MUTATION, { errorPolicy: 'all' });
}

export const SET_ALLOCATIONS_MUTATION = graphql(`
  mutation AdminSetAllocations($programId: ProgramId!, $allocations: [AllocationInput!]!) {
    setAllocations(input: { programId: $programId, allocations: $allocations }) {
      allocations {
        category
      }
    }
  }
`);

export function useSetAllocations() {
  return useMutation(SET_ALLOCATIONS_MUTATION);
}

/** Time-awards grid rows → `[AllocationInput!]` (hours → TimeSpanInput).
 *  Zero-hour cells are editing state (they keep a partner's grid row alive),
 *  not awards — only positive allocations are sent. */
export function allocationsInput(allocations: readonly Allocation[]): AllocationInput[] {
  return allocations
    .filter((a) => a.hours > 0)
    .map((a) => ({
      category: a.category,
      scienceBand: a.scienceBand,
      duration: { hours: a.hours },
    }));
}

export const UPDATE_PROPOSAL_TYPE_MUTATION = graphql(`
  mutation AdminUpdateProposalType($programId: ProgramId!, $gemini: GeminiProposalTypeInput!) {
    updateProposal(input: { programId: $programId, SET: { gemini: $gemini } }) {
      proposal {
        category
      }
    }
  }
`);

export function useUpdateProposalType() {
  return useMutation(UPDATE_PROPOSAL_TYPE_MUTATION);
}

/** minPercentTime / band-3 edits → `GeminiProposalTypeInput` (a oneOf), keyed
 *  by the program's class. Only Queue proposals carry band-3. */
export function proposalTypeInput(p: Program): GeminiProposalTypeInput {
  return p.programClass === 'QUEUE'
    ? {
        queue: {
          minPercentTime: p.minPercentTime,
          considerForBand3: p.considerForBand3 ? 'CONSIDER' : 'DO_NOT_CONSIDER',
        },
      }
    : { classical: { minPercentTime: p.minPercentTime } };
}

/** Whether an edit touched anything `proposalTypeInput` sends. The proposal
 *  type is a `oneOf`, so there is no "leave it as it is" value: sending the
 *  block at all rewrites the proposal's type. Since the editor collapses every
 *  subtype to Queue or Classical, sending it on an untouched Director's Time
 *  (or Poor Weather, Large Program, …) proposal would rewrite it as a Queue one
 *  and the ODB rejects that against a Director's Time call (sc-10439).
 *
 *  Compared through `proposalTypeInput` rather than field by field, so a field
 *  added to the input can never go unnoticed here and drop a save. */
export function proposalTypeChanged(original: Program, draft: Program): boolean {
  return JSON.stringify(proposalTypeInput(original)) !== JSON.stringify(proposalTypeInput(draft));
}

export const CREATE_PROGRAM_NOTE_MUTATION = graphql(`
  mutation AdminCreatePrivateNote($programId: ProgramId!, $text: NonEmptyString!) {
    createProgramNote(input: { programId: $programId, SET: { title: "Admin note", text: $text, isPrivate: true } }) {
      programNote {
        id
      }
    }
  }
`);

export function useCreateProgramNote() {
  return useMutation(CREATE_PROGRAM_NOTE_MUTATION);
}

export const UPDATE_PROGRAM_NOTE_MUTATION = graphql(`
  mutation AdminUpdatePrivateNote($noteId: ProgramNoteId!, $text: NonEmptyString) {
    updateProgramNotes(input: { WHERE: { id: { EQ: $noteId } }, SET: { text: $text } }) {
      programNotes {
        id
      }
    }
  }
`);

export function useUpdateProgramNote() {
  return useMutation(UPDATE_PROGRAM_NOTE_MUTATION);
}

export const ADD_PROGRAM_USER_MUTATION = graphql(`
  mutation AdminAddContact($programId: ProgramId!) {
    addProgramUser(input: { programId: $programId, role: SUPPORT_PRIMARY, SET: {} }) {
      programUser {
        id
      }
    }
  }
`);

export function useAddProgramUser() {
  return useMutation(ADD_PROGRAM_USER_MUTATION);
}

export const LINK_USER_MUTATION = graphql(`
  mutation AdminLinkContact($programUserId: ProgramUserId!, $userId: UserId!) {
    linkUser(input: { programUserId: $programUserId, userId: $userId }) {
      user {
        id
      }
    }
  }
`);

export function useLinkUser() {
  return useMutation(LINK_USER_MUTATION);
}

export const DELETE_PROGRAM_USER_MUTATION = graphql(`
  mutation AdminRemoveContact($programUserId: ProgramUserId!) {
    deleteProgramUser(input: { programUserId: $programUserId }) {
      result
    }
  }
`);

export function useDeleteProgramUser() {
  return useMutation(DELETE_PROGRAM_USER_MUTATION);
}

/** Assign contact scientists to a program — the Programs editor and the
 *  Proposals award both do this, so the pair lives here rather than in either.
 *
 *  The ODB has no single mutation for it: `addProgramUser` creates a SUPPORT
 *  ProgramUser with no user attached (the slot an invitation would later fill),
 *  and `linkUser` needs that slot's id, so the two calls are ordered by the
 *  schema. Each assignment is independent, so they run concurrently; a failure
 *  in any one rejects, leaving the caller's error handling to report it. */
export function useAssignContactScientists(): {
  assign: (programId: string, userIds: readonly string[]) => Promise<void>;
  loading: boolean;
} {
  const [addProgramUser, { loading: adding }] = useAddProgramUser();
  const [linkUser, { loading: linking }] = useLinkUser();

  const assign = async (programId: string, userIds: readonly string[]): Promise<void> => {
    await Promise.all(
      userIds.map(async (userId) => {
        const res = await addProgramUser({ variables: { programId } });
        const programUserId = res.data?.addProgramUser.programUser.id;
        // The schema makes this non-null, so a missing id means the mutation
        // didn't land — surface it rather than silently skipping the link and
        // leaving an unlinked slot behind.
        if (programUserId === undefined) throw new Error(`Could not add a contact scientist to ${programId}`);
        await linkUser({ variables: { programUserId, userId } });
      }),
    );
  };

  return { assign, loading: adding || linking };
}

/** Allocations as the time-awards grid edits them; one without a band has no cell. */
export function mapAllocations(allocations: readonly AllocationItemFragment[] | null): Allocation[] {
  return (allocations ?? [])
    .filter((a) => a.scienceBand !== null)
    .map((a) => ({
      category: a.category,
      scienceBand: a.scienceBand,
      hours: Math.round(parseNumber(a.duration?.hours ?? 0) * 10) / 10,
    }));
}

/** Map Program rows onto the editable Program view shape. */
export function mapPrograms(matches: readonly ProgramItemFragment[]): Program[] {
  return matches.map((p): Program => {
    // Hide the ODB's sentinel bounds (1901/2099) — they mean "not set yet".
    const activeStart = p.active?.start === '1901-01-01' ? '' : (p.active?.start ?? '');
    const activeEnd = p.active?.end === '2099-12-31' ? '' : (p.active?.end ?? '');

    const proposalType = p.proposal?.gemini;
    const queue = proposalType?.__typename === 'Queue' ? proposalType : null;
    const classical = proposalType?.__typename === 'Classical' ? proposalType : null;

    const contactScientists = p.users
      .filter((u) => CONTACT_SCIENTIST_ROLES.has(u.role))
      .map((u) => ({
        name: [u.user?.profile?.givenName, u.user?.profile?.familyName].filter(Boolean).join(' '),
        userId: u.user?.id,
        programUserId: u.id,
      }))
      .filter((c) => c.name.length > 0);

    const thesisInvestigators = p.users
      .filter((u) => u.thesis === true)
      .map((u) => [u.user?.profile?.givenName, u.user?.profile?.familyName].filter(Boolean).join(' '))
      .filter((name) => name.length > 0);

    const privateNote = p.notes.find((n) => n.isPrivate);
    const piProfile = p.pi?.user?.profile;
    const pi = [piProfile?.givenName, piProfile?.familyName].filter(Boolean).join(' ') || '(unknown PI)';

    return {
      id: p.id,
      reference: p.reference?.label ?? p.id,
      name: p.name ?? `${p.id} (untitled)`,
      pi,
      // Classical and other proposal types (LargeProgram, FastTurnaround, …)
      // outside Queue/Classical default to QUEUE — the Admin form only edits
      // these two classes, matching the sc-9090 mockup.
      programClass: classical ? 'CLASSICAL' : 'QUEUE',
      // The full proposal subtype for the table's Type column (sc-9581),
      // preserved rather than collapsed like programClass.
      programType: proposalType?.scienceSubtype ?? null,
      call: mapProposalCall(p.proposal?.call),
      tooStatus: p.tooActivationCeiling ?? null,
      contactScientists,
      activeStart,
      activeEnd,
      status: p.status,
      explicitStatus: p.explicitStatus ?? null,
      defaultStatus: p.defaultStatus,
      proprietaryMonths: p.goa?.proprietaryMonths ?? 0,
      considerForBand3: queue?.considerForBand3 === 'CONSIDER',
      minPercentTime: queue?.minPercentTime ?? classical?.minPercentTime ?? 100,
      resourceCount: p.resourceCount,
      resourceLimit: p.resourceLimit,
      privateHeader: p.goa?.privateHeader ?? false,
      thesisInvestigators,
      privateNote: privateNote?.text ?? '',
      privateNoteId: privateNote?.id ?? null,
      allocations: mapAllocations(p.allocations),
    };
  });
}
