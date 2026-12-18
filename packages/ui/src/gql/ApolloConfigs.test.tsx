import { ApolloClient } from '@apollo/client';
import { MockLink } from '@apollo/client/testing';
import { ToastOutlet } from '@gemini-hlsw/lucuma-common-ui';
import type { MockedResponseOf } from '@gemini-hlsw/lucuma-common-ui/testing';
import { Provider } from 'jotai';
import { render } from 'vitest-browser-react';

import { store } from '@/components/atoms/store';
import { failedOperationOutcome, operationOutcome } from '@/test/helpers';
import type { OperationOutcome } from '@/types';

import { makeCache, operationOutcomeLink } from './ApolloConfigs';
import { MOUNT_PARK_MUTATION } from './server/park';

describe('operationOutcomeLink', () => {
  it('shows the server message when a command fails', async () => {
    const sut = await renderToasts();

    await parkMount({ ...failedOperationOutcome, msg: 'Mount is locked' });

    await expect.element(sut.getByText('Command failed: mountPark')).toBeVisible();
    await expect.element(sut.getByText('Mount is locked')).toBeVisible();
  });

  it('shows a toast when a command fails without a message', async () => {
    const sut = await renderToasts();

    await parkMount({ ...failedOperationOutcome, msg: null });

    await expect.element(sut.getByText('Command failed: mountPark')).toBeVisible();
  });

  it('shows no toast when a command succeeds', async () => {
    const sut = await renderToasts();

    await parkMount({ ...operationOutcome, msg: 'Mount parked' });
    // The toast of this later failure proves that a toast for the success had time to show
    await parkMount({ ...failedOperationOutcome, msg: 'Mount is locked' });

    await expect.element(sut.getByText('Mount is locked')).toBeVisible();
    expect(sut.getByRole('alert').elements()).toHaveLength(1);
  });

  it('passes the failed outcome on to the caller', async () => {
    const { data } = await parkMount(failedOperationOutcome);

    expect(data?.mountPark).toEqual(failedOperationOutcome);
  });
});

function renderToasts() {
  return render(
    <Provider store={store}>
      <ToastOutlet />
    </Provider>,
  );
}

function parkMount(outcome: OperationOutcome) {
  const server = new MockLink([
    {
      request: { query: MOUNT_PARK_MUTATION },
      result: { data: { mountPark: outcome } },
    } satisfies MockedResponseOf<typeof MOUNT_PARK_MUTATION>,
  ]);
  const client = new ApolloClient({
    link: operationOutcomeLink.concat(server),
    cache: makeCache(),
  });
  return client.mutate({ mutation: MOUNT_PARK_MUTATION });
}
