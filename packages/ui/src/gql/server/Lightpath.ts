import { useMutation } from '@apollo/client/react';

import { graphql } from './gen';

export const LIGHTPATH_CONFIG_MUTATION = graphql(`
  mutation LightpathConfig($from: LightSource!, $instrument: Instrument!, $lightSinkVariant: LightSinkVariant) {
    lightpathConfig(from: $from, instrument: $instrument, lightSinkVariant: $lightSinkVariant) {
      ...OperationOutcomeItem
    }
  }
`);

export function useLightpathConfig() {
  return useMutation(LIGHTPATH_CONFIG_MUTATION);
}
