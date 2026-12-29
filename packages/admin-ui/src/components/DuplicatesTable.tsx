import './checkTables.css';

import { Spinner, TriangleExclamation, when } from '@gemini-hlsw/lucuma-common-ui';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import type { JSX } from 'react';

import { type DuplicateRow, type DuplicateSource, useArchiveDuplicates } from '@/gql/odb/archiveDuplication';

/**
 * "Potential Duplicate Observations" table (sc-9244): archive data that would
 * duplicate the given observations / change requests, one row per archive
 * observation, from the search the ODB stores per observation. P/# = files with
 * QA=Pass / total files — visitor instruments may not set QA, so P is advisory.
 * Searches that are missing or out of date can be re-run from here unless
 * `frozen`: a proposal's snapshot is read-only from submission and stays so
 * unless it is accepted, so its reviewers see exactly what the PI last saw.
 */
export function DuplicatesTable({
  title,
  sources,
  frozen = false,
}: {
  readonly title: string;
  readonly sources: readonly DuplicateSource[];
  readonly frozen?: boolean;
}): JSX.Element {
  const { rows, gaps, loading, error, refreshing, outcome, refresh } = useArchiveDuplicates(sources);
  const busy = loading || refreshing;
  const withoutObservations = sources.filter((s) => s.observationIds.length === 0).length;
  const fullySearched =
    !error &&
    gaps.unchecked.length === 0 &&
    gaps.notApplicable.length === 0 &&
    gaps.missing.length === 0 &&
    !gaps.truncated &&
    withoutObservations === 0;

  return (
    <section className="check-section">
      <h3
        className="check-title"
        title="Existing archive data near the requested pointing with an equivalent instrument and the same imaging or spectroscopy class, as the ODB's Archive Duplication Search found it."
      >
        {title}
        {busy && <Spinner spin className="check-spinner" />}
      </h3>
      {error && (
        <p className="check-error">
          <TriangleExclamation /> Archive results could not be loaded: {error}
        </p>
      )}
      {outcome.failed.map((message) => (
        <p key={message} className="check-error">
          <TriangleExclamation /> The search could not be run: {message}
        </p>
      ))}
      {[...gaps.failed].map(([id, message]) => (
        <p key={id} className="check-error">
          <TriangleExclamation /> The last search for {id} failed: {message}
        </p>
      ))}
      {when(gaps.unchecked.length > 0 && frozen, () => (
        <p className="check-note">
          {gaps.unchecked.length} observation{gaps.unchecked.length === 1 ? ' was' : 's were'} not searched before
          submission.
        </p>
      ))}
      {when(gaps.unchecked.length > 0 && !frozen, () => (
        <p className="check-note flex items-center gap-1">
          {gaps.unchecked.length} observation{gaps.unchecked.length === 1 ? ' has' : 's have'} no up-to-date archive
          search.
          <Button
            text
            size="small"
            label="Search the archive"
            disabled={busy}
            onClick={() => void refresh()}
            tooltip="Re-run the ODB's Archive Duplication Search for these observations. Takes a few seconds each."
            tooltipOptions={{ position: 'top' }}
          />
        </p>
      ))}
      {outcome.declined.map((message) => (
        <p key={message} className="check-note">
          {message}
        </p>
      ))}
      {when(gaps.notApplicable.length > 0, () => (
        <p className="check-note">
          {gaps.notApplicable.length} observation{gaps.notApplicable.length === 1 ? '' : 's'} can’t be searched — no
          observing mode, or no fixed pointing or target name.
        </p>
      ))}
      {when(withoutObservations > 0, () => (
        <p className="check-note">
          {withoutObservations} of {sources.length} selected {withoutObservations === 1 ? 'has' : 'have'} no
          observations to check.
        </p>
      ))}
      {when(gaps.missing.length > 0, () => (
        <p className="check-note">
          {gaps.missing.length} observation{gaps.missing.length === 1 ? '' : 's'} could not be found in the ODB.
        </p>
      ))}
      {when(gaps.truncated, () => (
        <p className="check-note">Only the first 1000 observations were checked.</p>
      ))}
      {when(gaps.saturated, () => (
        <p className="check-note">The archive capped a search at 500 files, so there may be more matches.</p>
      ))}
      <DataTable
        value={rows as DuplicateRow[]}
        dataKey="key"
        className="pl-striped-table"
        emptyMessage={
          busy
            ? 'Searching the archive…'
            : fullySearched
              ? 'No potential duplicates found in the archive.'
              : 'No archive matches to show; see the notes above.'
        }
      >
        <Column
          field="sourceId"
          header="ID"
          style={{ width: '6rem' }}
          headerTooltip="The selected request/observation this archive match applies to."
        />
        <Column
          header="ObsId"
          style={{ width: '13rem' }}
          headerTooltip="The archive observation containing the matching data. Opens the archive search for that observation."
          body={(r: DuplicateRow) => (
            <a
              href={`https://archive.gemini.edu/searchform/${r.observationReference}`}
              target="_blank"
              rel="noreferrer"
            >
              {r.observationReference}
            </a>
          )}
        />
        <Column
          header="P / #"
          style={{ width: '5rem' }}
          headerTooltip="Files with QA = Pass / total files in this observation. Visitor instruments may not set QA."
          body={(r: DuplicateRow) => `${r.passCount} / ${r.fileCount}`}
        />
        <Column field="target" header="Target" headerTooltip="The archive dataset's object name." />
        <Column
          field="ra"
          header="RA"
          style={{ width: '9rem' }}
          headerTooltip="Right ascension of the archive data (HH:MM:SS.ss)."
        />
        <Column
          field="dec"
          header="Dec"
          style={{ width: '9rem' }}
          headerTooltip="Declination of the archive data (DD:MM:SS.s)."
        />
        <Column
          header="Sep"
          style={{ width: '5rem' }}
          headerTooltip="Angular separation between the archive data and the search center."
          body={(r: DuplicateRow) => (r.sepArcsec === null ? '—' : `${r.sepArcsec.toFixed(1)}″`)}
        />
        <Column field="instrument" header="Instrument" style={{ width: '7rem' }} />
        <Column field="disperser" header="Disperser" style={{ width: '6rem' }} />
        <Column
          header="λ"
          style={{ width: '4.5rem' }}
          headerTooltip="Central wavelength, µm."
          body={(r: DuplicateRow) => r.wavelengthUm?.toFixed(2) ?? '—'}
        />
        <Column field="filter" header="Filter" style={{ width: '6rem' }} />
      </DataTable>
    </section>
  );
}
