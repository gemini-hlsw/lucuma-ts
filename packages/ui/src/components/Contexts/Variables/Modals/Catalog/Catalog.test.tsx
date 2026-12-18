import type { MockedResponseOf } from '@gemini-hlsw/lucuma-common-ui/testing';
import { GET_ALTAIR_INSTRUMENT, UPDATE_ALTAIR_INSTRUMENT } from '@gql/configs/AltairInstrument';
import { GET_CONFIGURATION, UPDATE_CONFIGURATION } from '@gql/configs/Configuration';
import { GET_ENGINEERING_TARGETS } from '@gql/configs/EngineeringTarget';
import { GET_ROTATOR } from '@gql/configs/Rotator';
import { GET_TARGETS, REMOVE_AND_CREATE_BASE_TARGETS } from '@gql/configs/Target';
import { page } from 'vitest/browser';

import { catalogVisibleAtom } from '@/components/atoms/catalog';
import {
  createAltairInstrument,
  createConfiguration,
  createDeclination,
  createProperMotion,
  createRightAscension,
  createRotator,
  createTarget,
} from '@/test/create';
import { renderWithContext } from '@/test/render';
import type { AltairInstrument, Configuration, EngineeringTarget } from '@/types';

import { Catalog } from './Catalog';

describe(Catalog, () => {
  beforeEach(async () => {
    await renderWithContext(<Catalog />, {
      initialValues: [[catalogVisibleAtom, true]],
      mocks: [
        getConfigurationMock,
        updateConfigurationMock,
        getRotatorMock,
        getEngineeringTargetsMock,
        getTargetsMock,
        removeAndCreateBaseTargetsMock,
        getAltairInstrumentMock,
        updateAltairInstrumentMock,
      ],
    });
  });

  it('should clear the Altair configuration when a catalog target is imported', async () => {
    const dialog = page.getByRole('dialog', { name: 'Import from catalog' });
    await expect.element(dialog).toBeVisible();

    await page.getByText('Catalog star').click();
    await page.getByRole('button', { name: 'Import to Navigate' }).click();

    await expect
      .poll(() => updateAltairInstrumentMock.request.variables)
      .toHaveBeenCalledExactlyOnceWith({ pk: 1, mode: null, fieldLens: null, ndFilter: 'OUT' });
    // The dialog closes only after the mutation results arrive
    await expect.element(dialog).not.toBeInTheDocument();
  });
});

const catalogTarget = {
  __typename: 'EngineeringTarget',
  pk: 1,
  id: 'e-1',
  name: 'Catalog star',
  ra: createRightAscension(),
  dec: createDeclination(),
  az: null,
  el: null,
  properMotion: createProperMotion(),
  radialVelocity: 0,
  parallax: 0,
  epoch: 'J2000.000',
  type: 'SCIENCE',
  wavelength: 400,
  instrument: 'GMOS_NORTH',
  createdAt: '2024-09-25T11:57:29.410Z',
  rotatorAngle: null,
  rotatorMode: null,
  baffleMode: 'AUTO',
  centralBaffle: null,
  deployableBaffle: null,
} satisfies EngineeringTarget;

const getEngineeringTargetsMock = {
  request: { query: GET_ENGINEERING_TARGETS, variables: {} },
  result: { data: { engineeringTargets: [catalogTarget] } },
} satisfies MockedResponseOf<typeof GET_ENGINEERING_TARGETS>;

const getConfigurationMock = {
  request: { query: GET_CONFIGURATION, variables: () => true },
  result: { data: { configuration: createConfiguration() } },
} satisfies MockedResponseOf<typeof GET_CONFIGURATION>;

const updateConfigurationMock = {
  request: { query: UPDATE_CONFIGURATION, variables: () => true },
  result: (arg) => ({
    data: {
      updateConfiguration: { ...getConfigurationMock.result.data.configuration, ...(arg as Partial<Configuration>) },
    },
  }),
} satisfies MockedResponseOf<typeof UPDATE_CONFIGURATION>;

const getRotatorMock = {
  request: { query: GET_ROTATOR, variables: {} },
  result: { data: { rotator: createRotator() } },
} satisfies MockedResponseOf<typeof GET_ROTATOR>;

const getTargetsMock = {
  request: { query: GET_TARGETS, variables: {} },
  result: { data: { targets: [] } },
} satisfies MockedResponseOf<typeof GET_TARGETS>;

const removeAndCreateBaseTargetsMock = {
  request: { query: REMOVE_AND_CREATE_BASE_TARGETS, variables: () => true },
  result: { data: { removeAndCreateBaseTargets: [createTarget({ pk: 100, name: 'Catalog star' })] } },
} satisfies MockedResponseOf<typeof REMOVE_AND_CREATE_BASE_TARGETS>;

const getAltairInstrumentMock = {
  request: { query: GET_ALTAIR_INSTRUMENT, variables: {} },
  result: { data: { altairInstrument: createAltairInstrument({ mode: 'NGS', fieldLens: 'IN', ndFilter: 'IN' }) } },
} satisfies MockedResponseOf<typeof GET_ALTAIR_INSTRUMENT>;

const updateAltairInstrumentMock = {
  request: { query: UPDATE_ALTAIR_INSTRUMENT, variables: vi.fn().mockReturnValue(true) },
  result: (arg) => ({
    data: {
      updateAltairInstrument: {
        ...getAltairInstrumentMock.result.data.altairInstrument,
        ...(arg as Partial<AltairInstrument>),
      },
    },
  }),
} satisfies MockedResponseOf<typeof UPDATE_ALTAIR_INSTRUMENT>;
