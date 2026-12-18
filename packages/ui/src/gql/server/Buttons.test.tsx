import { useQuery } from '@apollo/client/react';
import type { MockedResponseOf } from '@gemini-hlsw/lucuma-common-ui/testing';
import { CAL_PARAMS } from '@gql/configs/CalParams';
import { GET_CONFIGURATION } from '@gql/configs/Configuration';
import { GET_INSTRUMENT } from '@gql/configs/Instrument';
import { GET_ROTATOR } from '@gql/configs/Rotator';
import { GET_TARGETS } from '@gql/configs/Target';
import type { VariablesOf } from '@graphql-typed-document-node/core';
import type { ReactNode } from 'react';
import { userEvent } from 'vitest/browser';

import {
  createCalParams,
  createConfiguration,
  createEnclosureState,
  createInstrumentConfig,
  createMechSystemState,
  createProperMotion,
  createProperMotionDeclination,
  createProperMotionRA,
  createRightAscension,
  createRotator,
  createSidereal,
  createTarget,
  createTelescopeState,
} from '@/test/create';
import { failedOperationOutcome, operationOutcome } from '@/test/helpers';
import { renderWithContext } from '@/test/render';
import type { TelescopeState } from '@/types';

import { AOWFS, CRCS, EcsDome, EcsShutters, OIWFS, SCS, Slew } from './Buttons';
import { ECS_DISABLE_DOME_MUTATION, ECS_DISABLE_SHUTTERS_MUTATION } from './ecs';
import { ALTAIR_FOLLOW_MUTATION, OIWFS_FOLLOW_MUTATION, ROTATOR_FOLLOW_MUTATION, SCS_FOLLOW_MUTATION } from './follow';
import { GET_INSTRUMENT_PORT } from './Instrument';
import { SLEW_MUTATION } from './Slew';
import { GET_TELESCOPE_STATE } from './TelescopeState';

describe(Slew, () => {
  it('should call slew mutation when pressed', async () => {
    const sut = await renderWithContext(<Slew label="Slew Telescope" />, {
      mocks: [
        configurationMock,
        instrumentPortMock,
        rotatorMock,
        instrumentMock,
        getTargetsMock,
        slewMutationMock,
        calParamsMock,
      ],
    });
    await userEvent.click(sut.getByRole('button'));

    expect(slewMutationMock.request.variables).toHaveBeenCalledOnce();
    const variables = slewMutationMock.request.variables.mock.calls[0]?.[0] as VariablesOf<typeof SLEW_MUTATION>;
    expect(variables).toMatchInlineSnapshot(`
      {
        "config": {
          "altair": undefined,
          "aowfs": undefined,
          "baffles": {
            "autoConfig": {
              "nearirLimit": {
                "micrometers": 3,
              },
              "visibleLimit": {
                "micrometers": 1.05,
              },
            },
          },
          "instParams": {
            "agName": "ACQ_CAM_NORTH",
            "focusOffset": {
              "millimeters": 0,
            },
            "iaa": {
              "degrees": 0,
            },
            "origin": {
              "x": {
                "arcseconds": 0,
              },
              "y": {
                "arcseconds": 0,
              },
            },
          },
          "instrument": "ACQ_CAM_NORTH",
          "lightSinkVariant": undefined,
          "oiwfs": undefined,
          "programLabel": "G-2025A-ENG-GMOSN-01",
          "pwfs1": undefined,
          "pwfs2": undefined,
          "rotator": {
            "ipa": {
              "degrees": 0,
            },
            "mode": "TRACKING",
          },
          "sourceATarget": {
            "azel": undefined,
            "id": "t-4e16",
            "name": "WG  22",
            "nonsidereal": undefined,
            "sidereal": {
              "dec": {
                "dms": "-49:48:00.219525",
              },
              "epoch": "J2000.000",
              "parallax": {
                "microarcseconds": 789.123,
              },
              "properMotion": {
                "dec": {
                  "microarcsecondsPerYear": 654321,
                },
                "ra": {
                  "microarcsecondsPerYear": 123456,
                },
              },
              "ra": {
                "hms": "12:38:49.781122",
              },
              "radialVelocity": {
                "centimetersPerSecond": 321.654,
              },
            },
            "wavelength": {
              "nanometers": 630,
            },
          },
        },
        "obsId": "o-3580",
        "slewOptions": {
          "autoparkAowfs": false,
          "autoparkGems": true,
          "autoparkOiwfs": false,
          "autoparkPwfs1": false,
          "autoparkPwfs2": true,
          "resetPointing": true,
          "shortcircuitMountFilter": true,
          "shortcircuitTargetFilter": false,
          "stopGuide": true,
          "zeroChopThrow": true,
          "zeroGuideOffset": false,
          "zeroInstrumentOffset": true,
          "zeroMountDiffTrack": true,
          "zeroMountOffset": true,
          "zeroSourceDiffTrack": true,
          "zeroSourceOffset": true,
        },
      }
    `);
  });
});

