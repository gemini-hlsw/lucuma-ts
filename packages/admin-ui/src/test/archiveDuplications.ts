import type { MockedResponseOf } from '@gemini-hlsw/lucuma-common-ui/testing';

import { ARCHIVE_DUPLICATIONS_QUERY } from '@/gql/odb/archiveDuplication';
import type { ArchiveDuplicationFieldsFragment, DatasetQaState } from '@/gql/odb/gen/graphql';

/** The duplicates table reads the selected observations' archive snapshots;
 *  answering with none keeps it quiet in tests about something else. */
export const noArchiveDuplications = (): MockedResponseOf<typeof ARCHIVE_DUPLICATIONS_QUERY> => ({
  request: { query: ARCHIVE_DUPLICATIONS_QUERY, variables: () => true },
  maxUsageCount: Infinity,
  result: { data: { observations: { __typename: 'ObservationSelectResult', hasMore: false, matches: [] } } },
});

export type Snapshot = ArchiveDuplicationFieldsFragment['archiveDuplication'];
export type Match = Snapshot['matches'][number];

/** One matching archive file, as the ODB returns it (BigDecimals as strings). */
export function file(
  name: string,
  observationReference: string,
  qa: DatasetQaState,
  sepArcsec: number | string,
): Match {
  return {
    __typename: 'ArchiveMatch',
    name,
    observationReference,
    qaState: qa,
    objectName: 'sn2021pfs',
    coordinates: {
      __typename: 'Coordinates',
      ra: { __typename: 'RightAscension', degrees: '210.8585' },
      // The ODB gives Dec unsigned: −6.0307° as 353.9693°.
      dec: { __typename: 'Declination', degrees: 353.9693 },
    },
    distance: { __typename: 'Angle', arcseconds: sepArcsec },
    instrumentString: 'GMOS-S',
    disperser: 'B600',
    filter: 'open',
    wavelength: { __typename: 'Wavelength', micrometers: '0.58' },
  };
}

export function snapshot(
  state: Snapshot['state'],
  matches: readonly Match[] = [],
  extra: Partial<Snapshot> = {},
): Snapshot {
  return {
    __typename: 'ArchiveDuplication',
    state,
    stale: false,
    saturated: false,
    error: null,
    matches: [...matches],
    ...extra,
  };
}

export const observation = (id: string, archiveDuplication: Snapshot): ArchiveDuplicationFieldsFragment => ({
  __typename: 'Observation',
  id,
  archiveDuplication,
});

/** The stored snapshots for exactly these observation ids. */
export function storedMock(
  ids: readonly string[],
  observations: readonly ArchiveDuplicationFieldsFragment[],
  hasMore = false,
): MockedResponseOf<typeof ARCHIVE_DUPLICATIONS_QUERY> {
  return {
    request: { query: ARCHIVE_DUPLICATIONS_QUERY, variables: { ids: [...ids] } },
    result: { data: { observations: { __typename: 'ObservationSelectResult', hasMore, matches: [...observations] } } },
  };
}
