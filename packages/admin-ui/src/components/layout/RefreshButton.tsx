import { useApolloClient } from '@apollo/client/react';
import { Rotate } from '@gemini-hlsw/lucuma-common-ui';
import { type JSX, useState } from 'react';

/** Re-runs every query on screen, as Browse's Refresh does (sc-11848). Filters,
 *  sorting and the selected row are view state, untouched by a refetch, so they
 *  survive it; a paged list restarts its walk from the first page. */
export function RefreshButton(): JSX.Element {
  const client = useApolloClient();
  const [refreshing, setRefreshing] = useState(false);

  const refresh = async (): Promise<void> => {
    setRefreshing(true);
    // A failed query is reported by its own view's status badge, so a rejection
    // here has nothing left to say.
    await Promise.allSettled(client.refetchQueries({ include: 'active' }).results);
    setRefreshing(false);
  };

  return (
    <button
      type="button"
      className="xp-icon-btn"
      title="Refresh — re-query the data on screen, keeping the filters and selection"
      aria-label="Refresh"
      disabled={refreshing}
      onClick={() => void refresh()}
    >
      <Rotate spin={refreshing} />
    </button>
  );
}
