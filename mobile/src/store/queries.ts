import { QueryClient, useQuery } from "@tanstack/react-query";

import type { ApplicationSummary } from "../../../shared/api.js";
import { sortApplications } from "../../../shared/listView.js";
import type { SyncApplication } from "../../../shared/sync.js";
import type { Db } from "../db/adapter";
import { useDatabase } from "../db/DatabaseProvider";
import { getCopy, listCopies } from "./serverCopies";

/** The active applications, in the web list's default order. */
export async function readList(db: Db): Promise<ApplicationSummary[]> {
  const copies = await listCopies(db);
  return sortApplications(copies.filter((copy) => copy.deletedAt === null));
}

/** One active application, or null when it's missing or in Trash. */
export async function readDetail(
  db: Db,
  id: string,
): Promise<SyncApplication | null> {
  const copy = await getCopy(db, id);
  return copy?.deletedAt === null ? copy : null;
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
