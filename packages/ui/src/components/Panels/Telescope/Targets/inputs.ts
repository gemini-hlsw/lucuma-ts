import { when } from '@gemini-hlsw/lucuma-common-ui';
import { useAltairInstrument } from '@gql/configs/AltairInstrument';
import { useCalParams } from '@gql/configs/CalParams';
import { useConfiguration } from '@gql/configs/Configuration';
import type {
  FieldLens,
  GuidingType,
  TargetType,
  UpdateConfigurationMutationVariables,
} from '@gql/configs/gen/graphql';
import { useConfiguredInstrument } from '@gql/configs/Instrument';
import { useRotator } from '@gql/configs/Rotator';
import { useTargets } from '@gql/configs/Target';
import type { CassRotator } from '@gql/odb/gen/graphql';
import type {
  AltairConfigInput,
  AzElTargetInput,
  BaffleConfigInput,
  GuiderConfig,
  Instrument,
  InstrumentSpecificsInput,
  LightSinkVariant,
  NonsiderealInput,
  PointOriginInput,
  ProbeTrackingInput,
  RotatorTrackingInput,
  RotatorTrackingMode,
  SiderealInput,
  TargetPropertiesInput,
  TcsConfigInput,
} from '@gql/server/gen/graphql';
import { useServerConfigValue } from '@gql/server/ServerConfiguration';

import type {
  AltairInstrument,
  CalParams,
  Configuration,
  Fpu,
  InstrumentConfig,
  NonsiderealTarget,
  Rotator,
  SiderealTarget,
  Target,
} from '@/types';

export function createRotatorTrackingInput(rotator: Rotator): RotatorTrackingInput {
  return { ipa: { degrees: rotator.angle }, mode: rotator.tracking };
}

export function createOriginInput(instrument: Pick<InstrumentConfig, 'originX' | 'originY'>): PointOriginInput {
  return { x: { arcseconds: instrument.originX }, y: { arcseconds: instrument.originY } };
}

export function createInstrumentSpecificsInput(instrument: InstrumentConfig): InstrumentSpecificsInput {
  return {
    iaa: { degrees: instrument.iaa },
    focusOffset: { millimeters: instrument.focusOffset },
    agName: instrument.name,
    origin: createOriginInput(instrument),
  };
}

export function createTargetPropertiesInput(target: Target): TargetPropertiesInput {
  return {
    id: target.id,
    name: target.name,
    sidereal: when(target.type !== 'FIXED' && target.sidereal, createSiderealInput),
    nonsidereal: when(target.type !== 'FIXED' && target.nonsidereal, createNonsiderealInput),
    azel: when(target.type === 'FIXED', () => createAzElTargetInput(target)),
    wavelength: when(target.wavelength, (w) => ({ nanometers: w })),
  };
}

function createAzElTargetInput(target: Target): AzElTargetInput | undefined {
  return when(target.sidereal?.az, (az) =>
    when(target.sidereal?.el, (el) => ({
      azimuth: { degrees: az.degrees },
      elevation: { degrees: el.degrees },
    })),
  );
}

export function createSiderealInput(target: SiderealTarget): SiderealInput {
  return {
    ra: when(target.ra, ({ hms }) => ({ hms })),
    dec: when(target.dec, ({ dms }) => ({ dms })),
    epoch: target.epoch,
    properMotion: when(target.properMotion, ({ ra, dec }) => ({
      ra: {
        microarcsecondsPerYear: ra.microarcsecondsPerYear,
      },
      dec: {
        microarcsecondsPerYear: dec.microarcsecondsPerYear,
      },
    })),
    radialVelocity: when(target.radialVelocity, (rv) => ({
      centimetersPerSecond: rv,
    })),
    parallax: when(target.parallax, (p) => ({
      microarcseconds: p,
    })),
  };
}

export function createNonsiderealInput(target: NonsiderealTarget): NonsiderealInput {
  return {
    des: target.des,
    keyType: target.keyType,
  };
}

