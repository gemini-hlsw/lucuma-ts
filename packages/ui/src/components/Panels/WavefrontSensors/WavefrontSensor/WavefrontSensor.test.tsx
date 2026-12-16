import { selectDropdownOption } from '@gemini-hlsw/lucuma-common-ui/testing';
import { GET_CONFIGURATION } from '@gql/configs/Configuration';
import { GUIDE_STATE_QUERY, GUIDE_STATE_SUBSCRIPTION } from '@gql/server/GuideState';
import {
  OIWFS_CONFIG_STATE,
  OIWFS_CONFIG_STATE_SUBSCRIPTION,
  PWFS1_CONFIG_STATE,
  PWFS1_CONFIG_STATE_SUBSCRIPTION,
  PWFS2_CIRCULAR_BUFFER,
  PWFS2_CONFIG_STATE,
  PWFS2_CONFIG_STATE_SUBSCRIPTION,
} from '@gql/server/NavigateState';
import { OIWFS_QL_MODE, PWFS1_OBSERVE, PWFS1_QL_MODE, PWFS2_QL_MODE, TAKE_SKY } from '@gql/server/WavefrontSensors';
import type { MockedResponseOf } from '@gql/util';
import { userEvent } from 'vitest/browser';

import { createConfiguration, createGuideState, createWfsConfigState } from '@/test/create';
import { failedOperationOutcome, operationOutcome } from '@/test/helpers';
import { renderWithContext } from '@/test/render';

import { OiwfsWavefrontSensor, Pwfs1WavefrontSensor, Pwfs2WavefrontSensor } from './WavefrontSensor';

describe('WavefrontSensor', () => {
  it('should render', async () => {
    const sut = await renderWithContext(<OiwfsWavefrontSensor canEdit={true} />, { mocks });

    expect(sut.getByTestId('oiwfs-controls')).toBeVisible();
  });

  it('should send observe with correct frequency', async () => {
    const sut = await renderWithContext(<Pwfs1WavefrontSensor canEdit={true} />, { mocks });
    const freq = 100;

    await selectDropdownOption(sut, 'Select frequency', freq.toString());
    await userEvent.click(sut.getByRole('button', { name: 'Start' }));

    expect(pwfs1ObserveMock.request.variables).toHaveBeenCalledExactlyOnceWith({
      period: { milliseconds: (1 / freq) * 1000 },
    });
  });

  it('lets the operator retry at once when the server rejects the observe', async () => {
    const sut = await renderWithContext(<Pwfs1WavefrontSensor canEdit={true} />, {
      mocks: [{ ...pwfs1ObserveMock, result: { data: { pwfs1Observe: failedOperationOutcome } } }, ...mocks],
    });

    const start = sut.getByRole('button', { name: 'Start' });
    await userEvent.click(start);

    await expect.poll(() => pwfs1ObserveMock.request.variables).toHaveBeenCalledOnce();
    // Shorter than the 1.5 seconds that `useStale` waits for new data
    await expect.element(start, { timeout: 1000 }).toBeEnabled();
  });

  it('should send sky with correct frequency', async () => {
    const sut = await renderWithContext(<OiwfsWavefrontSensor canEdit={true} />, { mocks });
    const freq = 50;

    await selectDropdownOption(sut, 'Select frequency', freq.toString());
    await userEvent.click(sut.getByRole('button', { name: 'Take Sky' }));

    expect(takeSkyMock.request.variables).toHaveBeenCalledExactlyOnceWith({
      period: { milliseconds: (1 / freq) * 1000 },
      wfs: 'GMOS_OIWFS',
    });
  });

  it('should send save when checkbox is clicked', async () => {
    const sut = await renderWithContext(<Pwfs2WavefrontSensor canEdit={true} />, { mocks });
    const saveCheckbox = sut.getByLabelText('Save CB');
    await userEvent.click(saveCheckbox);

    expect(pwfs2CircularBufferMock.request.variables).toHaveBeenCalledExactlyOnceWith({
      enabled: true,
    });
  });

  it('should send QL mode when checkbox is clicked', async () => {
    const sut = await renderWithContext(<Pwfs1WavefrontSensor canEdit={true} />, { mocks });

    await selectDropdownOption(sut, 'Mode', 'On');

    expect(pwfs1QlModeMock.request.variables).toHaveBeenCalledExactlyOnceWith({
      mode: 'ON',
    });
  });
});

const getConfigurationMock = {
  request: {
    query: GET_CONFIGURATION,
    variables: {},
  },
  result: {
    data: {
      configuration: createConfiguration(),
    },
  },
} satisfies MockedResponseOf<typeof GET_CONFIGURATION>;

const getGuideStateMock = {
  request: {
    query: GUIDE_STATE_QUERY,
    variables: {},
  },
  result: {
    data: {
      guideState: createGuideState(),
    },
  },
} satisfies MockedResponseOf<typeof GUIDE_STATE_QUERY>;

