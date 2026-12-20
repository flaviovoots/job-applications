import { Router } from "express";
import type { OpResult } from "../../../shared/sync.js";
import * as repo from "../applications/repo.js";
import { MobileDevice } from "../auth/devices.js";
import { HttpError } from "../http/errors.js";
import { runOp } from "./apply.js";

// A write that started before one sync and finished after it is caught by
// the next one. Getting a document twice is harmless.
const OVERLAP_MS = 2 * 60 * 1000;

type QueuedOp = Record<string, unknown> & { seq: number };

function invalid(): HttpError {
  return new HttpError(400, "Invalid sync request");
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// A SyncRequest: since is null or a time Date can read, and each operation
// has a whole seq above the one before it. Anything else in an operation is
// runOp's to refuse, so the queue behind it isn't blocked.
function readRequest(body: unknown): { since: Date | null; ops: QueuedOp[] } {
  if (!isObject(body)) throw invalid();
  const { since, ops } = body;
  if (!Array.isArray(ops)) throw invalid();
  let previous = 0;
  for (const op of ops) {
    const seq: unknown = isObject(op) ? op.seq : undefined;
    if (!Number.isSafeInteger(seq) || (seq as number) <= previous) {
      throw invalid();
    }
    previous = seq as number;
  }
  if (since === null) return { since: null, ops };
  if (typeof since !== "string") throw invalid();
  const time = new Date(since);
  if (Number.isNaN(time.getTime())) throw invalid();
  return { since: time, ops };
}

// ponytail: in-process, which holds while the server runs one instance
// (Render's free plan); with more, the lock moves into the device document.
const running = new Map<string, Promise<unknown>>();

// One sync of a phone at a time: a request the phone gave up on can still
// arrive alongside its retry, and the two would record conflicts with each
// other.
function oneAtATime<T>(deviceId: string, work: () => Promise<T>): Promise<T> {
  const mine = (running.get(deviceId) ?? Promise.resolve()).then(work);
  const settled = mine.catch(() => undefined);
  running.set(deviceId, settled);
  void settled.then(() => {
    if (running.get(deviceId) === settled) running.delete(deviceId);
  });
  return mine;
}

// Runs each operation above lastAppliedSeq and records its seq straight
// after, so a retry after an error skips the ones that ran. One at or below
// it gets its refused result back, or duplicate.
async function runOps(
  userId: string,
  deviceId: string,
  ops: QueuedOp[],
): Promise<OpResult[]> {
  const now = new Date();
  // The phone has every result below its first seq; with no operations, all.
  const below = ops[0]?.seq ?? Number.MAX_SAFE_INTEGER;
  const device = await MobileDevice.findOneAndUpdate(
    { _id: deviceId },
    { $pull: { refused: { seq: { $lt: below } } } },
    { returnDocument: "after" },
  );
  // Signed out since requireAuth read it.
  if (device === null) throw new HttpError(401, "Not signed in");

  const results: OpResult[] = [];
  for (const op of ops) {
    if (op.seq <= device.lastAppliedSeq) {
      const kept = device.refused.find((entry) => entry.seq === op.seq);
      results.push(
        kept
          ? (kept.toObject() as OpResult)
          : { seq: op.seq, outcome: "duplicate" },
      );
      continue;
    }
    const result: OpResult = { seq: op.seq, ...(await runOp(userId, op, now)) };
    const refused =
      result.outcome === "rejected" || result.outcome === "notFound";
    await MobileDevice.updateOne(
      { _id: deviceId },
      {
        $set: { lastAppliedSeq: op.seq },
        ...(refused && { $push: { refused: result } }),
      },
    );
    results.push(result);
  }
  return results;
}

// Mounted on /api/sync after requireAuth, so req.user is always set. Only a
// phone's bearer token sets deviceId: the web app never syncs.
export function syncRouter(): Router {
  const router = Router();

  router.post("/", async (req, res) => {
    const { id: userId, deviceId } = req.user!;
    if (deviceId === undefined) {
      throw new HttpError(403, "Only the mobile app can sync");
    }
    const { since, ops } = readRequest(req.body);
    const results = await oneAtATime(deviceId, () =>
      runOps(userId, deviceId, ops),
    );
    // Taken after the operations and before the reads, so the answer holds
    // what they changed, and a write that lands during the reads comes again
    // in the next sync.
    const serverNow = new Date();
    const [applications, ids] = await Promise.all([
      repo.changedSince(
        userId,
        since === null ? null : new Date(since.getTime() - OVERLAP_MS),
      ),
      repo.allIds(userId),
    ]);
    res.json({
      serverNow: serverNow.toISOString(),
      results,
      applications,
      ids,
    });
  });

  return router;
}