describe(SCS, () => {
  it('keeps its own parked state when it starts to follow', async () => {
    const sut = await renderWithContext(<WithTelescopeState>{({ scs }) => <SCS state={scs} />}</WithTelescopeState>, {
      mocks: [parkedMountMock, scsFollowMutationMock],
    });
    const button = sut.getByRole('button');
    await expect.element(button).toHaveAttribute('title', 'Not following, Not parked, Used subsystem');

    await userEvent.click(button);

    await expect.element(button).toHaveAttribute('title', 'Following, Not parked, Used subsystem');
  });

  it('keeps its state when the command fails', async () => {
    const sut = await renderWithContext(<WithTelescopeState>{({ scs }) => <SCS state={scs} />}</WithTelescopeState>, {
      mocks: [parkedMountMock, scsFollowFailureMock],
    });
    const button = sut.getByRole('button');

    await userEvent.click(button);
    // The button is disabled while a command runs, so the second click occurs after the first failure is processed
    await userEvent.click(button);

    await expect.poll(() => scsFollowFailureMock.result).toHaveBeenCalledTimes(2);
    await expect.element(button).toHaveAttribute('title', 'Not following, Not parked, Used subsystem');
  });
});

describe(CRCS, () => {
  it('keeps its own parked state when it starts to follow', async () => {
    const sut = await renderWithContext(
      <WithTelescopeState>{({ crcs }) => <CRCS state={crcs} />}</WithTelescopeState>,
      { mocks: [parkedMountMock, crcsFollowMutationMock] },
    );
    const button = sut.getByRole('button');
    await expect.element(button).toHaveAttribute('title', 'Not following, Not parked, Used subsystem');

    await userEvent.click(button);

    await expect.element(button).toHaveAttribute('title', 'Following, Not parked, Used subsystem');
  });
});

describe(OIWFS, () => {
  it('should render OIWFS follow state', async () => {
    const sut = await renderWithContext(
      <OIWFS state={{ __typename: 'MechSystemState', follow: 'FOLLOWING', parked: 'NOT_PARKED' }} inUse={true} />,
      {},
    );

    const button = sut.getByRole('button');
    expect(button).toBeInTheDocument();
    expect(button).toHaveAttribute('title', 'Following, Not parked, Used subsystem');
  });

  it('calls mutation on click', async () => {
    const sut = await renderWithContext(
      <OIWFS state={{ __typename: 'MechSystemState', follow: 'NOT_FOLLOWING', parked: 'PARKED' }} inUse={false} />,
      {
        mocks: [oiwfsFollowMutationMock],
      },
    );
    const button = sut.getByRole('button');
    await userEvent.click(button);

    expect(oiwfsFollowMutationMock.request.variables).toHaveBeenCalledExactlyOnceWith({
      enable: true,
    });
  });

  it('calls disable when already following', async () => {
    const sut = await renderWithContext(
      <OIWFS state={{ __typename: 'MechSystemState', follow: 'FOLLOWING', parked: 'PARKED' }} inUse={false} />,
      {
        mocks: [oiwfsFollowMutationMock],
      },
    );
    const button = sut.getByRole('button');
    await userEvent.click(button);

    expect(oiwfsFollowMutationMock.request.variables).toHaveBeenCalledExactlyOnceWith({
      enable: false,
    });
  });
});

