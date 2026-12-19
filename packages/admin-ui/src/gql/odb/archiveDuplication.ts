/*
 * Observation Duplication Check (sc-9244, sc-11169): existing Gemini
 * Observatory Archive data that would duplicate a requested observation.
 *
 * The ODB runs the search and stores a snapshot per observation
 * (`Observation.archiveDuplication`); it owns the search policy (instrument
 * equivalence groups, imaging vs spectroscopy, radius from the field of view).
 * Staff re-run it with `refreshArchiveDuplication`, which the ODB refuses while
 * a proposal awaits a decision (the TAC sees exactly what the PI last saw), for
 * a proposal that was not accepted, and for a completed observation.
 */
import { CombinedGraphQLErrors } from '@apollo/client/errors';
import { skipToken, useMutation, useQuery } from '@apollo/client/react';
import { parseNumber } from '@gemini-hlsw/lucuma-common-ui';
import { useMemo, useState } from 'react';

import type { DocumentType } from './gen';
import { graphql } from './gen';
import { formatDec, formatRa } from './shared';

export const ARCHIVE_DUPLICATION_FIELDS = graphql(`
  fragment ArchiveDuplicationFields on Observation {
    id
    archiveDuplication {
      state
      stale
      saturated
      error
      matches {
        name
        observationReference
        qaState
        objectName
        coordinates {
          ra {
            degrees
          }
          dec {
            degrees
          }
        }
        distance {
          arcseconds
        }
        instrumentString
        disperser
        filter
        wavelength {
          micrometers
        }
      }
    }
  }
`);

export const ARCHIVE_DUPLICATIONS_QUERY = graphql(`
  query AdminArchiveDuplications($ids: [ObservationId!]!) {
    observations(WHERE: { id: { IN: $ids } }, LIMIT: 1000) {
      hasMore
      matches {
        ...ArchiveDuplicationFields
      }
    }
  }
`);

export const REFRESH_ARCHIVE_DUPLICATION_MUTATION = graphql(`
  mutation AdminRefreshArchiveDuplication($observationId: ObservationId!) {
    refreshArchiveDuplication(input: { observationId: $observationId }) {
      observation {
        ...ArchiveDuplicationFields
      }
    }
  }
`);

type ObservationDuplication = DocumentType<typeof ARCHIVE_DUPLICATION_FIELDS>;
type ArchiveDuplication = ObservationDuplication['archiveDuplication'];
type ArchiveMatch = ArchiveDuplication['matches'][number];

/** A requested observation / change request to check, through the observations
 *  the ODB searches for it. */
export interface DuplicateSource {
  readonly id: string;
  readonly observationIds: readonly string[];
}

/** One row of the "Potential Duplicate Observations" table: one archive
 *  observation, aggregated over its matching files. */
export interface DuplicateRow {
  /** One archive observation can duplicate several selected sources, so the
   *  observation reference alone is not unique. */
  readonly key: string;
  readonly sourceId: string;
  readonly observationReference: string;
  /** Files with QA = Pass. Visitor instruments may not set QA, so a low P over
   *  a high # is not by itself disqualifying. */
  readonly passCount: number;
  readonly fileCount: number;
  readonly target: string;
  /** "HH:MM:SS.ss", or "—" when the archive gave no position. */
  readonly ra: string;
  /** "DD:MM:SS.s", or "—" when the archive gave no position. */
  readonly dec: string;
  /** Separation from the search center, arcsec. */
  readonly sepArcsec: number | null;
  readonly instrument: string;
  readonly disperser: string;
  readonly wavelengthUm: number | null;
  readonly filter: string;
}

/** Why some of the selected observations have no usable snapshot, by state. */
export interface DuplicationGaps {
  /** Never searched, searched before the observation last changed, or the
   *  last attempt failed: a re-run may help. */
  readonly unchecked: readonly string[];
  /** Nothing the archive can be asked: no observing mode or pointing. */
  readonly notApplicable: readonly string[];
  /** Why the last attempt failed, by observation. */
  readonly failed: ReadonlyMap<string, string>;
  /** Requested but not returned by the ODB, e.g. since deleted. Empty when
   *  the ODB's page was full, as the rest were then not asked for. */
  readonly missing: readonly string[];
  /** The ODB's page was full: observations past it were not looked at. */
  readonly truncated: boolean;
  /** A query hit the archive's 500-record cap, so counts are floors. */
  readonly saturated: boolean;
}

