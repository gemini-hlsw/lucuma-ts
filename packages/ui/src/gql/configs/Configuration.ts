import { useMutation, useQuery } from '@apollo/client/react';

import { graphql } from './gen';

export const CONFIGURATION_FRAGMENT = graphql(`
  fragment ConfigurationItem on Configuration {
    pk
    selectedTarget
    selectedOiTarget
    selectedP1Target
    selectedP2Target
    selectedAoTarget
    selectedGuiderTarget
    oiGuidingType
    p1GuidingType
    p2GuidingType
    aoGuidingType
    obsTitle
    obsId
    obsInstrument
    obsSubtitle
    obsReference
    programLabel
    baffleMode
    centralBaffle
    deployableBaffle
    fpu
  }
`);

export const GET_CONFIGURATION = graphql(`
  query Configuration {
    configuration {
      ...ConfigurationItem
    }
  }
`);

export function useConfiguration() {
  return useQuery(GET_CONFIGURATION, {
    context: { clientName: 'navigateConfigs' },
  });
}

export const UPDATE_CONFIGURATION = graphql(`
  mutation UpdateConfiguration(
    $pk: PosInt!
    $selectedTarget: Int
    $selectedOiTarget: Int
    $selectedP1Target: Int
    $selectedP2Target: Int
    $selectedAoTarget: Int
    $selectedGuiderTarget: Int
    $oiGuidingType: GuidingType
    $p1GuidingType: GuidingType
    $p2GuidingType: GuidingType
    $aoGuidingType: GuidingType
    $obsTitle: String
    $obsId: ObservationId
    $obsInstrument: Instrument
    $obsSubtitle: String
    $obsReference: String
    $programLabel: String
    $baffleMode: BaffleMode
    $centralBaffle: CentralBaffle
    $deployableBaffle: DeployableBaffle
    $fpu: Fpu
  ) {
    updateConfiguration(
      pk: $pk
      selectedTarget: $selectedTarget
      selectedOiTarget: $selectedOiTarget
      selectedP1Target: $selectedP1Target
      selectedP2Target: $selectedP2Target
      selectedAoTarget: $selectedAoTarget
      selectedGuiderTarget: $selectedGuiderTarget
      oiGuidingType: $oiGuidingType
      p1GuidingType: $p1GuidingType
      p2GuidingType: $p2GuidingType
      aoGuidingType: $aoGuidingType
      obsTitle: $obsTitle
      obsId: $obsId
      obsInstrument: $obsInstrument
      obsSubtitle: $obsSubtitle
      obsReference: $obsReference
      programLabel: $programLabel
      baffleMode: $baffleMode
      centralBaffle: $centralBaffle
      deployableBaffle: $deployableBaffle
      fpu: $fpu
    ) {
      ...ConfigurationItem
    }
  }
`);

export function useUpdateConfiguration() {
  const configuration = useConfiguration().data?.configuration;
  return useMutation(UPDATE_CONFIGURATION, {
    context: { clientName: 'navigateConfigs' },
    optimisticResponse: (vars, { IGNORE }) =>
      configuration
        ? {
            updateConfiguration: {
              ...configuration,
              ...vars,
            } as typeof configuration,
          }
        : IGNORE,
  });
}