export function createBafflesInput(
  calParams: Pick<CalParams, 'baffleVisible' | 'baffleNearIR'>,
  configuration: Pick<Configuration, 'baffleMode' | 'centralBaffle' | 'deployableBaffle'>,
): BaffleConfigInput | undefined {
  switch (configuration.baffleMode) {
    case 'AUTO':
      return {
        autoConfig: {
          nearirLimit: { micrometers: calParams.baffleNearIR },
          visibleLimit: { micrometers: calParams.baffleVisible },
        },
      };
    case 'MANUAL':
      return {
        manualConfig: {
          centralBaffle: configuration.centralBaffle!,
          deployableBaffle: configuration.deployableBaffle!,
        },
      };
    case 'IGNORED':
      return undefined;
    default:
      console.warn(`Unknown baffle mode: ${String(configuration.baffleMode)}`);
      return undefined;
  }
}

const guidingTypeToProbeTracking = {
  NORMAL: {
    nodAchopA: true,
    nodAchopB: false,
    nodBchopA: false,
    nodBchopB: true,
  },
  OFF: {
    nodAchopA: false,
    nodAchopB: false,
    nodBchopA: false,
    nodBchopB: false,
  },
} satisfies Record<GuidingType, ProbeTrackingInput>;

function createGuiderConfig(target: Target, guidingType: GuidingType): GuiderConfig {
  return {
    tracking: guidingTypeToProbeTracking[guidingType],
    target: {
      name: target.name,
      sidereal: when(target.sidereal, createSiderealInput),
      nonsidereal: when(target.nonsidereal, createNonsiderealInput),
    },
  };
}

/**
 * The field lens position that Altair uses. The laser modes always use the field lens, so there a stored Out
 * position selects it automatically (null).
 */
export function altairFieldLens(altair: Pick<AltairInstrument, 'mode' | 'fieldLens'>): FieldLens | null {
  const isLgs = altair.mode === 'LGS' || altair.mode === 'LGS_P1';
  return isLgs && altair.fieldLens === 'OUT' ? null : (altair.fieldLens ?? null);
}

/**
 * Create the Altair configuration, if the observation uses Altair.
 */
export function createAltairConfigInput(altair: AltairInstrument | null | undefined): AltairConfigInput | undefined {
  if (!altair?.mode) return undefined;
  return {
    mode: altair.mode,
    fieldLens: altairFieldLens(altair),
    ndFilter: altair.ndFilter,
    guideStarMagnitude: altair.guideStarMagnitude,
    seeing: altair.seeing,
    windSpeed: altair.windSpeed,
    beamSplitter: altair.beamSplitter,
    deployAdc: altair.deployAdc,
    adjustAdc: altair.adjustAdc,
    force: altair.force,
  };
}

export function createTcsConfigInput(
  instrument: InstrumentConfig,
  rotator: Rotator,
  target: Target,
  oiTarget: Target | undefined,
  p1Target: Target | undefined,
  p2Target: Target | undefined,
  calParams: Pick<CalParams, 'baffleVisible' | 'baffleNearIR'>,
  configuration: Pick<
    Configuration,
    | 'baffleMode'
    | 'centralBaffle'
    | 'deployableBaffle'
    | 'fpu'
    | 'oiGuidingType'
    | 'p1GuidingType'
    | 'p2GuidingType'
    | 'aoGuidingType'
    | 'programLabel'
  >,
  aoTarget?: Target,
  altair?: AltairInstrument | null,
): TcsConfigInput {
  const rotatorInput = createRotatorTrackingInput(rotator);

  const instrumentInput = createInstrumentSpecificsInput(instrument);

  const targetInput = createTargetPropertiesInput(target);

  const bafflesInput = createBafflesInput(calParams, configuration);

  const lightSinkVariant = createLightSinkVariant(instrument.name, configuration.fpu);

  const altairInput = createAltairConfigInput(altair);

  return {
    instrument: instrument.name,
    instParams: instrumentInput,
    rotator: rotatorInput,
    sourceATarget: targetInput,
    baffles: bafflesInput,
    oiwfs: when(oiTarget, (t) => createGuiderConfig(t, configuration.oiGuidingType)),
    pwfs1: when(p1Target, (t) => createGuiderConfig(t, configuration.p1GuidingType)),
    pwfs2: when(p2Target, (t) => createGuiderConfig(t, configuration.p2GuidingType)),
    altair: altairInput,
    aowfs: when(altairInput && aoTarget, (t) => createGuiderConfig(t, configuration.aoGuidingType)),
    programLabel: configuration.programLabel,
    lightSinkVariant,
  };
}

