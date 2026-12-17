import { parseNumber } from '@gemini-hlsw/lucuma-common-ui';
import { bandInfo } from '@gemini-hlsw/lucuma-core';
import type { Band } from '@gql/odb/gen/graphql';

import type { OdbBandBrightness, OdbSourceProfile } from '@/types';

/**
 * The magnitude of a source profile. With a band, only the brightness in that band counts.
 * Without one, GAIA comes first, then the band closest to 600 nm.
 */
export function extractMagnitude(sourceProfile: OdbSourceProfile | undefined, band?: Band) {
  const brightnesses = sourceProfile?.point?.bandNormalized?.brightnesses ?? [];
  const brightness = band
    ? brightnesses.find((b) => b.band === band)
    : (brightnesses.find((b) => b.band === 'GAIA') ?? getBandClosestTo(brightnesses));

  if (!brightness) return { name: undefined, value: undefined };
  const name = bandInfo(brightness.band)?.shortName;
  const value = parseNumber(brightness.value);
  return { name, value };
}

/** The wavelength, in picometers, that a magnitude without GAIA prefers to be closest to. */
const PREFERRED_WAVELENGTH = 600000;

function getBandClosestTo(brightnesses: readonly OdbBandBrightness[]) {
  let closest: OdbBandBrightness | undefined;
  let closestDistance = Infinity;
  for (const b of brightnesses) {
    // A band that lucuma-core does not know is never the closest
    const distance = Math.abs((bandInfo(b.band)?.center ?? Infinity) - PREFERRED_WAVELENGTH);
    if (distance < closestDistance) [closest, closestDistance] = [b, distance];
  }
  return closest;
}
