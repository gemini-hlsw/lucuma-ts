import { selectDropdownOption, visibleLabel } from '@gemini-hlsw/lucuma-common-ui/testing';
import { CAL_PARAMS } from '@gql/configs/CalParams';
import {
  AC_FILTER,
  AC_LENS,
  AC_MECHS_STATE,
  AC_MECHS_STATE_SUB,
  AC_ND_FILTER,
  AC_WINDOW_SIZE,
} from '@gql/server/MechsState';
import type { MockedResponseOf } from '@gql/util';

import { createAcMechs, createCalParams } from '@/test/create';
import { failedOperationOutcome, operationOutcome } from '@/test/helpers';
import { renderWithContext } from '@/test/render';
import type { OperationOutcome } from '@/types';

import { ACHR } from './ACHR';

describe(ACHR, () => {
  it('should render', async () => {
    const sut = await renderWithContext(<ACHR disabled={false} />, { mocks });
    await expect.element(sut.getByLabelText('Lens', { exact: true })).toHaveValue('AC');
    expect(sut.getByLabelText('Filter', { exact: true })).toHaveValue('B-blue');
    expect(sut.getByLabelText('Neutral density', { exact: true })).toHaveValue('nd100');
  });

  it.each([
    ['Lens', 'Select lens pos', 'HRWFS', 'AC'],
    ['Filter', 'Select filter', 'V-green', 'B-blue'],
    ['Neutral density', 'Select state', 'nd1000', 'nd100'],
  ])('lets the operator retry the %s when the server rejects the command', async (label, dropdown, option, current) => {
    const sut = await renderWithContext(<ACHR disabled={false} />, { mocks: [...mocks, ...rejectedMocks] });

    await selectDropdownOption(sut, dropdown, option);

    const input = sut.getByLabelText(label, { exact: true });
    await expect.element(input).toBeEnabled();
    expect(visibleLabel(input)?.textContent).toBe(current);
  });

  it('shows the selected ROI when the server accepts it', async () => {
    const sut = await renderWithContext(<ACHR disabled={false} />, {
      mocks: [...mocks, windowSizeMock(operationOutcome)],
    });

    await selectDropdownOption(sut, 'Select ROI', '100x100');

    await expect.poll(() => visibleLabel(sut.getByLabelText('ROI'))?.textContent).toBe('100x100');
  });

  it('keeps the previous ROI when the server rejects the new one', async () => {
    const rejected = windowSizeMock(failedOperationOutcome);
    const sut = await renderWithContext(<ACHR disabled={false} />, { mocks: [...mocks, rejected] });

    await selectDropdownOption(sut, 'Select ROI', '100x100');

    await expect.poll(() => rejected.request.variables).toHaveBeenCalled();
    await expect.poll(() => sut.container.querySelector('.p-dropdown-loading')).toBeNull();
    expect(visibleLabel(sut.getByLabelText('ROI'))?.textContent).toBe('Select ROI');
  });
});

const mechsStateMock = {
  request: {
    query: AC_MECHS_STATE,
  },
  maxUsageCount: Infinity,
  result: {
    data: {
      acMechsState: createAcMechs(),
    },
  },
} satisfies MockedResponseOf<typeof AC_MECHS_STATE>;

const mechsStateSubMock = {
  request: {
    query: AC_MECHS_STATE_SUB,
  },
  maxUsageCount: Infinity,
  result: {
    data: {
      acMechsState: createAcMechs(),
    },
  },
} satisfies MockedResponseOf<typeof AC_MECHS_STATE_SUB>;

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

const windowSizeMock = (outcome: OperationOutcome) =>
  ({
    request: {
      query: AC_WINDOW_SIZE,
      variables: vi.fn().mockReturnValue(true),
    },
    result: { data: { acWindowSize: outcome } },
  }) satisfies MockedResponseOf<typeof AC_WINDOW_SIZE>;

const rejectedMocks = [
  {
    request: { query: AC_LENS, variables: () => true },
    result: { data: { acLens: failedOperationOutcome } },
  } satisfies MockedResponseOf<typeof AC_LENS>,
  {
    request: { query: AC_FILTER, variables: () => true },
    result: { data: { acFilter: failedOperationOutcome } },
  } satisfies MockedResponseOf<typeof AC_FILTER>,
  {
    request: { query: AC_ND_FILTER, variables: () => true },
    result: { data: { acNdFilter: failedOperationOutcome } },
  } satisfies MockedResponseOf<typeof AC_ND_FILTER>,
];

const mocks = [mechsStateMock, mechsStateSubMock, calParamsMock];
