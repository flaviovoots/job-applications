import { QueryClient, useQuery } from "@tanstack/react-query";

import type { ApplicationSummary } from "../../../shared/api.js";
import { sortApplications } from "../../../shared/listView.js";
import type { SyncApplication } from "../../../shared/sync.js";
import type { Db } from "../db/adapter";
import { useDatabase } from "../db/DatabaseProvider";
import { unsentChanges } from "./account";
import { listProblems } from "./problems";
import { getVisible, listVisible } from "./visible";

/**
 * The active applications as the phone shows them, waiting changes
 * included, in the web list's default order.
 */
export async function readList(db: Db): Promise<ApplicationSummary[]> {
  const apps = await listVisible(db);
  return sortApplications(apps.filter((app) => app.deletedAt === null));
}

/**
 * One active application as the phone shows it, or null when it's missing
 * or in Trash, waiting to go there included.
 */
export async function readDetail(
  db: Db,
  id: string,
): Promise<SyncApplication | null> {
  const app = await getVisible(db, id);
  return app?.deletedAt === null ? app : null;
}

/** The changes waiting for the server, and the refused ones still open. */
export type QueueCounts = { waiting: number; problems: number };

async function readQueueCounts(db: Db): Promise<QueueCounts> {
  const { waiting, problems } = await unsentChanges(db);
  return { waiting, problems };
}

/**
 * The client for the queries below. They read SQLite, never the network, so
 * they run offline too, stay fresh until something invalidates them, and
 * don't retry.
 */
export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { networkMode: "always", staleTime: Infinity, retry: false },
    },
  });
}

/**
 * Every key starts with it, so invalidating it refreshes the list and the
 * details.
 */
export const APPLICATIONS = "applications";

/** The key of the queue's counts, and the start of the Sync problems' key. */
export const QUEUE = "queue";

/**
 * Reads the local data again, for the screens that show it: the list, the
 * details, the queue's counts and the Sync problems. Call it after any write
 * to the database; it resolves once the queries on screen have read.
 */
export async function refreshLocalData(
  queryClient: QueryClient,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: [APPLICATIONS] }),
    queryClient.invalidateQueries({ queryKey: [QUEUE] }),
  ]);
}

export function useApplicationList() {
  const db = useDatabase();
  return useQuery({ queryKey: [APPLICATIONS], queryFn: () => readList(db) });
}

/** `data` is null when there's no active application with the id. */
export function useApplication(id: string) {
  const db = useDatabase();
  return useQuery({
    queryKey: [APPLICATIONS, id],
    queryFn: () => readDetail(db, id),
  });
}

/** The changes waiting and the open problems, for the sync bar. */
export function useQueueCounts() {
  const db = useDatabase();
  return useQuery({ queryKey: [QUEUE], queryFn: () => readQueueCounts(db) });
}

/** The open problems, the newest first. */
export function useSyncProblems() {
  const db = useDatabase();
  return useQuery({
    queryKey: [QUEUE, "problems"],
    queryFn: () => listProblems(db),
  });
}
