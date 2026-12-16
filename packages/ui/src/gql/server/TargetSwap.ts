import { useMutation } from '@apollo/client/react';
import type { Dispatch } from 'react';

import { graphql } from './gen';
import { onSuccess } from './OperationOutcome';

export const SWAP_TARGET_MUTATION = graphql(`
  mutation SwapTarget($swapConfig: SwapConfigInput!) {
    swapTarget(swapConfig: $swapConfig) {
      ...OperationOutcomeItem
    }
  }
`);
export const RESTORE_TARGET_MUTATION = graphql(`
  mutation RestoreTarget($config: TcsConfigInput!) {
    restoreTarget(config: $config) {
      ...OperationOutcomeItem
    }
  }
`);

export function useSwapTarget(setStale: Dispatch<boolean>) {
  return useMutation(SWAP_TARGET_MUTATION, {
    onCompleted: onSuccess(() => setStale(true)),
  });
}

export function useRestoreTarget(setStale: Dispatch<boolean>) {
  return useMutation(RESTORE_TARGET_MUTATION, {
    onCompleted: onSuccess(() => setStale(true)),
  });
}