export interface Duplicates {
  readonly rows: readonly DuplicateRow[];
  readonly gaps: DuplicationGaps;
}

/** Whether a snapshot needs a (re-)run to describe the observation as it is. */
function needsSearch(d: ArchiveDuplication): boolean {
  return d.state === 'NOT_CHECKED' || d.state === 'ERROR' || d.stale;
}

const separationOf = (m: ArchiveMatch): number => parseNumber(m.distance?.arcseconds) ?? Infinity;

/** A coordinate the ODB gives in degrees, formatted, or "—" if absent. The ODB
 *  gives Dec as an unsigned angle (−26.58° as 333.42°); formatDec shows it
 *  signed. */
function degreesOr(degrees: string | number | undefined, format: (degrees: number) => string): string {
  const value = parseNumber(degrees);
  return value === undefined ? '—' : format(value);
}

/** Group a source's matching files by archive observation. A file matched
 *  through more than one of the source's observations counts once; the row
 *  shows its nearest file, as the source's observations may be searched
 *  around different centers. */
function rowsFor(sourceId: string, matches: readonly ArchiveMatch[]): DuplicateRow[] {
  const byObservation = new Map<string, Map<string, ArchiveMatch>>();
  for (const m of matches) {
    const reference = m.observationReference ?? m.name;
    const files = byObservation.get(reference) ?? new Map<string, ArchiveMatch>();
    const seen = files.get(m.name);
    if (!seen || separationOf(m) < separationOf(seen)) files.set(m.name, m);
    byObservation.set(reference, files);
  }
  return Array.from(byObservation, ([observationReference, files]) => {
    const all = [...files.values()];
    const nearest = all.reduce((a, b) => (separationOf(b) < separationOf(a) ? b : a));
    return {
      key: `${sourceId}:${observationReference}`,
      sourceId,
      observationReference,
      passCount: all.filter((f) => f.qaState === 'PASS').length,
      fileCount: all.length,
      target: nearest.objectName ?? '—',
      ra: degreesOr(nearest.coordinates?.ra.degrees, formatRa),
      dec: degreesOr(nearest.coordinates?.dec.degrees, formatDec),
      sepArcsec: parseNumber(nearest.distance?.arcseconds) ?? null,
      instrument: nearest.instrumentString,
      disperser: nearest.disperser ?? '—',
      wavelengthUm: parseNumber(nearest.wavelength?.micrometers) ?? null,
      filter: nearest.filter ?? '—',
    };
  });
}

/** What the ODB returned for the requested observations; null while they
 *  load, so nothing reads as missing meanwhile. */
export interface Returned {
  readonly observations: readonly ObservationDuplication[];
  readonly hasMore: boolean;
}

/** The table's rows and the snapshot gaps behind them, from the observations'
 *  stored snapshots. Sorted by source, then nearest first. */
export function toDuplicates(sources: readonly DuplicateSource[], returned: Returned | null): Duplicates {
  const byId = new Map((returned?.observations ?? []).map((o) => [o.id, o.archiveDuplication]));
  const rows = sources.flatMap((s) =>
    rowsFor(
      s.id,
      s.observationIds.flatMap((id) => byId.get(id)?.matches ?? []),
    ),
  );
  rows.sort((a, b) => a.sourceId.localeCompare(b.sourceId) || (a.sepArcsec ?? Infinity) - (b.sepArcsec ?? Infinity));

  const snapshots = [...byId];
  const requested = [...new Set(sources.flatMap((s) => s.observationIds))];
  return {
    rows,
    gaps: {
      unchecked: snapshots.filter(([, d]) => needsSearch(d)).map(([id]) => id),
      notApplicable: snapshots.filter(([, d]) => d.state === 'NOT_APPLICABLE').map(([id]) => id),
      failed: new Map(
        snapshots.flatMap(([id, d]) =>
          d.state === 'ERROR' ? [[id, d.error ?? 'no reason was reported'] as const] : [],
        ),
      ),
      missing: returned === null || returned.hasMore ? [] : requested.filter((id) => !byId.has(id)),
      truncated: returned?.hasMore ?? false,
      saturated: snapshots.some(([, d]) => d.saturated),
    },
  };
}

