/** Selections and mapping helpers shared by more than one view. */
import { isNotNullish, isNullish, parseNumber, when } from '@gemini-hlsw/lucuma-common-ui';
import {
  cloudExtinctionPercentile,
  formatDec as formatDecDecimals,
  formatRa as formatRaDecimals,
  imageQualityArcseconds,
  skyBackgroundPercentile,
  waterVaporPercentile,
} from '@gemini-hlsw/lucuma-core';

import {
  type BasePlace,
  type Degrees,
  type Instrument,
  INSTRUMENT_LABEL,
  type ObservationRow,
  type TimingWindowRow,
} from '../types';
import { graphql } from './gen';
import type {
  CloudExtinctionPreset,
  ConflictBaseFragment,
  GroupElementItemFragment,
  ImageQualityPreset,
  ObservationItemFragment,
  ObservingModeType,
  SkyBackground,
  WaterVapor,
} from './gen/graphql';

/** ODB instrument enum (e.g. `GMOS_NORTH`) → the display label used across
 *  Programs/CfP/Proposals/Change Requests. Unknown values (a future enum
 *  addition) pass through unchanged rather than rendering blank. */
export function normalizeInstrument(name: string): string {
  return INSTRUMENT_LABEL[name as Instrument] ?? name;
}

/** A preset's number as text with `digits` decimals, or "—" when the preset is
 *  missing or unknown. */
function presetText(preset: string | null, value: (preset: string) => number | undefined, digits = 0): string {
  const n = when(preset, value);
  return isNullish(n) ? '—' : n.toFixed(digits);
}

export interface RawConditions {
  imageQuality: ImageQualityPreset | null;
  cloudExtinction: CloudExtinctionPreset | null;
  skyBackground: SkyBackground | null;
  waterVapor: WaterVapor | null;
}

/** Observing-conditions presets → the compact "IQ<0.8″ / CC70 / SB80 / WV80"
 *  form reviewers read in the observation tables. */
export function formatConditions(cond: RawConditions | null | undefined): string {
  if (!cond) return '—';
  // An image quality preset has no fixed percentile (lucuma-core computes one from
  // the wavelength and the airmass), so it shows its upper limit in arcseconds.
  const iq = presetText(cond.imageQuality, imageQualityArcseconds, 1);
  const cc = presetText(cond.cloudExtinction, cloudExtinctionPercentile);
  const sb = presetText(cond.skyBackground, skyBackgroundPercentile);
  const wv = presetText(cond.waterVapor, waterVaporPercentile);
  return `IQ<${iq}″ / CC${cc} / SB${sb} / WV${wv}`;
}

/** ObservingModeType → its display parts: the instrument label and a short
 *  mode suffix ("LongSlit"). The complete enum (enforced by the Record) so a
 *  new mode is a compile error here, not a silently wrong Config cell. */
export const MODE_TYPE_FORMAT: Record<ObservingModeType, { readonly instrument: string; readonly mode: string }> = {
  ALOPEKE_SPECKLE: { instrument: 'Alopeke', mode: 'Speckle' },
  ALOPEKE_WIDE_FIELD: { instrument: 'Alopeke', mode: 'WideField' },
  // No instrument of its own: the mode takes the instrument as a parameter.
  DAYTIME_CALIBRATION: { instrument: 'Daytime calibration', mode: '' },
  EXCHANGE_KECK: { instrument: 'Keck', mode: '' },
  EXCHANGE_SUBARU: { instrument: 'Subaru', mode: '' },
  FLAMINGOS_2_IMAGING: { instrument: 'Flamingos-2', mode: 'Imaging' },
  FLAMINGOS_2_LONG_SLIT: { instrument: 'Flamingos-2', mode: 'LongSlit' },
  FLAMINGOS_2_MOS: { instrument: 'Flamingos-2', mode: 'MOS' },
  GHOST_IFU: { instrument: 'GHOST', mode: 'Ifu' },
  GMOS_NORTH_IFU: { instrument: 'GMOS-N', mode: 'Ifu' },
  GMOS_NORTH_IMAGING: { instrument: 'GMOS-N', mode: 'Imaging' },
  GMOS_NORTH_LONG_SLIT: { instrument: 'GMOS-N', mode: 'LongSlit' },
  GMOS_NORTH_MOS: { instrument: 'GMOS-N', mode: 'MOS' },
  GMOS_SOUTH_IFU: { instrument: 'GMOS-S', mode: 'Ifu' },
  GMOS_SOUTH_IMAGING: { instrument: 'GMOS-S', mode: 'Imaging' },
  GMOS_SOUTH_LONG_SLIT: { instrument: 'GMOS-S', mode: 'LongSlit' },
  GMOS_SOUTH_MOS: { instrument: 'GMOS-S', mode: 'MOS' },
  GNIRS_IFU: { instrument: 'GNIRS', mode: 'Ifu' },
  GNIRS_IMAGING: { instrument: 'GNIRS', mode: 'Imaging' },
  GNIRS_LONG_SLIT: { instrument: 'GNIRS', mode: 'LongSlit' },
  IGRINS_2_LONG_SLIT: { instrument: 'IGRINS-2', mode: 'LongSlit' },
  MAROON_X: { instrument: 'MAROON-X', mode: '' },
  SCORPIO_IMAGING: { instrument: 'SCORPIO', mode: 'Imaging' },
  SCORPIO_LONG_SLIT: { instrument: 'SCORPIO', mode: 'LongSlit' },
  VISITOR_NORTH: { instrument: 'Visitor North', mode: '' },
  VISITOR_SOUTH: { instrument: 'Visitor South', mode: '' },
  ZORRO_SPECKLE: { instrument: 'Zorro', mode: 'Speckle' },
  ZORRO_WIDE_FIELD: { instrument: 'Zorro', mode: 'WideField' },
};