describe(AOWFS, () => {
  it('shows the Altair follow state', async () => {
    const sut = await renderWithContext(<AOWFS state={createMechSystemState()} inUse={true} />, {});

    await expect.element(sut.getByRole('button')).toHaveAttribute('title', 'Following, Not parked, Used subsystem');
  });

  it('starts following while Altair is not following', async () => {
    const sut = await renderWithContext(
      <AOWFS state={createMechSystemState({ follow: 'NOT_FOLLOWING', parked: 'PARKED' })} inUse={false} />,
      { mocks: [altairFollowMutationMock] },
    );

    await userEvent.click(sut.getByRole('button'));

    expect(altairFollowMutationMock.request.variables).toHaveBeenCalledExactlyOnceWith({ enable: true });
  });

  it('stops following while Altair is following', async () => {
    const sut = await renderWithContext(<AOWFS state={createMechSystemState()} inUse={true} />, {
      mocks: [altairFollowMutationMock],
    });

    await userEvent.click(sut.getByRole('button'));

    expect(altairFollowMutationMock.request.variables).toHaveBeenCalledExactlyOnceWith({ enable: false });
  });
});

describe(EcsDome, () => {
  it('turns the dome off while it is on', async () => {
    const sut = await renderWithContext(<EcsDome label="Dome" enclosure={createEnclosureState()} />, {
      mocks: [disableDomeMock],
    });

    await userEvent.click(sut.getByRole('button'));

    expect(disableDomeMock.request.variables).toHaveBeenCalledOnce();
  });

  it('is disabled while the dome is off, because the Set button turns it on', async () => {
    const sut = await renderWithContext(
      <EcsDome label="Dome" enclosure={createEnclosureState({ domeEnabled: false, domeMode: null })} />,
      { mocks: [disableDomeMock] },
    );

    await expect.element(sut.getByRole('button')).toBeDisabled();
  });
});

describe(EcsShutters, () => {
  it('turns the shutters off while they are on', async () => {
    const sut = await renderWithContext(<EcsShutters label="Shutters" enclosure={createEnclosureState()} />, {
      mocks: [disableShuttersMock],
    });

    await userEvent.click(sut.getByRole('button'));

    expect(disableShuttersMock.request.variables).toHaveBeenCalledOnce();
  });

  it('is disabled while the shutters are off, because the Set button turns them on', async () => {
    const sut = await renderWithContext(
      <EcsShutters label="Shutters" enclosure={createEnclosureState({ shuttersEnabled: false, shuttersMode: null })} />,
      { mocks: [disableShuttersMock] },
    );

    await expect.element(sut.getByRole('button')).toBeDisabled();
  });
});

const disableDomeMock = {
  request: {
    query: ECS_DISABLE_DOME_MUTATION,
    variables: vi.fn().mockReturnValue(true),
  },
  result: { data: { ecsDisableDome: operationOutcome } },
} satisfies MockedResponseOf<typeof ECS_DISABLE_DOME_MUTATION>;

const disableShuttersMock = {
  request: {
    query: ECS_DISABLE_SHUTTERS_MUTATION,
    variables: vi.fn().mockReturnValue(true),
  },
  result: { data: { ecsDisableShutters: operationOutcome } },
} satisfies MockedResponseOf<typeof ECS_DISABLE_SHUTTERS_MUTATION>;

const configurationMock = {
  request: {
    query: GET_CONFIGURATION,
    variables: () => true,
  },
  result: {
    data: {
      configuration: createConfiguration({
        selectedTarget: 8,
        obsId: 'o-3580',
      }),
    },
  },
} satisfies MockedResponseOf<typeof GET_CONFIGURATION>;

const instrumentPortMock = {
  request: {
    query: GET_INSTRUMENT_PORT,
    variables: () => true,
  },
  maxUsageCount: Infinity,
  result: {
    data: {
      instrumentPort: 3,
    },
  },
} satisfies MockedResponseOf<typeof GET_INSTRUMENT_PORT>;

const rotatorMock = {
  request: {
    query: GET_ROTATOR,
    variables: {},
  },
  result: {
    data: {
      rotator: createRotator(),
    },
  },
} satisfies MockedResponseOf<typeof GET_ROTATOR>;

