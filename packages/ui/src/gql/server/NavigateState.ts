import { useMutation } from '@apollo/client/react';
import { useQueryAndSubscription } from '@gql/use-query-and-subscription';
import type { Dispatch } from 'react';

import { graphql } from './gen';
import { onSuccess } from './OperationOutcome';

export const NAVIGATE_STATE_FRAGMENT = graphql(`
  fragment NavigateStateItem on NavigateState {
    onSwappedTarget
  }
`);

export const NAVIGATE_STATE = graphql(`
  query NavigateState {
    navigateState {
      ...NavigateStateItem
    }
  }
`);

export const NAVIGATE_STATE_SUBSCRIPTION = graphql(`
  subscription NavigateStates {
    navigateState {
      ...NavigateStateItem
    }
  }
`);

export function useNavigateState() {
  return useQueryAndSubscription(NAVIGATE_STATE, NAVIGATE_STATE_SUBSCRIPTION, 'navigateState');
}

export const WFS_CONFIG_STATE_FRAGMENT = graphql(`
  fragment WfsConfigStateItem on WfsConfigState {
    saving
  }
`);

export const OIWFS_CONFIG_STATE = graphql(`
  query OiwfsConfigState {
    oiwfsConfigState {
      ...WfsConfigStateItem
    }
  }
`);

export const OIWFS_CONFIG_STATE_SUBSCRIPTION = graphql(`
  subscription OiwfsConfigStateSub {
    oiwfsConfigState {
      ...WfsConfigStateItem
    }
  }
`);

export function useOiwfsConfigState() {
  return useQueryAndSubscription(OIWFS_CONFIG_STATE, OIWFS_CONFIG_STATE_SUBSCRIPTION, 'oiwfsConfigState');
}

const OIWFS_CIRCULAR_BUFFER = graphql(`
  mutation SetOiwfsCircularBuffer($enabled: Boolean!) {
    oiwfsCircularBuffer(enable: $enabled) {
      ...OperationOutcomeItem
    }
  }
`);

export function useSetOiwfsCircularBuffer(setStale: Dispatch<boolean>) {
  return useMutation(OIWFS_CIRCULAR_BUFFER, {
    onCompleted: onSuccess(() => setStale(true)),
  });
}

export const PWFS1_CONFIG_STATE = graphql(`
  query Pwfs1ConfigState {
    pwfs1ConfigState {
      ...WfsConfigStateItem
    }
  }
`);

export const PWFS1_CONFIG_STATE_SUBSCRIPTION = graphql(`
  subscription Pwfs1ConfigStateSub {
    pwfs1ConfigState {
      ...WfsConfigStateItem
    }
  }
`);

export function usePwfs1ConfigState() {
  return useQueryAndSubscription(PWFS1_CONFIG_STATE, PWFS1_CONFIG_STATE_SUBSCRIPTION, 'pwfs1ConfigState');
}

const PWFS1_CIRCULAR_BUFFER = graphql(`
  mutation SetPwfs1CircularBuffer($enabled: Boolean!) {
    pwfs1CircularBuffer(enable: $enabled) {
      ...OperationOutcomeItem
    }
  }
`);

export function useSetPwfs1CircularBuffer(setStale: Dispatch<boolean>) {
  return useMutation(PWFS1_CIRCULAR_BUFFER, {
    onCompleted: onSuccess(() => setStale(true)),
  });
}

export const PWFS2_CONFIG_STATE = graphql(`
  query Pwfs2ConfigState {
    pwfs2ConfigState {
      ...WfsConfigStateItem
    }
  }
`);

export const PWFS2_CONFIG_STATE_SUBSCRIPTION = graphql(`
  subscription Pwfs2ConfigStateSub {
    pwfs2ConfigState {
      ...WfsConfigStateItem
    }
  }
`);

export function usePwfs2ConfigState() {
  return useQueryAndSubscription(PWFS2_CONFIG_STATE, PWFS2_CONFIG_STATE_SUBSCRIPTION, 'pwfs2ConfigState');
}

export const PWFS2_CIRCULAR_BUFFER = graphql(`
  mutation SetPwfs2CircularBuffer($enabled: Boolean!) {
    pwfs2CircularBuffer(enable: $enabled) {
      ...OperationOutcomeItem
    }
  }
`);

export function useSetPwfs2CircularBuffer(setStale: Dispatch<boolean>) {
  return useMutation(PWFS2_CIRCULAR_BUFFER, {
    onCompleted: onSuccess(() => setStale(true)),
  });
}
