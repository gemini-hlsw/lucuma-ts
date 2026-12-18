import type { MockedResponseOf } from '@gemini-hlsw/lucuma-common-ui/testing';
import { GET_CONFIGURATION } from '@gql/configs/Configuration';
import { GET_INSTRUMENT, UPDATE_INSTRUMENT } from '@gql/configs/Instrument';
import { GET_ROTATOR, UPDATE_ROTATOR } from '@gql/configs/Rotator';
import { ACQUISITION_ADJUSTMENT } from '@gql/server/AcquisitionAdjustment';
import { GET_INSTRUMENT_PORT } from '@gql/server/Instrument';
import type { ComponentProps } from 'react';
import { userEvent } from 'vitest/browser';

import { createConfiguration, createInstrumentConfig, createRotator } from '@/test/create';
import { failedOperationOutcome, operationOutcome } from '@/test/helpers';
import { renderWithContext } from '@/test/render';
import type { OperationOutcome } from '@/types';

import { AcquisitionAdjustmentPrompt } from './AcquisitionAdjustmentPrompt';

describe(AcquisitionAdjustmentPrompt, () => {
  it('saves the new angles when the server accepts the adjustment', async () => {
    const sut = await renderWithContext(<AcquisitionAdjustmentPrompt state={state} />, {
      mocks: [...mocks, adjustmentMock(operationOutcome)],
    });

    await userEvent.click(sut.getByRole('button', { name: 'Accept' }));

    await expect.poll(() => updateRotatorMock.request.variables).toHaveBeenCalledExactlyOnceWith({ pk: 1, angle: 10 });
    await expect.poll(() => updateInstrumentMock.request.variables).toHaveBeenCalledExactlyOnceWith({ pk: 1, iaa: 20 });
  });

  it('does not save the new angles when the server rejects the adjustment', async () => {
    const rejected = adjustmentMock(failedOperationOutcome);
    const sut = await renderWithContext(<AcquisitionAdjustmentPrompt state={state} />, {
      mocks: [...mocks, rejected],
    });

    const accept = sut.getByRole('button', { name: 'Accept' });
    await userEvent.click(accept);

    await expect.poll(() => rejected.request.variables).toHaveBeenCalledOnce();
    await expect.element(accept).toBeEnabled();
    expect(updateRotatorMock.request.variables).not.toHaveBeenCalled();
    expect(updateInstrumentMock.request.variables).not.toHaveBeenCalled();
  });
});

const state: ComponentProps<typeof AcquisitionAdjustmentPrompt>['state'] = {
  __typename: 'AcquisitionAdjustmentState',
  offset: {
    __typename: 'Offset',
    p: { __typename: 'OffsetP', arcseconds: 1 },
    q: { __typename: 'OffsetQ', arcseconds: 2 },
  },
  ipa: { __typename: 'Angle', degrees: 10 },
  iaa: { __typename: 'Angle', degrees: 20 },
  command: 'ASK_USER',
};

const adjustmentMock = (outcome: OperationOutcome) =>
  ({
    request: {
      query: ACQUISITION_ADJUSTMENT,
      variables: vi.fn().mockReturnValue(true),
    },
    result: { data: { acquisitionAdjustment: outcome } },
  }) satisfies MockedResponseOf<typeof ACQUISITION_ADJUSTMENT>;

const updateRotatorMock = {
  request: {
    query: UPDATE_ROTATOR,
    variables: vi.fn().mockReturnValue(true),
  },
  result: { data: { updateRotator: createRotator({ angle: 10 }) } },
} satisfies MockedResponseOf<typeof UPDATE_ROTATOR>;

const updateInstrumentMock = {
  request: {
    query: UPDATE_INSTRUMENT,
    variables: vi.fn().mockReturnValue(true),
  },
  result: { data: { updateInstrument: createInstrumentConfig({ iaa: 20 }) } },
} satisfies MockedResponseOf<typeof UPDATE_INSTRUMENT>;

const mocks = [
  {
    request: { query: GET_ROTATOR, variables: {} },
    result: { data: { rotator: createRotator() } },
  } satisfies MockedResponseOf<typeof GET_ROTATOR>,
  {
    request: { query: GET_CONFIGURATION, variables: {} },
    result: { data: { configuration: createConfiguration({ obsInstrument: 'GMOS_NORTH' }) } },
  } satisfies MockedResponseOf<typeof GET_CONFIGURATION>,
  {
    request: { query: GET_INSTRUMENT_PORT, variables: () => true },
    result: { data: { instrumentPort: 3 } },
  } satisfies MockedResponseOf<typeof GET_INSTRUMENT_PORT>,
  {
    request: { query: GET_INSTRUMENT, variables: () => true },
    result: { data: { instrument: createInstrumentConfig() } },
  } satisfies MockedResponseOf<typeof GET_INSTRUMENT>,
  updateRotatorMock,
  updateInstrumentMock,
];