/** Narrow a wire value (the fragment types carry `string` for
 *  observingMode.mode) into the enum, or null when it isn't one. */
export function asObservingModeType(mode: string | null): ObservingModeType | null {
  return mode !== null && Object.hasOwn(MODE_TYPE_FORMAT, mode) ? (mode as ObservingModeType) : null;
}

/** ObservingModeType → "GMOS-S LongSlit" for the check tables' Config column. */
export function formatModeType(modeType: string | null): string {
  const mode = asObservingModeType(modeType);
  if (!mode) return modeType ?? '—';
  const format = MODE_TYPE_FORMAT[mode];
  return format.mode ? `${format.instrument} ${format.mode}` : format.instrument;
}

/** The Config-column suffix ("LongSlit"), with the instrument stated
 *  separately (mapObservationRow prefixes its own instrument label). */
function observingModeSuffix(mode: string | null): string {
  const modeType = asObservingModeType(mode);
  return modeType ? MODE_TYPE_FORMAT[modeType].mode : '';
}

/** The stored fields the base position derives from. Unlike `basePosition`, they never fail
 *  to resolve: one failing `basePosition` nulls it for every row of a response. */
export const CONFLICT_BASE_FRAGMENT = graphql(`
  fragment ConflictBase on TargetEnvironment {
    explicitBase {
      ra {
        degrees
      }
      dec {
        degrees
      }
    }
    asterism {
      id
      name
      sidereal {
        ra {
          degrees
        }
        dec {
          degrees
        }
      }
    }
  }
`);

interface StoredCoordinates {
  readonly ra: { readonly degrees: string | number };
  readonly dec: { readonly degrees: string | number };
}

/** Coordinates in degrees, or null when absent or unreadable. */
export function degreesOf(coords: StoredCoordinates | null | undefined): Degrees | null {
  const raDeg = parseNumber(coords?.ra.degrees);
  const decDeg = parseNumber(coords?.dec.degrees);
  return isNullish(raDeg) || isNullish(decDeg) ? null : { raDeg, decDeg };
}

/** The ODB's base position rule: no targets, none; an explicit base; a single target's
 *  sidereal position (none if non-sidereal); an asterism's centre only the ODB can compute. */
export function basePositionOf(env: ConflictBaseFragment): BasePlace {
  const [first, ...rest] = env.asterism;
  if (!first) return 'none';
  if (env.explicitBase) return degreesOf(env.explicitBase) ?? 'none';
  if (rest.length > 0) return 'lookup';
  return degreesOf(first.sidereal) ?? 'none';
}

/** Selection for one observation row — shared by the Proposals query and the
 *  Change Requests id-batch query so both views show identical columns
 *  (target, RA/Dec, time, config, conditions). */
