import { fakeJwt, standardUser } from '@gemini-hlsw/lucuma-common-ui/testing';

import { SESSION_CHANNEL, SIGNED_OUT_MESSAGE } from '@/auth/session';

/** A function, so each token's `exp` counts from the moment the test asks for it. */
export const staffToken = (): string => fakeJwt(standardUser('staff'));

/** Resolves once the message has arrived: a channel opened after the session keeper's hears it after the keeper has. */
export async function announceFromOtherTab(): Promise<void> {
  const otherTab = new BroadcastChannel(SESSION_CHANNEL);
  const witness = new BroadcastChannel(SESSION_CHANNEL);
  const delivered = new Promise<void>((resolve) => {
    witness.addEventListener('message', () => resolve(), { once: true });
  });
  otherTab.postMessage(SIGNED_OUT_MESSAGE);
  await delivered;
  witness.close();
  otherTab.close();
}
