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

/** Erases the server copies and everything in meta. The tables stay. */
export async function eraseLocalData(db: Db): Promise<void> {
  await db.transaction(erase);
}

// Runs inside a transaction: copies erased with `since` still stored would
// never come back, as the next sync asks only for what changed after it.
async function erase(tx: Db): Promise<void> {
  await tx.run("DELETE FROM server_copies");
  await tx.run("DELETE FROM meta");
}