export const OBSERVATION_ROW_FRAGMENT = graphql(`
  fragment ObservationItem on Observation {
    id
    calibrationRole
    # Enclosing group id — when the science observation sits in a system
    # telluric-standard group, its "Time" is that group's combined estimate
    # (science + telluric), looked up in telluricGroupHours (sc-9598).
    groupId
    # observationDuration is unset until an observation is executed; the "Time"
    # column shows the estimated program time from the execution digest instead
    # (matching Explore). The digest is calculated asynchronously, so it may be
    # absent (PENDING) or fail per observation — mapped to 0 / "—" (sc-9598).
    execution {
      digest {
        value {
          estimate {
            total {
              program {
                hours
              }
            }
          }
        }
      }
    }
    instrument
    observingMode {
      mode
    }
    constraintSet {
      imageQuality
      cloudExtinction
      skyBackground
      waterVapor
    }
    # Scheduling windows during which the observation may execute (sc-9621).
    # Empty = no timing constraints. The end is a union: an absolute close time
    # (At), a duration (After), or null (the window never closes).
    schedulingConstraints {
      timingWindows {
        inclusion
        startUtc
        end {
          __typename
          ... on TimingWindowEndAt {
            atUtc
          }
          ... on TimingWindowEndAfter {
            after {
              hours
            }
          }
        }
      }
    }
    targetEnvironment {
      # The conflict check's cone centre (sc-9243); the target below feeds the other columns.
      ...ConflictBase
      firstScienceTarget {
        id
        name
        sidereal {
          ra {
            degrees
          }
          dec {
            degrees
          }
        }
      }
    }
  }
`);

/** A science observation, as opposed to an automatically-generated calibration
 *  ("system") observation (sc-9591). Calibrations carry a calibrationRole;
 *  science observations leave it null. The admin views show and check only
 *  science observations, so callers filter with this before mapping rows. */
export function isScienceObservation(o: Pick<ObservationItemFragment, 'calibrationRole'>): boolean {
  return o.calibrationRole === null;
}

/** Estimated program time (hours) from the execution digest, or null when the
 *  digest isn't available — it's calculated asynchronously and can be PENDING
 *  or fail for a single observation (e.g. an over-long sequence). */
export function observationDigestHours(o: ObservationItemFragment): number | null {
  const hours = o.execution.digest?.value?.estimate.total.program.hours;
  return parseNumber(hours) ?? null;
}

/** Built once and reused: constructing an Intl.DateTimeFormat is expensive
 *  relative to formatting, and this runs per timing window per observation.
 *  Read through formatToParts rather than format, so the "yyyy-MM-dd HH:mm"
 *  layout is ours rather than a locale's incidental ordering. */
const UTC_MINUTE_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/** Stands in for an observation whose target has no name, so a row always reads
 *  as something. Exported because callers that aggregate names (the Change
 *  Requests Target column) must drop it rather than list it as a target. */
export const NO_TARGET = '(no target)';

/** Join the distinct target names of a row's observations for display, e.g.
 *  "NGC 300, M31". Both the Change Requests table and the conflict rows resolve
 *  a name per observation and show the set: "—" when none of them names a
 *  target, since a configuration carries coordinates rather than a name.
 *  Entries that named nothing arrive here as undefined or as NO_TARGET and are
 *  dropped rather than listed as if they were names. */
export function joinTargetNames(names: readonly (string | undefined)[]): string {
  const named = Array.from(new Set(names)).filter((n) => isNotNullish(n) && n !== NO_TARGET);
  return named.length > 0 ? named.join(', ') : '—';
}

/** Right ascension in degrees as "HH:MM:SS.ss" (sc-10159 item 7). It rounds
 *  with a carry through the minutes and the 24h wrap. */
export function formatRa(degrees: number): string {
  return formatRaDecimals(degrees, 2);
}

/** Declination in degrees as "DD:MM:SS.s" (sc-10159 item 7). It rounds the
 *  magnitude, so south rounds away from zero as north does, with a carry up to
 *  the pole. A value that rounds to zero shows "+". */
export function formatDec(degrees: number): string {
  return formatDecDecimals(degrees, 1);
}

/** Render an ODB Timestamp to minute precision in UTC, e.g.
 *  "2024-01-30 14:55 UTC". Scheduling windows and submission times are
 *  inherently UTC (Explore shows them "… UTC"); common-ui's formatDateTime
 *  renders in the browser's zone and would silently shift each one by the
 *  viewer's offset — the same instant reads 04:55 in Hawaii and 23:55 in Tokyo. */
