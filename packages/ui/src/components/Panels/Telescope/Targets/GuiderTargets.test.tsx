import { selectDropdownOption } from '@gemini-hlsw/lucuma-common-ui/testing';
import { GET_ALTAIR_INSTRUMENT, UPDATE_ALTAIR_INSTRUMENT } from '@gql/configs/AltairInstrument';
import { CAL_PARAMS } from '@gql/configs/CalParams';
import { GET_CONFIGURATION, UPDATE_CONFIGURATION } from '@gql/configs/Configuration';
import { GET_INSTRUMENT } from '@gql/configs/Instrument';
import { GET_ROTATOR } from '@gql/configs/Rotator';
import { GET_TARGETS } from '@gql/configs/Target';
import { GET_INSTRUMENT_PORT } from '@gql/server/Instrument';
import { NAVIGATE_STATE, NAVIGATE_STATE_SUBSCRIPTION } from '@gql/server/NavigateState';
import type { MockedResponseOf } from '@gql/util';

import {
  createAltairInstrument,
  createCalParams,
  createConfiguration,
  createInstrumentConfig,
  createRotator,
  createTarget,
} from '@/test/create';
import { type RenderResultWithStore, renderWithContext } from '@/test/render';
import type { AltairInstrument, Configuration } from '@/types';

import { GuiderTargets } from './GuiderTargets';

describe(GuiderTargets, () => {
  let sut: RenderResultWithStore;
  beforeEach(() => {
    updateConfigurationMock.request.variables.mockClear();
  });

  describe('PWFS1', () => {
    beforeEach(async () => {
      sut = await renderWithContext(<GuiderTargets />, {
        mocks: [getConfigurationMock, getTargetsMock, updateConfigurationMock, ...targetSwapButtonMocks],
      });
    });

    const guidingValue = () => sut.getByTestId('p1GuidingType').getByRole('textbox');

    it('should show Normal Guiding by default', async () => {
      await expect.element(guidingValue()).toHaveValue('Normal Guiding');
    });

    it('should save Guiding Off for the selected WFS', async () => {
      await selectDropdownOption(sut, 'PWFS1 guiding', 'Guiding Off');

      expect(updateConfigurationMock.request.variables).toHaveBeenCalledExactlyOnceWith({
        pk: 1,
        p1GuidingType: 'OFF',
      });
      await expect.element(guidingValue()).toHaveValue('Guiding Off');
    });
  });

  describe('AOWFS', () => {
    let updateAltairInstrumentMock: ReturnType<typeof createUpdateAltairInstrumentMock>;
    beforeEach(async () => {
      updateAltairInstrumentMock = createUpdateAltairInstrumentMock();
      sut = await renderWithContext(<GuiderTargets />, {
        mocks: [
          getConfigurationWithAoMock,
          getAoTargetsMock,
          updateConfigurationMock,
          getAltairInstrumentMock,
          updateAltairInstrumentMock,
          ...targetSwapButtonMocks,
        ],
      });
    });

    it('should show the selected AOWFS target', async () => {
      await expect.element(sut.getByText('AOWFS: AO Target')).toBeVisible();
    });

    it('should save Guiding Off for the AOWFS', async () => {
      await selectDropdownOption(sut, 'AOWFS guiding', 'Guiding Off');

      expect(updateConfigurationMock.request.variables).toHaveBeenCalledExactlyOnceWith({
        pk: 1,
        aoGuidingType: 'OFF',
      });
    });

    it('should copy the magnitude of a selected AOWFS target to Altair', async () => {
      await sut.getByText('AO Target 2').click();

      await expect
        .poll(() => updateAltairInstrumentMock.request.variables)
        .toHaveBeenCalledExactlyOnceWith({ pk: 1, guideStarMagnitude: 13 });
      expect(updateConfigurationMock.request.variables).toHaveBeenCalledExactlyOnceWith({
        pk: 1,
        selectedAoTarget: 21,
      });
    });
  });
});

const getAltairInstrumentMock = {
  request: {
    query: GET_ALTAIR_INSTRUMENT,
    variables: {},
  },
  result: {
    data: {
      altairInstrument: createAltairInstrument({ mode: 'NGS', guideStarMagnitude: 9 }),
    },
  },
} satisfies MockedResponseOf<typeof GET_ALTAIR_INSTRUMENT>;

