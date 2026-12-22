import { getRandomBytes } from "expo-crypto";

import type { Op } from "../../../shared/sync.js";
import type { Db } from "../db/adapter";

// The phone's changes waiting for the server, oldest first. A sync sends
// them in seq order and deletes each one the server answers for.

/** An operation as a screen makes it: the queue gives its `seq`. */
export type NewOp = WithoutSeq<Op>;

// Omit on each type of operation, not on the union: the union's Omit keeps
// only the keys they all share.
type WithoutSeq<T> = T extends unknown ? Omit<T, "seq"> : never;

/**
 * Queues the operations in the order given, all of them or none. It reads
 * nothing: a transaction that starts with a write waits for a sync's to end,
 * where one that starts with a read can fail with "database is locked".
 */
export async function queueOps(db: Db, ops: NewOp[]): Promise<void> {
  if (ops.length === 0) return;
  await db.transaction(async (tx) => {
    for (const op of ops) {
      await tx.run("INSERT INTO outbox (app_id, op) VALUES (?, ?)", [
        op.appId,
        JSON.stringify(op),
      ]);
    }
  });
}

/** Every queued operation, in `seq` order. */
export async function listOps(db: Db): Promise<Op[]> {
  const rows = await db.all<{ seq: number; op: string }>(
    "SELECT seq, op FROM outbox ORDER BY seq",
  );
  return rows.map((row) => ({
    ...(JSON.parse(row.op) as NewOp),
    seq: row.seq,
  }));
}

/** Deletes the operations with these seqs; an unknown one is skipped. */
export async function deleteOps(db: Db, seqs: number[]): Promise<void> {
  // The list goes in as one JSON parameter, whatever its length.
  await db.run(
    "DELETE FROM outbox WHERE seq IN (SELECT value FROM json_each(?))",
    [JSON.stringify(seqs)],
  );
}

/** How many operations are waiting. */
export async function countOps(db: Db): Promise<number> {
  const [row] = await db.all<{ n: number }>("SELECT COUNT(*) AS n FROM outbox");
  return row.n;
}

/**
 * An id for an application made on the phone, in the server's format: 24
 * lowercase hex digits, the time in seconds, then 8 random bytes.
 */
export function newId(): string {
  const seconds = Math.floor(Date.now() / 1000);
  return (
    hex(seconds, 4) + Array.from(getRandomBytes(8), (b) => hex(b, 1)).join("")
  );
}

function hex(value: number, bytes: number): string {
  return value.toString(16).padStart(bytes * 2, "0");
}