export function formatUtcMinute(iso: string): string {
  const parts = new Map(UTC_MINUTE_FORMAT.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  // Every part requested above is always emitted; the "" can only be reached if
  // that option list and these lookups disagree.
  const at = (type: Intl.DateTimeFormatPartTypes): string => parts.get(type) ?? '';
  return `${at('year')}-${at('month')}-${at('day')} ${at('hour')}:${at('minute')} UTC`;
}

/** Format an observation's scheduling windows for display (sc-9621), mirroring
 *  Explore's wording: "Include <start> through <end>" (absolute end), "… for N h"
 *  (a duration), or "… forever" (no end). Times are UTC. */
function mapTimingWindows(
  windows: ObservationItemFragment['schedulingConstraints']['timingWindows'],
): TimingWindowRow[] {
  return windows.map((w) => {
    const verb = w.inclusion === 'INCLUDE' ? 'Include' : 'Exclude';
    const start = formatUtcMinute(w.startUtc);
    let end: string;
    if (w.end === null) {
      end = 'forever';
    } else if (w.end.__typename === 'TimingWindowEndAt') {
      end = `through ${formatUtcMinute(w.end.atUtc)}`;
    } else {
      // Written out rather than via Intl.NumberFormat's `unit: 'hour'`, which
      // renders "3 hr"/"3 hours"; Explore writes durations "N h" and these
      // windows are read alongside it.
      // TimeSpan.hours is a schema-non-null number (string|number scalar);
      // normalize it, but fall back to the raw value rather than a misleading
      // "0 h" in the can't-happen case where it doesn't parse.
      end = `for ${parseNumber(w.end.after.hours) ?? w.end.after.hours} h`;
    }
    return { inclusion: w.inclusion, label: `${verb} ${start} ${end}` };
  });
}

/** Map one observation (selected via ObservationItem) to the shared table row.
 *  Non-sidereal targets have no fixed RA/Dec — shown as "—". `telluricHoursByGroup`
 *  (from telluricGroupHours) maps a group id to its combined science+telluric
 *  estimate (sc-9598): when the observation belongs to such a group, that total
 *  is its "Time"; otherwise the observation's own digest estimate is used. */
export function mapObservationRow(
  o: ObservationItemFragment,
  telluricHoursByGroup?: ReadonlyMap<string, number>,
): ObservationRow {
  const target = o.targetEnvironment?.firstScienceTarget;
  const instrument = o.instrument ? normalizeInstrument(o.instrument) : '—';
  const modeSuffix = observingModeSuffix(o.observingMode?.mode ?? null);
  // A null/absent group simply misses the telluric-group map.
  const groupHours = o.groupId === null ? undefined : telluricHoursByGroup?.get(o.groupId);
  const hours = groupHours ?? observationDigestHours(o) ?? 0;
  const raDeg = parseNumber(target?.sidereal?.ra.degrees) ?? null;
  const decDeg = parseNumber(target?.sidereal?.dec.degrees) ?? null;
  return {
    id: o.id,
    target: target?.name ?? NO_TARGET,
    ra: raDeg === null ? '—' : formatRa(raDeg),
    dec: decDeg === null ? '—' : formatDec(decDeg),
    raDeg,
    decDeg,
    base: basePositionOf(o.targetEnvironment),
    modeType: o.observingMode?.mode ?? null,
    instrument,
    config: modeSuffix ? `${instrument}, ${modeSuffix}` : instrument,
    conditions: formatConditions(o.constraintSet),
    hours: Math.round(hours * 10) / 10,
    windows: mapTimingWindows(o.schedulingConstraints.timingWindows),
  };
}

/** Selection for a program's group elements, used to find the system telluric
 *  groups whose combined time rolls into their science observation's row
 *  (sc-9598). Only the id and the fields telluricGroupHours reads are taken. */
export const GROUP_ELEMENT_FRAGMENT = graphql(`
  fragment GroupElementItem on GroupElement {
    group {
      id
      system
      calibrationRoles
      timeEstimateRange {
        value {
          maximum {
            program {
              hours
            }
          }
        }
      }
    }
  }
`);

/** Map each system telluric-standard group's id to its combined science+telluric
 *  program-time estimate (sc-9598). A science observation in one of these groups
 *  shows this total as its "Time"; observations elsewhere use their own digest.
 *  Groups without a settled estimate (calculation pending) are omitted, so those
 *  rows fall back to the observation's own estimate. */
export function telluricGroupHours(elements: readonly GroupElementItemFragment[]): ReadonlyMap<string, number> {
  const byGroup = new Map<string, number>();
  for (const { group } of elements) {
    if (group === null || !group.system || !group.calibrationRoles.includes('TELLURIC')) continue;
    const hours = group.timeEstimateRange?.value?.maximum.program.hours;
    if (hours !== undefined) byGroup.set(group.id, parseNumber(hours));
  }
  return byGroup;
}