const guideStateSubMock = {
  request: {
    query: GUIDE_STATE_SUBSCRIPTION,
    variables: {},
  },
  maxUsageCount: Infinity,
  result: {
    data: {
      guideState: createGuideState(),
    },
  },
} satisfies MockedResponseOf<typeof GUIDE_STATE_SUBSCRIPTION>;

const pwfs1ConfigStateMock = {
  request: {
    query: PWFS1_CONFIG_STATE,
    variables: {},
  },
  result: {
    data: {
      pwfs1ConfigState: createWfsConfigState(),
    },
  },
} satisfies MockedResponseOf<typeof PWFS1_CONFIG_STATE>;

const pwfs1ConfigStateSubMock = {
  request: {
    query: PWFS1_CONFIG_STATE_SUBSCRIPTION,
    variables: {},
  },
  result: {
    data: {
      pwfs1ConfigState: createWfsConfigState(),
    },
  },
} satisfies MockedResponseOf<typeof PWFS1_CONFIG_STATE_SUBSCRIPTION>;

const pwfs2ConfigStateMock = {
  request: {
    query: PWFS2_CONFIG_STATE,
    variables: {},
  },
  result: {
    data: {
      pwfs2ConfigState: createWfsConfigState(),
    },
  },
} satisfies MockedResponseOf<typeof PWFS2_CONFIG_STATE>;

const pwfs2ConfigStateSubMock = {
  request: {
    query: PWFS2_CONFIG_STATE_SUBSCRIPTION,
    variables: {},
  },
  result: {
    data: {
      pwfs2ConfigState: createWfsConfigState(),
    },
  },
} satisfies MockedResponseOf<typeof PWFS2_CONFIG_STATE_SUBSCRIPTION>;

const oiwfsConfigStateMock = {
  request: {
    query: OIWFS_CONFIG_STATE,
    variables: {},
  },
  result: {
    data: {
      oiwfsConfigState: createWfsConfigState(),
    },
  },
} satisfies MockedResponseOf<typeof OIWFS_CONFIG_STATE>;

const oiwfsConfigStateSubMock = {
  request: {
    query: OIWFS_CONFIG_STATE_SUBSCRIPTION,
    variables: {},
  },
  result: {
    data: {
      oiwfsConfigState: createWfsConfigState(),
    },
  },
} satisfies MockedResponseOf<typeof OIWFS_CONFIG_STATE_SUBSCRIPTION>;

const takeSkyMock = {
  request: {
    query: TAKE_SKY,
    variables: vi.fn().mockReturnValue(true),
  },
  result: {
    data: {
      wfsSky: operationOutcome,
    },
  },
} satisfies MockedResponseOf<typeof TAKE_SKY>;

const pwfs1ObserveMock = {
  request: {
    query: PWFS1_OBSERVE,
    variables: vi.fn().mockReturnValue(true),
  },
  result: {
    data: {
      pwfs1Observe: operationOutcome,
    },
  },
} satisfies MockedResponseOf<typeof PWFS1_OBSERVE>;

const pwfs2CircularBufferMock = {
  request: {
    query: PWFS2_CIRCULAR_BUFFER,
    variables: vi.fn().mockReturnValue(true),
  },
  result: {
    data: {
      pwfs2CircularBuffer: operationOutcome,
    },
  },
} satisfies MockedResponseOf<typeof PWFS2_CIRCULAR_BUFFER>;

const pwfs1QlModeMock = {
  request: {
    query: PWFS1_QL_MODE,
    variables: vi.fn().mockReturnValue(true),
  },
  result: {
    data: {
      pwfs1QlMode: operationOutcome,
    },
  },
} satisfies MockedResponseOf<typeof PWFS1_QL_MODE>;

const pwfs2QlModeMock = {
  request: {
    query: PWFS2_QL_MODE,
    variables: vi.fn().mockReturnValue(true),
  },
  result: {
    data: {
      pwfs2QlMode: operationOutcome,
    },
  },
} satisfies MockedResponseOf<typeof PWFS2_QL_MODE>;

const oiwfsQlModeMock = {
  request: {
    query: OIWFS_QL_MODE,
    variables: vi.fn().mockReturnValue(true),
  },
  result: {
    data: {
      oiwfsQlMode: operationOutcome,
    },
  },
} satisfies MockedResponseOf<typeof OIWFS_QL_MODE>;

const mocks = [
  pwfs1ObserveMock,
  takeSkyMock,
  getConfigurationMock,
  pwfs1ConfigStateMock,
  pwfs1ConfigStateSubMock,
  pwfs2ConfigStateMock,
  pwfs2ConfigStateSubMock,
  oiwfsConfigStateMock,
  oiwfsConfigStateSubMock,
  getGuideStateMock,
  guideStateSubMock,
  pwfs2CircularBufferMock,
  pwfs1QlModeMock,
  pwfs2QlModeMock,
  oiwfsQlModeMock,
];
