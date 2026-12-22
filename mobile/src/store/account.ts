import type { Db } from "../db/adapter";
import { getMeta, setMeta } from "./meta";

/**
 * Makes the local data this account's, before its first sync: data stored for
 * another email, or for none, is erased. The account's own data stays.
 */
export async function claimLocalData(db: Db, email: string): Promise<void> {
  // Read before the transaction: one that reads before its first write can
  // fail when a sync writes in between.
  if ((await getMeta(db, "email")) === email) return;

  await db.transaction(async (tx) => {
    await erase(tx);
    await setMeta(tx, "email", email);
  });
}

/**
 * Erases the server copies, the queue, the Sync problems and everything in
 * meta. The tables stay.
 */
export async function eraseLocalData(db: Db): Promise<void> {
  await db.transaction(erase);
}

/** What signing out, or in with another account, would lose. */
export type UnsentChanges = {
  /** Changes waiting for the server. */
  waiting: number;
  /** Refused changes still open in Sync problems. */
  problems: number;
  /** The account they belong to, or null when none is stored. */
  email: string | null;
};

/** The unsent changes and their account, read in one statement. */
export async function unsentChanges(db: Db): Promise<UnsentChanges> {
  const [row] = await db.all<UnsentChanges>(
    `SELECT (SELECT COUNT(*) FROM outbox) AS waiting,
            (SELECT COUNT(*) FROM sync_problems) AS problems,
            (SELECT value FROM meta WHERE key = 'email') AS email`,
  );
  return row;
}

// Runs inside a transaction: copies erased with `since` still stored would
// never come back, as the next sync asks only for what changed after it.
// The queue's seqs go on from the last: AUTOINCREMENT keeps its counter when
// the rows are deleted, and the server, which keeps the phone's last seq when
// the same account signs in again, would skip a seq given twice.
async function erase(tx: Db): Promise<void> {
  await tx.run("DELETE FROM server_copies");
  await tx.run("DELETE FROM outbox");
  await tx.run("DELETE FROM sync_problems");
  await tx.run("DELETE FROM meta");
}
