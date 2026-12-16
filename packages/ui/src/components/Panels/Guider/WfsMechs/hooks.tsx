import { isNotNullish, isNullish, type Labelled, when } from '@gemini-hlsw/lucuma-common-ui';
import { hasFailed } from '@gql/server/OperationOutcome';
import { useState } from 'react';

const findLabel = <T,>(options: Labelled<T>[], value: T | undefined) => options.find((o) => o.value === value)?.label;

export function useMovingLabel<T>(loading: boolean, state: T | undefined, options: Labelled<T>[]) {
  const [requestedState, setRequestedState] = useState<T | null>(null);

  if (!loading && requestedState === state && isNotNullish(state)) {
    setRequestedState(null);
  }

  // Moving if:
  // - query has loaded (after mounting component)
  // - state is nullish or different to requested state
  const isMoving = !loading && isNotNullish(requestedState) && (isNullish(state) || requestedState !== state);

  /** Shows `value` as requested while `command` moves the mechanism there. A failed command clears the request. */
  const requestState = async (value: T, command: Promise<{ data?: unknown }>) => {
    setRequestedState(value);
    try {
      const { data } = await command;
      if (hasFailed(data)) setRequestedState(null);
    } catch {
      // The Apollo error link already reports the error
      setRequestedState(null);
    }
  };

  return [
    when(
      isMoving,
      () => `${findLabel(options, state) ?? 'moving'} ➡️ ${findLabel(options, requestedState) ?? 'unknown'}`,
    ),
    requestState,
  ] as const;
}
