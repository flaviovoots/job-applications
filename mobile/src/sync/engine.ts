import { FIELD_LABELS } from "../../../shared/fields.js";
import type {
  Op,
  OpResult,
  SyncRequest,
  SyncResponse,
} from "../../../shared/sync.js";
import { ApiError, NetworkError } from "../api";
import type { Db } from "../db/adapter";
import { getMeta, setMeta } from "../store/meta";
import { deleteOps, listOps } from "../store/outbox";
import { addProblem } from "../store/problems";
import { dropMissing, saveCopies } from "../store/serverCopies";
import { getVisible } from "../store/visible";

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

/** The server refuses a body over 100 KB; this leaves room for the rest. */
const MAX_OPS_BYTES = 90 * 1024;

/**
 * Sends the queued operations, or the first of them when they don't all fit
 * in a request, and brings the local data up to date with the server. It
 * never rejects. The caller runs one sync at a time.
 */
export async function syncOnce(
  db: Db,
  { email, send, onSlow }: SyncOptions,
): Promise<SyncResult> {
  try {
    const since = await getMeta(db, "since");
    const ops = firstBatch(await listOps(db));

    const timer = setTimeout(onSlow, SLOW_MS);
    let answer: SyncResponse;
    try {
      answer = await send({ since, ops });
    } finally {
      clearTimeout(timer);
    }
    // Stored without them, it would count as synced with the operations still
    // queued, and they'd be sent again at once, forever.
    if (!ops.every((op, i) => answer.results[i]?.seq === op.seq)) {
      throw new Error("The answer lacks an operation's result");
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

// The operations from the start of the queue that fit in MAX_OPS_BYTES of
// JSON. The first always goes, or it would block the queue for good.
function firstBatch(ops: Op[]): Op[] {
  const encoder = new TextEncoder();
  let bytes = 0;
  const end = ops.findIndex((op, i) => {
    // And the comma after it.
    bytes += encoder.encode(JSON.stringify(op)).length + 1;
    return i > 0 && bytes > MAX_OPS_BYTES;
  });
  return end === -1 ? ops : ops.slice(0, end);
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

    const now = new Date().toISOString();
    // First, since dropMissing keeps a copy that has a queued operation: an
    // application deleted forever elsewhere goes with its refused change.
    await takeResults(tx, answer.results, now);
    await saveCopies(tx, answer.applications);
    await dropMissing(tx, answer.ids);
    await setMeta(tx, "since", answer.serverNow);
    await setMeta(tx, "lastSyncAt", now);
    return true;
  });
}

// Takes the operations the server answered for off the queue, the refused
// ones to Sync problems. One no longer queued was erased by a sign-out, so
// its result is dropped.
async function takeResults(
  tx: Db,
  results: OpResult[],
  at: string,
): Promise<void> {
  const queued = new Map((await listOps(tx)).map((op) => [op.seq, op]));
  for (const result of results) {
    const { seq, outcome } = result;
    const op = queued.get(seq);
    if (!op || (outcome !== "rejected" && outcome !== "notFound")) continue;
    // Read while the operations are still queued, so it has the names the
    // phone shows. It's null when an earlier sync removed the application,
    // under a form that was left open.
    const app = await getVisible(tx, op.appId);
    await addProblem(tx, {
      op,
      outcome,
      message: refusalReason(result),
      application: app ? `${app.company} – ${app.role}` : "Unknown application",
      at,
    });
  }
  await deleteOps(
    tx,
    results.map((result) => result.seq),
  );
}

function refusalReason({ outcome, error, fields }: OpResult): string {
  if (outcome === "notFound") {
    return "It was deleted forever on another device.";
  }
  const labels: Partial<Record<string, string>> = FIELD_LABELS;
  const messages = Object.entries(fields ?? {}).map(
    ([field, message]) => `${labels[field] ?? field}: ${message}`,
  );
  return messages.join("\n") || error || "The server refused it.";
}
