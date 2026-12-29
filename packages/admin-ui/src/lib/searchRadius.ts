/*
 * The cone radius the Observation Conflict Check (sc-9243) searches around a
 * requested configuration: its DISTANCE rule.
 */
import type { ObservingModeType } from '@/gql/odb/gen/graphql';

/** The radius in sc-9244's example query; small-aperture configurations are
 *  floored here so they still tolerate pointing differences. */
const MIN_RADIUS_ARCSEC = 60;

/** Each searchable configuration's largest field-of-view dimension, arcsec:
 *  GMOS 5.5′ field, F2 6.1′ circle, GNIRS 99″ slit, IGRINS-2 under the floor,
 *  Alopeke/Zorro 60″ wide field and 7″ speckle, fibre-fed GHOST/MAROON-X. */
const LARGEST_FOV_ARCSEC: Partial<Record<ObservingModeType, number>> = {
  GMOS_NORTH_IMAGING: 330,
  GMOS_SOUTH_IMAGING: 330,
  GMOS_NORTH_LONG_SLIT: 330,
  GMOS_SOUTH_LONG_SLIT: 330,
  FLAMINGOS_2_IMAGING: 366,
  FLAMINGOS_2_LONG_SLIT: 366,
  GNIRS_LONG_SLIT: 99,
  IGRINS_2_LONG_SLIT: 60,
  ALOPEKE_SPECKLE: 7,
  ALOPEKE_WIDE_FIELD: 60,
  ZORRO_SPECKLE: 7,
  ZORRO_WIDE_FIELD: 60,
  GHOST_IFU: 2,
  MAROON_X: 1,
};

/** DISTANCE: half the configuration's largest field-of-view dimension, floored
 *  at 60″; modes without a listed field (VISITOR_*) get the floor. */
export function searchRadiusArcsec(modeType: string | null): number {
  const fov =
    modeType !== null && Object.hasOwn(LARGEST_FOV_ARCSEC, modeType)
      ? (LARGEST_FOV_ARCSEC[modeType as ObservingModeType] ?? 0)
      : 0;
  return Math.max(fov / 2, MIN_RADIUS_ARCSEC);
}
