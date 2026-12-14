import { Router } from "express";
import * as repo from "../applications/repo.js";
import { HttpError } from "../http/errors.js";

// A write that started before one sync and finished after it is caught by
// the next one. Getting a document twice is harmless.
const OVERLAP_MS = 2 * 60 * 1000;

function invalid(): HttpError {
  return new HttpError(400, "Invalid sync request");
}

// A SyncRequest: since is null or a time Date can read, and ops is an empty
// array until Stage M3 brings operations.
function readSince(body: unknown): Date | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw invalid();
  }
  const { since, ops } = body as Record<string, unknown>;
  if (!Array.isArray(ops) || ops.length > 0) throw invalid();
  if (since === null) return null;
  if (typeof since !== "string") throw invalid();
  const time = new Date(since);
  if (Number.isNaN(time.getTime())) throw invalid();
  return time;
}

// Mounted on /api/sync after requireAuth, so req.user is always set. Only a
// phone's bearer token sets deviceId: the web app never syncs.
export function syncRouter(): Router {
  const router = Router();

  router.post("/", async (req, res) => {
    const user = req.user!;
    if (user.deviceId === undefined) {
      throw new HttpError(403, "Only the mobile app can sync");
    }
    const since = readSince(req.body);
    // Taken before the reads, so a write that lands during them comes again
    // in the next sync.
    const serverNow = new Date();
    const [applications, ids] = await Promise.all([
      repo.changedSince(
        user.id,
        since === null ? null : new Date(since.getTime() - OVERLAP_MS),
      ),
      repo.allIds(user.id),
    ]);
    res.json({
      serverNow: serverNow.toISOString(),
      results: [],
      applications,
      ids,
    });
  });

  return router;
}
