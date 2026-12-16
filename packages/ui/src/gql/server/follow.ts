import { graphql } from './gen';

// MCS
export const MOUNT_FOLLOW_MUTATION = graphql(`
  mutation ChangeMountState($enable: Boolean!) {
    mountFollow(enable: $enable) {
      ...OperationOutcomeItem
    }
  }
`);

// CRCS
export const ROTATOR_FOLLOW_MUTATION = graphql(`
  mutation ChangeRotatorState($enable: Boolean!) {
    rotatorFollow(enable: $enable) {
      ...OperationOutcomeItem
    }
  }
`);

// SCS
export const SCS_FOLLOW_MUTATION = graphql(`
  mutation ChangeScsState($enable: Boolean!) {
    scsFollow(enable: $enable) {
      ...OperationOutcomeItem
    }
  }
`);

// OIWFS
export const OIWFS_FOLLOW_MUTATION = graphql(`
  mutation ChangeOiwfsState($enable: Boolean!) {
    oiwfsFollow(enable: $enable) {
      ...OperationOutcomeItem
    }
  }
`);

export const PWFS1_FOLLOW_MUTATION = graphql(`
  mutation ChangePwfs1State($enable: Boolean!) {
    pwfs1Follow(enable: $enable) {
      ...OperationOutcomeItem
    }
  }
`);

export const PWFS2_FOLLOW_MUTATION = graphql(`
  mutation ChangePwfs2State($enable: Boolean!) {
    pwfs2Follow(enable: $enable) {
      ...OperationOutcomeItem
    }
  }
`);

export const ALTAIR_FOLLOW_MUTATION = graphql(`
  mutation ChangeAltairState($enable: Boolean!) {
    altairFollow(enable: $enable) {
      ...OperationOutcomeItem
    }
  }
`);
