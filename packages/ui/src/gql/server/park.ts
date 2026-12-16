import { graphql } from './gen';

export const MOUNT_PARK_MUTATION = graphql(`
  mutation MountPark {
    mountPark {
      ...OperationOutcomeItem
    }
  }
`);

export const ROTATOR_PARK_MUTATION = graphql(`
  mutation RotatorPark {
    rotatorPark {
      ...OperationOutcomeItem
    }
  }
`);

export const OIWFS_PARK_MUTATION = graphql(`
  mutation OiwfsPark {
    oiwfsPark {
      ...OperationOutcomeItem
    }
  }
`);

export const PWFS1_PARK_MUTATION = graphql(`
  mutation Pwfs1Park {
    pwfs1Park {
      ...OperationOutcomeItem
    }
  }
`);

export const PWFS2_PARK_MUTATION = graphql(`
  mutation Pwfs2Park {
    pwfs2Park {
      ...OperationOutcomeItem
    }
  }
`);

export const ALTAIR_PARK_MUTATION = graphql(`
  mutation AltairPark {
    altairPark {
      ...OperationOutcomeItem
    }
  }
`);

export const ALTAIR_UNPARK_MUTATION = graphql(`
  mutation AltairUnpark {
    altairUnpark {
      ...OperationOutcomeItem
    }
  }
`);

export const MOUNT_UNWRAP_MUTATION = graphql(`
  mutation MountUnwrap {
    mountUnwrap {
      ...OperationOutcomeItem
    }
  }
`);

export const ROTATOR_UNWRAP_MUTATION = graphql(`
  mutation RotatorUnwrap {
    rotatorUnwrap {
      ...OperationOutcomeItem
    }
  }
`);

export const PWFS1_UNWRAP_MUTATION = graphql(`
  mutation Pwfs1Unwrap {
    pwfs1Unwrap {
      ...OperationOutcomeItem
    }
  }
`);

export const PWFS2_UNWRAP_MUTATION = graphql(`
  mutation Pwfs2Unwrap {
    pwfs2Unwrap {
      ...OperationOutcomeItem
    }
  }
`);
