import { useState } from "react";

import { useSync } from "./SyncProvider";

/**
 * The props of a list's or a RefreshControl's pull to refresh: it syncs, with
 * the spinner until the sync ends. A sync that nobody pulled for shows in the
 * sync bar only.
 */
export function usePullToRefresh() {
  const { syncNow } = useSync();
  const [refreshing, setRefreshing] = useState(false);

  async function sync() {
    setRefreshing(true);
    try {
      await syncNow();
    } finally {
      setRefreshing(false);
    }
  }

  return { refreshing, onRefresh: () => void sync() };
}
