import { openDropdown, selectDropdownOption } from '@gemini-hlsw/lucuma-common-ui/testing';
import { GET_ALTAIR_INSTRUMENT, UPDATE_ALTAIR_INSTRUMENT } from '@gql/configs/AltairInstrument';
import type { MockedResponseOf } from '@gql/util';
import { page } from 'vitest/browser';

import { createAltairInstrument } from '@/test/create';
import { type RenderResultWithStore, renderWithContext } from '@/test/render';
import type { AltairInstrument } from '@/types';

import { Altair } from './AdaptiveOptics';

describe(Altair, () => {
  let sut: RenderResultWithStore;
  beforeEach(async () => {
    sut = await renderWithContext(<Altair canEdit={true} />, {
      mocks: [getAltairInstrumentMock, updateAltairInstrumentMock],
    });
  });

  it('should show the mode from the observation without a way to change it', async () => {
    await expect.element(sut.getByTestId('altair-mode')).toHaveTextContent('LGS');
    expect(sut.getByLabelText('Mode').elements()).toHaveLength(0);
  });

  it('should save a changed parameter', async () => {
    await sut.getByLabelText('Force').click();

    expect(updateAltairInstrumentMock.request.variables).toHaveBeenCalledExactlyOnceWith({ pk: 1, force: true });
  });

  it('should save the automatic field lens as null', async () => {
    await selectDropdownOption(sut, { label: 'Field Lens' }, 'Auto');

    expect(updateAltairInstrumentMock.request.variables).toHaveBeenCalledExactlyOnceWith({ pk: 1, fieldLens: null });
  });

  it('should not offer the field lens Out position in a laser mode', async () => {
    await openDropdown(sut, { label: 'Field Lens' });

    const listbox = page.getByRole('listbox');
    await expect.element(listbox.getByRole('option', { name: 'In', exact: true })).toBeVisible();
    expect(listbox.getByRole('option', { name: 'Out', exact: true }).elements()).toHaveLength(0);
  });
});

const getAltairInstrumentMock = {
  request: {
    query: GET_ALTAIR_INSTRUMENT,
    variables: {},
  },
  result: {
    data: {
      altairInstrument: createAltairInstrument({ mode: 'LGS', fieldLens: 'IN' }),
    },
  },
} satisfies MockedResponseOf<typeof GET_ALTAIR_INSTRUMENT>;

const updateAltairInstrumentMock = {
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
