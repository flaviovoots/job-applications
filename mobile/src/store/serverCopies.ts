import type { SyncApplication } from "../../../shared/sync.js";
import type { Db } from "../db/adapter";

// The applications as the server last sent them, active and trashed, each
// stored whole as JSON. Only a sync writes them. saveCopies runs a statement
// per application, so a caller that needs all or none uses a transaction.

/** Stores the applications, each replacing a copy with the same id. */
export async function saveCopies(
  db: Db,
  applications: SyncApplication[],
): Promise<void> {
  for (const application of applications) {
    await db.run(
      "INSERT OR REPLACE INTO server_copies (id, doc) VALUES (?, ?)",
      [application.id, JSON.stringify(application)],
    );
  }
}

/**
 * Deletes the copies whose id isn't in `ids`, the server's full list, and
 * that have no queued operation: one waiting still shows its change.
 */
export async function dropMissing(db: Db, ids: string[]): Promise<void> {
  // The list goes in as one JSON parameter, whatever its length.
  await db.run(
    `DELETE FROM server_copies
     WHERE id NOT IN (SELECT value FROM json_each(?))
       AND id NOT IN (SELECT app_id FROM outbox)`,
    [JSON.stringify(ids)],
  );
}

/** Every copy, active and trashed, in no set order. */
export async function listCopies(db: Db): Promise<SyncApplication[]> {
  const rows = await db.all<{ doc: string }>("SELECT doc FROM server_copies");
  return rows.map((row) => JSON.parse(row.doc) as SyncApplication);
}

/** One copy, active or trashed, or null when the phone has none. */
export async function getCopy(
  db: Db,
  id: string,
): Promise<SyncApplication | null> {
  const rows = await db.all<{ doc: string }>(
    "SELECT doc FROM server_copies WHERE id = ?",
    [id],
  );
  return rows[0] ? (JSON.parse(rows[0].doc) as SyncApplication) : null;
}
