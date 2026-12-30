import { isNotNullish, type Labelled } from '@gemini-hlsw/lucuma-common-ui';

import type { ProposalCall } from '@/gql/types';

/**
 * The "Call for Proposals" pull-down's choices (sc-12124): each distinct call,
 * most recent deadline first and calls without one last. Calls may share a
 * title, so those also show their deadline.
 */
export function callOptions(calls: readonly (ProposalCall | null)[]): Labelled<string>[] {
  const distinct = [...new Map(calls.filter(isNotNullish).map((c) => [c.id, c])).values()];
  const titles = distinct.map((c) => c.title);
  const isShared = (title: string): boolean => titles.indexOf(title) !== titles.lastIndexOf(title);
  return distinct
    .sort((a, b) => deadlineTime(b) - deadlineTime(a) || a.title.localeCompare(b.title))
    .map((c) => ({ label: isShared(c.title) ? `${c.title} (${deadlineLabel(c)})` : c.title, value: c.id }));
}

function deadlineTime({ deadline }: ProposalCall): number {
  return deadline === null ? 0 : new Date(deadline).getTime();
}

function deadlineLabel({ deadline }: ProposalCall): string {
  return deadline === null ? 'no deadline' : `due ${deadline.slice(0, 10)}`;
}
