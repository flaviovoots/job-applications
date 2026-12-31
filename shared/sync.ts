// POST /api/sync, the Android app's one request: it pushes the phone's queued
// operations and pulls what changed since its last sync.
import type { ApplicationDetail, ApplicationInput, Note } from "./api.js";
import type { Status, WritableField } from "./fields.js";

// An application as the phone stores it, active or trashed. A trashed one
// keeps its notes, so a restore on the phone shows them.
export type SyncApplication = ApplicationDetail;

interface OpBase {
  // The format. The server keeps accepting 1 after any later change, since an
  // older APK may still send it.
  v: 1;
  // From the phone's outbox; the server skips any at or below the last one it
  // applied for that phone.
  seq: number;
  appId: string;
  // When the user made the change, on the phone's clock; the server clamps it.
  occurredAt: string;
}

// One change made on the phone. set writes one field, with the value the
// phone showed before (from) and the new one (to), a date as YYYY-MM-DD;
// noteEdit does the same for a note's text. noteAdd's noteId is made on the
// phone.
export type Op = OpBase &
  (
    | { type: "create"; fields: ApplicationInput }
    | {
        type: "set";
        field: Exclude<WritableField, "status">;
        from: string | null;
        to: string | null;
      }
    | { type: "status"; to: Status }
    | { type: "trash" }
    | { type: "dismissConflict"; conflictId: string }
    | { type: "noteAdd"; noteId: string; body: string }
    | { type: "noteEdit"; noteId: string; from: string; to: string }
    | { type: "noteDelete"; noteId: string }
  );

export interface SyncRequest {
  // serverNow from the last sync; null asks for every application.
  since: string | null;
  // In seq order.
  ops: Op[];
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

// The application the phone shows after op. It follows the server's rules,
// but can't see the server's copy, so it never records a conflict; with no
// change made elsewhere, the server stores the same (updatedAt aside). app
// isn't changed, and an operation applied twice gives the same as once.
export function applyOp(
  app: SyncApplication | null,
  op: Op,
): SyncApplication | null {
  if (op.type === "create") {
    if (app) return app;
    return {
      id: op.appId,
      ...op.fields,
      statusHistory: [{ status: op.fields.status, changedAt: op.occurredAt }],
      notes: [],
      conflicts: [],
      deletedAt: null,
      createdAt: op.occurredAt,
      updatedAt: op.occurredAt,
    };
  }
  if (!app) return null;
  switch (op.type) {
    case "set":
      // The phone checks the value before queueing it, so it fits the field.
      return { ...app, [op.field]: op.to } as SyncApplication;
    case "status":
      return addStatus(app, op.to, op.occurredAt);
    case "trash":
      return app.deletedAt ? app : { ...app, deletedAt: op.occurredAt };
    case "dismissConflict":
      return {
        ...app,
        conflicts: app.conflicts.filter((c) => c.id !== op.conflictId),
      };
    case "noteAdd":
      return addNote(app, {
        id: op.noteId,
        body: op.body,
        createdAt: op.occurredAt,
      });
    case "noteEdit":
      return {
        ...app,
        notes: app.notes.map((note) =>
          note.id === op.noteId && note.body !== op.to
            ? { ...note, body: op.to, editedAt: op.occurredAt }
            : note,
        ),
      };
    case "noteDelete":
      return {
        ...app,
        notes: app.notes.filter((note) => note.id !== op.noteId),
      };
  }
}

// Where a status entry goes in a history kept oldest first: in time order,
// after any entry at the same time. Null when the entry just before or after
// that place already has the status. The server places its entries with it
// too, so the phone shows the history the server stores.
export function statusSlot(
  history: readonly { status: string; changedAt: string | Date }[],
  to: string,
  changedAt: string | Date,
): number | null {
  const time = new Date(changedAt).getTime();
  let i = history.findIndex(
    (entry) => new Date(entry.changedAt).getTime() > time,
  );
  if (i === -1) i = history.length;
  if (history[i - 1]?.status === to || history[i]?.status === to) return null;
  return i;
}

// The status is the newest entry's, which changes only when the new one goes
// last.
function addStatus(
  app: SyncApplication,
  to: Status,
  changedAt: string,
): SyncApplication {
  const history = app.statusHistory;
  const i = statusSlot(history, to, changedAt);
  if (i === null) return app;
  return {
    ...app,
    status: i === history.length ? to : app.status,
    statusHistory: [
      ...history.slice(0, i),
      { status: to, changedAt },
      ...history.slice(i),
    ],
  };
}

// Newest first, below any note at the same time, as the server lists them.
function addNote(app: SyncApplication, note: Note): SyncApplication {
  const { notes } = app;
  if (notes.some(({ id }) => id === note.id)) return app;
  const time = new Date(note.createdAt).getTime();
  const older = notes.findIndex(
    ({ createdAt }) => new Date(createdAt).getTime() < time,
  );
  const i = older === -1 ? notes.length : older;
  return { ...app, notes: [...notes.slice(0, i), note, ...notes.slice(i)] };
}
