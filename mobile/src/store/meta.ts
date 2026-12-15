import type { Db } from "../db/adapter";

/**
 * What the phone keeps about its copies: `since`, the server's time at the
 * last sync, sent with the next one; `lastSyncAt`, the phone's time at that
 * sync, for the sync bar; `email`, the account the copies belong to.
 */
export type MetaKey = "since" | "lastSyncAt" | "email";

/** The stored value, or null when the key was never set. */
export async function getMeta(db: Db, key: MetaKey): Promise<string | null> {
  const rows = await db.all<{ value: string }>(
    "SELECT value FROM meta WHERE key = ?",
    [key],
  );
  return rows[0]?.value ?? null;
}

/** Stores the value, replacing the one set before. */
export async function setMeta(
  db: Db,
  key: MetaKey,
  value: string,
): Promise<void> {
  await db.run("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)", [
    key,
    value,
  ]);
}