export function createLightSinkVariant(
  instrument: Instrument | null | undefined,
  fpu: Fpu | null | undefined,
): LightSinkVariant | undefined {
  if (fpu?.startsWith('IFU') && instrument?.startsWith('GMOS_')) return 'GMOS_IFU';
  else return undefined;
}

/**
 * Create TCS config input from current configuration, instrument, rotator and target.
 *
 * @returns either the input data, or a detail string explaining why it could not be created.
 */
export function useTcsConfigInput():
  | { data: TcsConfigInput; loading: boolean; detail: undefined }
  | { data: undefined; loading: boolean; detail: string } {
  const { site } = useServerConfigValue();

  const { data: configurationData, loading: configurationLoading } = useConfiguration();
  const configuration = configurationData?.configuration;

  const { data: instrument, loading: instrumentLoading } = useConfiguredInstrument();

  const { data: rotatorData, loading: rotatorLoading } = useRotator();
  const rotator = rotatorData?.rotator;

  const { data: targetsData, loading: targetsLoading } = useTargets();
  const { baseTargets, oiTargets, p1Targets, p2Targets, aoTargets } = targetsData;

  const { data: calParamsData, loading: calParamsLoading } = useCalParams(site);
  const calParams = calParamsData?.calParams;

  const { data: altair, loading: altairLoading } = useAltairInstrument();

  const loading =
    configurationLoading || instrumentLoading || rotatorLoading || targetsLoading || calParamsLoading || altairLoading;

  const baseTarget = baseTargets.find((t) => t.pk === configuration?.selectedTarget);

  if (!instrument || !rotator || !baseTarget || !calParams || !configuration) {
    let detail: string;
    if (!instrument) {
      detail = 'No instrument';
    } else if (!rotator) {
      detail = 'No rotator';
    } else if (!baseTarget) {
      detail = 'No target';
    } else if (!calParams) {
      detail = 'No cal params configuration';
    } else if (!configuration) {
      detail = 'No configuration';
    } else {
      detail = 'Unknown error';
    }
    return { data: undefined, loading, detail };
  }

  const oiTarget = oiTargets.find((t) => t.pk === configuration?.selectedOiTarget);
  const p1Target = p1Targets.find((t) => t.pk === configuration?.selectedP1Target);
  const p2Target = p2Targets.find((t) => t.pk === configuration?.selectedP2Target);
  const aoTarget = aoTargets.find((t) => t.pk === configuration?.selectedAoTarget);

  if (altair?.mode === 'NGS' && !aoTarget) {
    return { data: undefined, loading, detail: 'No AOWFS target for Altair NGS mode' };
  }

  const data = createTcsConfigInput(
    instrument,
    rotator,
    baseTarget,
    oiTarget,
    p1Target,
    p2Target,
    calParams,
    configuration,
    aoTarget,
    altair,
  );

  return { data, loading, detail: undefined };
}

export function createUpdateSelectedTargetVariables(
  configurationPk: number,
  type: TargetType | undefined,
  targetPk: number,
) {
  const variables: Pick<
    UpdateConfigurationMutationVariables,
    | 'pk'
    | 'selectedOiTarget'
    | 'selectedP1Target'
    | 'selectedP2Target'
    | 'selectedAoTarget'
    | 'selectedTarget'
    | 'selectedGuiderTarget'
  > = { pk: configurationPk };
  switch (type) {
    case 'OIWFS':
      variables.selectedGuiderTarget = targetPk;
      variables.selectedOiTarget = targetPk;
      break;
    case 'PWFS1':
      variables.selectedGuiderTarget = targetPk;
      variables.selectedP1Target = targetPk;
      break;
    case 'PWFS2':
      variables.selectedGuiderTarget = targetPk;
      variables.selectedP2Target = targetPk;
      break;
    case 'AOWFS':
      // The AOWFS target is not part of the guider target swap
      variables.selectedAoTarget = targetPk;
      break;
    default:
    case 'SCIENCE':
    case 'BLINDOFFSET':
    case 'FIXED':
      variables.selectedTarget = targetPk;
      break;
  }
  return variables;
}

const rotatorToTrackingMode: Record<CassRotator, RotatorTrackingMode> = {
  FIXED: 'FIXED',
  FOLLOWING: 'TRACKING',
};

export const toTrackingMode = (rotator: CassRotator): RotatorTrackingMode => rotatorToTrackingMode[rotator];
