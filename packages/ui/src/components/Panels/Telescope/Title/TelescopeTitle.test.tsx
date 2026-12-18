import { ToastOutlet } from '@gemini-hlsw/lucuma-common-ui';
import type { MockedResponseOf } from '@gemini-hlsw/lucuma-common-ui/testing';
import { GET_CONFIGURATION } from '@gql/configs/Configuration';
import { GET_GUIDE_LOOP } from '@gql/configs/GuideLoop';
import { GET_ROTATOR } from '@gql/configs/Rotator';
import { REFRESH_EPHEMERIS_FILES_MUTATION } from '@gql/server/Ephemeris';
import type { Site } from '@gql/server/gen/graphql';
import { page } from 'vitest/browser';

import { createConfiguration, createGuideLoop, createRotator } from '@/test/create';
import { renderWithContext } from '@/test/render';

import { TelescopeTitle } from './TelescopeTitle';

describe(TelescopeTitle, () => {
  beforeEach(() => {
    // 10:00 in Hawaii, but already 17:00 in Chile, where the next night started at 14:00
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T20:00:00Z') });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each<{ site: Site; observingNight: string }>([
    { site: 'GN', observingNight: '2026-12-16' },
    { site: 'GS', observingNight: '2026-12-17' },
  ])('should refresh the ephemerides for the observing night at $site', async ({ site, observingNight }) => {
    await renderWithContext(
      <>
        <ToastOutlet />
        <TelescopeTitle prevPanel={vi.fn()} nextPanel={vi.fn()} />
      </>,
      {
        mocks: [getConfigurationMock, getRotatorMock, getGuideLoopMock, refreshEphemerisFilesMock(observingNight)],
        serverConfig: { site },
      },
    );

    await page.getByLabelText('Settings').click();
    await page.getByRole('button', { name: 'Refresh TCS ephemerides' }).click();

    await expect.element(page.getByText(`Ephemerides refreshed (for ${observingNight})`)).toBeVisible();
  });
});

const getConfigurationMock = {
  request: { query: GET_CONFIGURATION, variables: {} },
  result: { data: { configuration: createConfiguration() } },
} satisfies MockedResponseOf<typeof GET_CONFIGURATION>;

const getRotatorMock = {
  request: { query: GET_ROTATOR, variables: {} },
  result: { data: { rotator: createRotator() } },
} satisfies MockedResponseOf<typeof GET_ROTATOR>;

const getGuideLoopMock = {
  request: { query: GET_GUIDE_LOOP, variables: {} },
  result: { data: { guideLoop: createGuideLoop() } },
} satisfies MockedResponseOf<typeof GET_GUIDE_LOOP>;

// Only answers a refresh for exactly this observing night
const refreshEphemerisFilesMock = (observingNight: string) =>
  ({
    request: { query: REFRESH_EPHEMERIS_FILES_MUTATION, variables: { observingNight } },
    result: {
      data: { refreshEphemerisFiles: { __typename: 'OperationOutcome', result: 'SUCCESS', msg: '' } },
    },
  }) satisfies MockedResponseOf<typeof REFRESH_EPHEMERIS_FILES_MUTATION>;
