import { useMutation } from '@apollo/client/react';
import type { Dispatch } from 'react';

import { graphql } from './gen';
import { onSuccess } from './OperationOutcome';

export const OIWFS_OBSERVE = graphql(`
  mutation OiwfsObserve($period: TimeSpanInput!) {
    oiwfsObserve(period: $period) {
      ...OperationOutcomeItem
    }
  }
`);

export function useOiwfsObserve(setStale: Dispatch<boolean>) {
  return useMutation(OIWFS_OBSERVE, {
    onCompleted: onSuccess(() => setStale(true)),
  });
}

const OIWFS_STOP_OBSERVE = graphql(`
  mutation OiwfsStopObserve {
    oiwfsStopObserve {
      ...OperationOutcomeItem
    }
  }
`);

export function useOiwfsStopObserve(setStale: Dispatch<boolean>) {
  return useMutation(OIWFS_STOP_OBSERVE, {
    onCompleted: onSuccess(() => setStale(true)),
  });
}

export const PWFS1_OBSERVE = graphql(`
  mutation Pwfs1Observe($period: TimeSpanInput!) {
    pwfs1Observe(period: $period) {
      ...OperationOutcomeItem
    }
  }
`);

export function usePwfs1Observe(setStale: Dispatch<boolean>) {
  return useMutation(PWFS1_OBSERVE, {
    onCompleted: onSuccess(() => setStale(true)),
  });
}

const PWFS1_STOP_OBSERVE = graphql(`
  mutation Pwfs1StopObserve {
    pwfs1StopObserve {
      ...OperationOutcomeItem
    }
  }
`);

export function usePwfs1StopObserve(setStale: Dispatch<boolean>) {
  return useMutation(PWFS1_STOP_OBSERVE, {
    onCompleted: onSuccess(() => setStale(true)),
  });
}

const PWFS2_OBSERVE = graphql(`
  mutation Pwfs2Observe($period: TimeSpanInput!) {
    pwfs2Observe(period: $period) {
      ...OperationOutcomeItem
    }
  }
`);

export function usePwfs2Observe(setStale: Dispatch<boolean>) {
  return useMutation(PWFS2_OBSERVE, {
    onCompleted: onSuccess(() => setStale(true)),
  });
}

const PWFS2_STOP_OBSERVE = graphql(`
  mutation Pwfs2StopObserve {
    pwfs2StopObserve {
      ...OperationOutcomeItem
    }
  }
`);

export function usePwfs2StopObserve(setStale: Dispatch<boolean>) {
  return useMutation(PWFS2_STOP_OBSERVE, {
    onCompleted: onSuccess(() => setStale(true)),
  });
}

const AC_OBSERVE = graphql(`
  mutation AcObserve($period: TimeSpanInput!) {
    acObserve(period: $period) {
      ...OperationOutcomeItem
    }
  }
`);

export function useAcObserve(setStale: Dispatch<boolean>) {
  return useMutation(AC_OBSERVE, {
    onCompleted: onSuccess(() => setStale(true)),
  });
}

const AC_STOP_OBSERVE = graphql(`
  mutation AcStopObserve {
    acStopObserve {
      ...OperationOutcomeItem
    }
  }
`);

export function useAcStopObserve(setStale: Dispatch<boolean>) {
  return useMutation(AC_STOP_OBSERVE, {
    onCompleted: onSuccess(() => setStale(true)),
  });
}

export const PWFS1_QL_MODE = graphql(`
  mutation SetPwfs1QlMode($mode: QlMode) {
    pwfs1QlMode(mode: $mode) {
      ...OperationOutcomeItem
    }
  }
`);

export function usePwfs1QlMode() {
  return useMutation(PWFS1_QL_MODE);
}

export const PWFS2_QL_MODE = graphql(`
  mutation SetPwfs2QlMode($mode: QlMode) {
    pwfs2QlMode(mode: $mode) {
      ...OperationOutcomeItem
    }
  }
`);

export function usePwfs2QlMode() {
  return useMutation(PWFS2_QL_MODE);
}

export const OIWFS_QL_MODE = graphql(`
  mutation SetOiwfsQlMode($mode: QlMode) {
    oiwfsQlMode(mode: $mode) {
      ...OperationOutcomeItem
    }
  }
`);

export function useOiwfsQlMode() {
  return useMutation(OIWFS_QL_MODE);
}

export type QlModeResult = ReturnType<typeof useOiwfsQlMode | typeof usePwfs1QlMode | typeof usePwfs2QlMode>;

export type ObserveResult = ReturnType<
  typeof useOiwfsObserve | typeof usePwfs1Observe | typeof usePwfs2Observe | typeof useAcObserve
>;
export type StopObserveResult = ReturnType<
  typeof useOiwfsStopObserve | typeof usePwfs1StopObserve | typeof usePwfs2StopObserve | typeof useAcStopObserve
>;

export const TAKE_SKY = graphql(`
  mutation WfsSky($period: TimeSpanInput!, $wfs: GuideProbe!) {
    wfsSky(period: $period, wfs: $wfs) {
      ...OperationOutcomeItem
    }
  }
`);

export function useTakeSky() {
  return useMutation(TAKE_SKY);
}
