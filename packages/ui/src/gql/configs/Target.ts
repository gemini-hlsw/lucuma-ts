import { useMutation, useQuery } from '@apollo/client/react';
import { isAoTarget, isBaseTarget, isOiTarget, isP1Target, isP2Target } from '@gql/util';
import { useMemo } from 'react';

import type { Target } from '@/types';

import { graphql } from './gen';
import { GET_INSTRUMENT } from './Instrument';

export const ANGLE_FRAGMENT = graphql(`
  fragment AngleItem on Angle {
    degrees
    dms
  }
`);

export const RIGHT_ASCENSION_FRAGMENT = graphql(`
  fragment RightAscensionItem on RightAscension {
    degrees
    hms
  }
`);

export const DEC_FRAGMENT = graphql(`
  fragment DeclinationItem on Declination {
    degrees
    dms
  }
`);

export const PROPER_MOTION_RA_FRAGMENT = graphql(`
  fragment ProperMotionRAItem on ProperMotionRA {
    microarcsecondsPerYear
  }
`);

export const PROPER_MOTION_DECLINATION_FRAGMENT = graphql(`
  fragment ProperMotionDeclinationItem on ProperMotionDeclination {
    microarcsecondsPerYear
  }
`);

export const PROPER_MOTION_FRAGMENT = graphql(`
  fragment ProperMotionItem on ProperMotion {
    ra {
      ...ProperMotionRAItem
    }
    dec {
      ...ProperMotionDeclinationItem
    }
  }
`);

export const TARGET_FRAGMENT = graphql(`
  fragment ConfigsTargetItem on Target {
    pk
    id
    name
    magnitude
    band
    type
    wavelength
    sidereal {
      ...SiderealTargetItem
    }
    nonsidereal {
      ...NonsiderealTargetItem
    }
    createdAt
  }
`);

export const SIDEREAL_TARGET_FRAGMENT = graphql(`
  fragment SiderealTargetItem on SiderealTarget {
    pk
    ra {
      ...RightAscensionItem
    }
    dec {
      ...DeclinationItem
    }
    az {
      ...AngleItem
    }
    el {
      ...AngleItem
    }
    properMotion {
      ...ProperMotionItem
    }
    radialVelocity
    parallax
    epoch
  }
`);

export const NONSIDEREAL_TARGET_FRAGMENT = graphql(`
  fragment NonsiderealTargetItem on NonsiderealTarget {
    pk
    keyType
    des
  }
`);

export const GET_TARGETS = graphql(`
  query Targets {
    targets {
      ...ConfigsTargetItem
    }
  }
`);

export function useTargets() {
  const result = useQuery(GET_TARGETS, {
    context: { clientName: 'navigateConfigs' },
  });

  return useMemo(() => {
    const targets: readonly Target[] = result.data?.targets ?? [];

    const oiTargets = targets.filter(isOiTarget);
    const p1Targets = targets.filter(isP1Target);
    const p2Targets = targets.filter(isP2Target);
    const aoTargets = targets.filter(isAoTarget);
    return {
      ...result,
      data: {
        baseTargets: targets.filter(isBaseTarget),
        oiTargets: oiTargets,
        p1Targets: p1Targets,
        p2Targets: p2Targets,
        aoTargets: aoTargets,
        allTargets: targets,
        guiderTargets: [...oiTargets, ...p1Targets, ...p2Targets],
      },
    };
  }, [result]);
}

export const UPDATE_TARGET = graphql(`
  mutation UpdateTarget(
    $pk: PosInt!
    $id: TargetId
    $name: String
    $magnitude: Float
    $band: String
    $type: TargetType
    $wavelength: Int
    $sidereal: SiderealTargetUpdateInput
    $nonsidereal: NonsiderealTargetUpdateInput
  ) {
    updateTarget(
      pk: $pk
      id: $id
      name: $name
      magnitude: $magnitude
      band: $band
      type: $type
      wavelength: $wavelength
      sidereal: $sidereal
      nonsidereal: $nonsidereal
    ) {
      ...ConfigsTargetItem
    }
  }
`);

export function useUpdateTarget() {
  const targets = useTargets().data.allTargets;
  return useMutation(UPDATE_TARGET, {
    context: { clientName: 'navigateConfigs' },
    optimisticResponse: (vars, { IGNORE }) => {
      const target = targets.find((t) => t.pk === vars.pk);
      return target
        ? {
            updateTarget: {
              ...target,
              ...vars,
            } as typeof target,
          }
        : IGNORE;
    },
  });
}

export const REMOVE_AND_CREATE_BASE_TARGETS = graphql(`
  mutation RemoveAndCreateBaseTargets($targets: [TargetInput!]!) {
    removeAndCreateBaseTargets(targets: $targets) {
      ...ConfigsTargetItem
    }
  }
`);

export function useRemoveAndCreateBaseTargets() {
  return useMutation(REMOVE_AND_CREATE_BASE_TARGETS, {
    context: { clientName: 'navigateConfigs' },
    refetchQueries: [GET_TARGETS],
  });
}

export const DO_IMPORT_OBSERVATION = graphql(`
  mutation DoImportObservation($input: ImportObservationInput!) {
    importObservation(input: $input) {
      rotator {
        ...RotatorItem
      }
      configuration {
        ...ConfigurationItem
      }
      guideLoop {
        ...GuideLoopItem
      }
      altairInstrument {
        ...AltairInstrumentItem
      }
    }
  }
`);

export function useDoImportObservation() {
  return useMutation(DO_IMPORT_OBSERVATION, {
    context: { clientName: 'navigateConfigs' },
    refetchQueries: [GET_TARGETS, GET_INSTRUMENT],
  });
}
