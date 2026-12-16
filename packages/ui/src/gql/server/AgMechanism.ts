import { graphql } from './gen';

export const AG_SCIENCE_FOLD_PARK_MUTATION = graphql(`
  mutation AgScienceFoldPark {
    agScienceFoldPark {
      ...OperationOutcomeItem
    }
  }
`);

export const AG_PICKOFF_MIRROR_PARK_MUTATION = graphql(`
  mutation AgPickoffMirrorPark {
    agPickoffMirrorPark {
      ...OperationOutcomeItem
    }
  }
`);

export const AG_AO_FOLD_PARK_MUTATION = graphql(`
  mutation AgAoFoldPark {
    agAoFoldPark {
      ...OperationOutcomeItem
    }
  }
`);

export const AG_ALL_PARK_MUTATION = graphql(`
  mutation AgAllPark {
    agAllPark {
      ...OperationOutcomeItem
    }
  }
`);