const instrumentMock = {
  request: {
    query: GET_INSTRUMENT,
    variables: () => true,
  },
  maxUsageCount: Infinity,
  result: {
    data: {
      instrument: createInstrumentConfig({
        name: 'ACQ_CAM_NORTH',
        iaa: 0,
        issPort: 1,
      }),
    },
  },
} satisfies MockedResponseOf<typeof GET_INSTRUMENT>;

const getTargetsMock = {
  request: {
    query: GET_TARGETS,
  },
  result: {
    data: {
      targets: [
        createTarget({
          pk: 8,
          id: 't-4e16',
          name: 'WG  22',
          sidereal: createSidereal({
            ra: createRightAscension({ degrees: 189.7074213416667, hms: '12:38:49.781122' }),
            properMotion: createProperMotion({
              ra: createProperMotionRA({ microarcsecondsPerYear: 123456 }),
              dec: createProperMotionDeclination({ microarcsecondsPerYear: 654321 }),
            }),
            parallax: 789.123,
            radialVelocity: 321.654,
          }),
          wavelength: 630,
        }),
      ],
    },
  },
} satisfies MockedResponseOf<typeof GET_TARGETS>;

const slewMutationMock = {
  request: {
    query: SLEW_MUTATION,
    variables: vi.fn().mockReturnValue(true),
  },
  result: {
    data: { slew: operationOutcome },
  },
} satisfies MockedResponseOf<typeof SLEW_MUTATION>;

const calParamsMock = {
  request: {
    query: CAL_PARAMS,
    variables: () => true,
  },
  result: {
    data: {
      calParams: createCalParams(),
    },
  },
} satisfies MockedResponseOf<typeof CAL_PARAMS>;

const oiwfsFollowMutationMock = {
  request: {
    query: OIWFS_FOLLOW_MUTATION,
    variables: vi.fn().mockReturnValue(true),
  },
  result: {
    data: {
      oiwfsFollow: operationOutcome,
    },
  },
} satisfies MockedResponseOf<typeof OIWFS_FOLLOW_MUTATION>;

const altairFollowMutationMock = {
  request: {
    query: ALTAIR_FOLLOW_MUTATION,
    variables: vi.fn().mockReturnValue(true),
  },
  result: {
    data: {
      altairFollow: operationOutcome,
    },
  },
} satisfies MockedResponseOf<typeof ALTAIR_FOLLOW_MUTATION>;

/** Renders a button with the state from the cache, so that a cache update shows in the DOM. */
function WithTelescopeState({ children }: { children: (state: TelescopeState) => ReactNode }) {
  const { data } = useQuery(GET_TELESCOPE_STATE);
  return data ? children(data.telescopeState) : null;
}

const parkedMountMock = {
  request: { query: GET_TELESCOPE_STATE },
  result: {
    data: {
      telescopeState: createTelescopeState({
        mount: createMechSystemState({ parked: 'PARKED' }),
        scs: createMechSystemState({ follow: 'NOT_FOLLOWING' }),
        crcs: createMechSystemState({ follow: 'NOT_FOLLOWING' }),
      }),
    },
  },
} satisfies MockedResponseOf<typeof GET_TELESCOPE_STATE>;

const scsFollowMutationMock = {
  request: {
    query: SCS_FOLLOW_MUTATION,
    variables: { enable: true },
  },
  result: { data: { scsFollow: operationOutcome } },
} satisfies MockedResponseOf<typeof SCS_FOLLOW_MUTATION>;

const crcsFollowMutationMock = {
  request: {
    query: ROTATOR_FOLLOW_MUTATION,
    variables: { enable: true },
  },
  result: { data: { rotatorFollow: operationOutcome } },
} satisfies MockedResponseOf<typeof ROTATOR_FOLLOW_MUTATION>;

const scsFollowFailureMock = {
  request: {
    query: SCS_FOLLOW_MUTATION,
    variables: { enable: true },
  },
  result: vi.fn(() => ({
    data: { scsFollow: failedOperationOutcome },
  })),
} satisfies MockedResponseOf<typeof SCS_FOLLOW_MUTATION>;