function createUpdateAltairInstrumentMock() {
  return {
    request: {
      query: UPDATE_ALTAIR_INSTRUMENT,
      variables: vi.fn().mockReturnValue(true),
    },
    result: (arg) => ({
      data: {
        updateAltairInstrument: {
          ...getAltairInstrumentMock.result.data.altairInstrument,
          ...(arg as Partial<AltairInstrument>),
        },
      },
    }),
  } satisfies MockedResponseOf<typeof UPDATE_ALTAIR_INSTRUMENT>;
}

const getConfigurationWithAoMock = {
  request: {
    query: GET_CONFIGURATION,
    variables: () => true,
  },
  result: {
    data: {
      configuration: createConfiguration({ selectedOiTarget: null, selectedAoTarget: 20 }),
    },
  },
} satisfies MockedResponseOf<typeof GET_CONFIGURATION>;

const getAoTargetsMock = {
  request: {
    query: GET_TARGETS,
    variables: {},
  },
  result: {
    data: {
      targets: [
        createTarget({ pk: 20, id: 't-020', name: 'AO Target', type: 'AOWFS', magnitude: 9 }),
        createTarget({ pk: 21, id: 't-021', name: 'AO Target 2', type: 'AOWFS', magnitude: 13 }),
      ],
    },
  },
} satisfies MockedResponseOf<typeof GET_TARGETS>;

const getConfigurationMock = {
  request: {
    query: GET_CONFIGURATION,
    variables: () => true,
  },
  result: {
    data: {
      configuration: createConfiguration({ selectedP1Target: 10 }),
    },
  },
} satisfies MockedResponseOf<typeof GET_CONFIGURATION>;

const getTargetsMock = {
  request: {
    query: GET_TARGETS,
    variables: {},
  },
  result: {
    data: {
      targets: [createTarget({ pk: 10, id: 't-010', name: 'P1 Target', type: 'PWFS1' })],
    },
  },
} satisfies MockedResponseOf<typeof GET_TARGETS>;

const updateConfigurationMock = {
  request: {
    query: UPDATE_CONFIGURATION,
    variables: vi.fn().mockReturnValue(true),
  },
  result: (arg) => ({
    data: {
      updateConfiguration: {
        ...getConfigurationMock.result.data.configuration,
        ...(arg as Configuration),
      },
    },
  }),
} satisfies MockedResponseOf<typeof UPDATE_CONFIGURATION>;

const targetSwapButtonMocks = [
  {
    request: {
      query: GET_ROTATOR,
      variables: {},
    },
    result: {
      data: {
        rotator: createRotator(),
      },
    },
  } satisfies MockedResponseOf<typeof GET_ROTATOR>,
  {
    request: {
      query: GET_INSTRUMENT,
      variables: () => true,
    },
    result: {
      data: {
        instrument: createInstrumentConfig({ wfs: 'PWFS1' }),
      },
    },
  } satisfies MockedResponseOf<typeof GET_INSTRUMENT>,
  {
    request: {
      query: GET_INSTRUMENT_PORT,
      variables: () => true,
    },
    result: {
      data: {
        instrumentPort: 3,
      },
    },
  } satisfies MockedResponseOf<typeof GET_INSTRUMENT_PORT>,
  {
    request: {
      query: CAL_PARAMS,
      variables: () => true,
    },
    result: {
      data: {
        calParams: createCalParams(),
      },
    },
  } satisfies MockedResponseOf<typeof CAL_PARAMS>,
  {
    request: {
      query: NAVIGATE_STATE,
      variables: {},
    },
    result: {
      data: {
        navigateState: {
          __typename: 'NavigateState',
          onSwappedTarget: false,
        },
      },
    },
  } satisfies MockedResponseOf<typeof NAVIGATE_STATE>,
  {
    request: {
      query: NAVIGATE_STATE_SUBSCRIPTION,
      variables: {},
    },
    result: {
      data: {
        navigateState: {
          __typename: 'NavigateState',
          onSwappedTarget: false,
        },
      },
    },
  } satisfies MockedResponseOf<typeof NAVIGATE_STATE_SUBSCRIPTION>,
];
