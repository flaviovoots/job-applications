// POST /api/sync, the Android app's one request: it pushes the phone's queued
// operations and pulls what changed since its last sync.
import type { ApplicationDetail } from "./api.js";

// An application as the phone stores it, active or trashed. A trashed one
// keeps its notes, so a restore on the phone shows them.
export type SyncApplication = ApplicationDetail;

export interface SyncRequest {
  // serverNow from the last sync; null asks for every application.
  since: string | null;
  // Empty until Stage M3 brings operations.
  ops: never[];
}

export type OpOutcome =
  "applied" | "duplicate" | "conflict" | "rejected" | "notFound";

// fields holds field messages, as in a 400 from the web routes.
export interface OpResult {
  seq: number;
  outcome: OpOutcome;
  error?: string;
  fields?: Record<string, string>;
}

export interface SyncResponse {
  // Taken before the applications are read; the next request's since.
  serverNow: string;
  // One per operation, in order.
  results: OpResult[];
  // Those updated two minutes before since or later; all of them when since
  // is null.
  applications: SyncApplication[];
  // Every application id of the user, active and trashed. The phone drops
  // any copy whose id is missing.
  ids: string[];
}
