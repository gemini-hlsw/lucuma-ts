import type { OperationOutcome } from '@/types';

import { graphql } from './gen';

/** The result that the navigate server returns for each command. */
export const OPERATION_OUTCOME_FRAGMENT = graphql(`
  fragment OperationOutcomeItem on OperationOutcome {
    result
    msg
  }
`);

/** The commands in a response that the navigate server reports as failed, each with its outcome. */
export function failedOutcomes(data: unknown): [command: string, outcome: OperationOutcome][] {
  return Object.entries(data ?? {}).filter(([, value]) => isOperationOutcome(value) && value.result === 'FAILURE');
}

function isOperationOutcome(value: unknown): value is OperationOutcome {
  return (
    typeof value === 'object' && value !== null && '__typename' in value && value.__typename === 'OperationOutcome'
  );
}
