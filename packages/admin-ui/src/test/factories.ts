import type { MockedResponseOf } from '@gemini-hlsw/lucuma-common-ui/testing';

import type {
  CalculationState,
  ConfigurationRequestItemFragment,
  ConfigurationRequestStatus,
  ObservationItemFragment,
  ProposalItemFragment,
} from '@/gql/odb/gen/graphql';
import { USERS_QUERY } from '@/gql/sso/roster';

/** The `execution.digest` selection of an observation fixture: a settled digest
 *  reporting `hours` of program time, or null (calculation pending / failed). */
export function executionDigest(hours: number | null): ObservationItemFragment['execution'] {
  return {
    __typename: 'Execution',
    digest:
      hours === null
        ? null
        : {
            __typename: 'CalculatedExecutionDigest',
            value: {
              __typename: 'ExecutionDigest',
              estimate: {
                __typename: 'ObservationTimeEstimate',
                total: {
                  __typename: 'CategorizedTime',
                  program: { __typename: 'TimeSpan', hours },
                },
              },
            },
          },
  };
}

/** A proposal's time request or a group's time estimate whose maximum is `hours` of program
 *  time, settled unless `calculationState` says otherwise, or null (not calculable). */
export function timeEstimateRange(
  hours: number | null,
  calculationState: CalculationState = 'READY',
): NonNullable<ProposalItemFragment['proposal']>['timeRequest'] {
  return hours === null
    ? null
    : {
        __typename: 'CalculatedCategorizedTimeRange',
        calculationState,
        value: {
          __typename: 'CategorizedTimeRange',
          maximum: { __typename: 'CategorizedTime', program: { __typename: 'TimeSpan', hours } },
        },
      };
}

/** A Flamingos-2 science observation of `targetName` costing `hours` of program time. */
export function observationItem(id: string, targetName: string, hours: number | null): ObservationItemFragment {
  return {
    __typename: 'Observation',
    id,
    calibrationRole: null,
    groupId: null,
    execution: executionDigest(hours),
    instrument: 'FLAMINGOS2',
    observingMode: null,
    constraintSet: {
      __typename: 'ConstraintSet',
      imageQuality: 'POINT_EIGHT',
      cloudExtinction: 'POINT_THREE',
      skyBackground: 'GRAY',
      waterVapor: 'WET',
    },
    schedulingConstraints: { __typename: 'SchedulingConstraints', timingWindows: [] },
    targetEnvironment: {
      __typename: 'TargetEnvironment',
      firstScienceTarget: { __typename: 'Target', id: `t-${id}`, name: targetName, sidereal: null },
    },
  };
}

/** An empty SSO user roster, for pages that load it in tests about something else. */
export const emptyRoster = (): MockedResponseOf<typeof USERS_QUERY> => ({
  request: { query: USERS_QUERY },
  result: { data: { users: { __typename: 'UserSelectResult', hasMore: false, matches: [] } } },
  // The page may load it again, such as on each selection, so it answers every time.
  maxUsageCount: Number.POSITIVE_INFINITY,
});

/** A configuration request of program p-1 as the ODB returns it, GMOS-N long slit, no coordinates. */
export const configurationRequest = (
  id: string,
  status: ConfigurationRequestStatus = 'REQUESTED',
  justification = 'Please observe.',
): ConfigurationRequestItemFragment => ({
  __typename: 'ConfigurationRequest',
  id,
  status,
  justification,
  feedback: null,
  createdAt: '2027-06-01T12:30:00Z',
  applicableObservations: [],
  program: {
    __typename: 'Program',
    id: 'p-1',
    name: 'A proposal',
    reference: { __typename: 'ScienceProgramReference', label: 'G-2027B-0042-DD' },
    pi: null,
  },
  configuration: {
    __typename: 'Configuration',
    target: null,
    observingMode: { __typename: 'ConfigurationObservingMode', instrument: 'GMOS_NORTH', mode: 'GMOS_NORTH_LONG_SLIT' },
    conditions: {
      __typename: 'ConfigurationConditions',
      imageQuality: 'POINT_EIGHT',
      cloudExtinction: 'POINT_THREE',
      skyBackground: 'GRAY',
      waterVapor: 'WET',
    },
  },
});
