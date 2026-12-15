import type { SyncRequest, SyncResponse } from "../../../shared/sync.js";
import { ApiError, NetworkError } from "../api";
import type { Db } from "../db/adapter";
import { getMeta, setMeta } from "../store/meta";
import { dropMissing, saveCopies } from "../store/serverCopies";

/**
 * How a sync ends. `offline`: the server never answered. `signedOut`: it no
 * longer accepts the token. `failed`: anything else. Only `synced` changes
 * the local data.
 */
export type SyncResult = "synced" | "offline" | "signedOut" | "failed";

export type SyncOptions = {
  /** The signed-in account, which the local data must belong to. */
  email: string;
  /** Posts the body to /api/sync and gives the answer. */
  send: (body: SyncRequest) => Promise<SyncResponse>;
  /** Called once if the answer takes long: the server is waking up. */
  onSlow: () => void;
};

/** An awake server answers well before this. */
const SLOW_MS = 5_000;

/**
 * Brings the local data up to date with the server, once. It never rejects.
 * The caller runs one sync at a time.
 */
export async function syncOnce(
  db: Db,
  { email, send, onSlow }: SyncOptions,
): Promise<SyncResult> {
  try {
    const since = await getMeta(db, "since");

    const timer = setTimeout(onSlow, SLOW_MS);
    let answer: SyncResponse;
    try {
      answer = await send({ since, ops: [] });
    } finally {
      clearTimeout(timer);
    }

    const stored = await store(db, { email, since, answer });
    return stored ? "synced" : "failed";
  } catch (err) {
    if (err instanceof NetworkError) return "offline";
    if (err instanceof ApiError && err.status === 401) return "signedOut";
    console.warn("Sync failed:", err);
    return "failed";
  }
}

type Received = {
  email: string;
  /** The `since` the answer was asked for with. */
  since: string | null;
  answer: SyncResponse;
};

/**
 * Stores the answer, all of it or nothing. Gives false, storing nothing, when
 * the local data was erased since the request: signed out, then perhaps
 * signed in again.
 */
async function store(
  db: Db,
  { email, since, answer }: Received,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    // Changes nothing, but a transaction that starts with a write waits for
    // another connection's to end. One that starts with a read fails with
    // "database is locked" if another connection writes before it does.
    await tx.run("UPDATE meta SET value = value WHERE key = 'email'");

    // Another account's data, or the same account's, erased and started
    // again: the answer lacks what it got before `since`.
    if ((await getMeta(tx, "email")) !== email) return false;
    if ((await getMeta(tx, "since")) !== since) return false;

    await saveCopies(tx, answer.applications);
    await dropMissing(tx, answer.ids);
    await setMeta(tx, "since", answer.serverNow);
    await setMeta(tx, "lastSyncAt", new Date().toISOString());
    return true;
  });
}
