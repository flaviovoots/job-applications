import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { useDatabase } from "../db/DatabaseProvider";
import { type NewOp, queueOps } from "../store/outbox";
import { refreshLocalData } from "../store/queries";
import { useSync } from "./SyncProvider";

/**
 * How a screen changes something: it queues the operations, resolves once the
 * screens' queries have read them, and has them sent soon after. It rejects,
 * with nothing queued, when the database can't be written.
 */
export function useQueueChange(): (ops: NewOp[]) => Promise<void> {
  const db = useDatabase();
  const queryClient = useQueryClient();
  const { syncSoon } = useSync();

  return useCallback(
    async (ops) => {
      await queueOps(db, ops);
      await refreshLocalData(queryClient);
      syncSoon();
    },
    [db, queryClient, syncSoon],
  );
}