/** Each re-run is a multi-second GOA call made by the ODB; a large selection
 *  is worked through a few at a time rather than all at once. */
const CONCURRENT_SEARCHES = 4;

const NOTHING_WRONG: RunOutcome = { declined: [], failed: [] };

/** Why re-runs didn't happen, one message per reason: the ODB's answers (it
 *  declines a frozen snapshot, by design) apart from failures to reach it. */
export interface RunOutcome {
  readonly declined: readonly string[];
  readonly failed: readonly string[];
}

/** Run `task` over `items`, at most `limit` at a time, sorting what went wrong
 *  into the ODB's refusals and failures to get an answer at all. */
export async function runLimited(
  items: readonly string[],
  limit: number,
  task: (item: string) => Promise<unknown>,
): Promise<RunOutcome> {
  const declined = new Set<string>();
  const failed = new Set<string>();
  const queue = [...items];
  const worker = async (): Promise<void> => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
      await Promise.resolve()
        .then(() => task(item))
        .catch((reason: unknown) => {
          if (CombinedGraphQLErrors.is(reason)) declined.add(reason.message);
          else failed.add(reason instanceof Error ? reason.message : String(reason));
        });
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return { declined: [...declined], failed: [...failed] };
}

export interface ArchiveDuplicates extends Duplicates {
  readonly loading: boolean;
  readonly error: string | null;
  readonly refreshing: boolean;
  /** Why the last re-run of this selection didn't happen. */
  readonly outcome: RunOutcome;
  /** Re-run the search for every observation that needs it. */
  readonly refresh: () => Promise<void>;
}

/** The stored archive snapshots of the sources' observations, and a way to
 *  re-run the ones that need it. The mutation returns the observation, so
 *  Apollo's cache updates the query in place. */
export function useArchiveDuplicates(sources: readonly DuplicateSource[]): ArchiveDuplicates {
  // Keyed on content: callers may pass a fresh array of the same sources.
  const key = [...new Set(sources.flatMap((s) => s.observationIds))].join(' ');
  const ids = useMemo(() => (key === '' ? [] : key.split(' ')), [key]);
  const { data, loading, error } = useQuery(
    ARCHIVE_DUPLICATIONS_QUERY,
    ids.length === 0 ? skipToken : { variables: { ids }, fetchPolicy: 'cache-and-network' },
  );
  const [refreshOne] = useMutation(REFRESH_ARCHIVE_DUPLICATION_MUTATION);
  // Both keyed by selection, so each shows only its own search: moving on
  // neither spins nor shows the last one's refusals, and coming back finds
  // its button still disabled mid-search, or its refusals still there. Kept
  // for as long as the table is mounted.
  const [searching, setSearching] = useState<ReadonlySet<string>>(new Set());
  const [outcomes, setOutcomes] = useState<ReadonlyMap<string, RunOutcome>>(new Map());

  const duplicates = toDuplicates(
    sources,
    ids.length === 0
      ? { observations: [], hasMore: false }
      : data
        ? { observations: data.observations.matches, hasMore: data.observations.hasMore }
        : null,
  );

  const refresh = async (): Promise<void> => {
    setSearching((keys) => new Set(keys).add(key));
    const outcome = await runLimited(duplicates.gaps.unchecked, CONCURRENT_SEARCHES, (observationId) =>
      refreshOne({ variables: { observationId } }),
    );
    setOutcomes((all) => new Map(all).set(key, outcome));
    setSearching((keys) => {
      const rest = new Set(keys);
      rest.delete(key);
      return rest;
    });
  };

  return {
    ...duplicates,
    loading,
    error: error?.message ?? null,
    refreshing: searching.has(key),
    outcome: outcomes.get(key) ?? NOTHING_WRONG,
    refresh,
  };
}
