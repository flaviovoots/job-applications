// The phone's operations on the server, one at a time: the sync route runs a
// request's operations in order and records each one's seq.
import mongoose from "mongoose";
import { formatDay } from "../../../shared/dates.js";
import {
  MESSAGES,
  WRITABLE_FIELDS,
  type WritableField,
} from "../../../shared/fields.js";
import { checkFields } from "../../../shared/input.js";
import { statusSlot, type OpResult } from "../../../shared/sync.js";
import { normalizeInput } from "../applications/input.js";
import * as repo from "../applications/repo.js";
import { HttpError, validationFields } from "../http/errors.js";

export type RunResult = Omit<OpResult, "seq">;

// A format this server doesn't know (an older or newer APK's) or a broken
// operation. Refused rather than a 400, which would block the queue behind it.
const UNSUPPORTED: RunResult = {
  outcome: "rejected",
  error: "Unsupported change",
};

const APPLIED: RunResult = { outcome: "applied" };
const NOT_FOUND: RunResult = { outcome: "notFound" };
const DUPLICATE: RunResult = { outcome: "duplicate" };

// An id made on the phone, as ObjectId's toHexString gives it.
const NEW_ID = /^[0-9a-f]{24}$/;
// Any id a query can take; another one is notFound.
const ID = /^[0-9a-f]{24}$/i;

// status changes only through its own operation.
const SETTABLE: readonly string[] = WRITABLE_FIELDS.filter(
  (field) => field !== "status",
);

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === "string" && ID.test(value);
}

function isText(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

// A field's value as the API sends it: the applied date as YYYY-MM-DD.
function asText(value: string | Date | null | undefined): string | null {
  return value instanceof Date ? formatDay(value) : (value ?? null);
}

// A phone's time, kept between the application's createdAt and now.
function clamp(time: Date, min: Date, max: Date): Date {
  return new Date(
    Math.min(Math.max(time.getTime(), min.getTime()), max.getTime()),
  );
}

function readTime(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const time = new Date(value);
  return Number.isNaN(time.getTime()) ? null : time;
}

// Runs one operation of the user's. now is the request's time; no time from
// the phone is stored later than it.
export async function runOp(
  userId: string,
  op: unknown,
  now: Date,
): Promise<RunResult> {
  if (!isObject(op) || op.v !== 1) return UNSUPPORTED;
  const occurredAt = readTime(op.occurredAt);
  if (occurredAt === null) return UNSUPPORTED;
  switch (op.type) {
    case "create":
      return create(userId, op, occurredAt > now ? now : occurredAt);
    case "set":
      return set(userId, op, now);
    case "status":
      return status(userId, op, occurredAt, now);
    case "trash":
      return trash(userId, op, occurredAt, now);
    case "dismissConflict":
      return dismissConflict(userId, op);
    default:
      return UNSUPPORTED;
  }
}

// Checked as POST /api/applications checks it. Run again after a crash, it
// finds its id taken by the same user: duplicate.
async function create(
  userId: string,
  op: Record<string, unknown>,
  at: Date,
): Promise<RunResult> {
  const { appId, fields } = op;
  if (typeof appId !== "string" || !NEW_ID.test(appId) || !isObject(fields)) {
    return UNSUPPORTED;
  }
  try {
    const input = normalizeInput(fields, { partial: false });
    await repo.create(userId, input, { id: appId, at });
    return APPLIED;
  } catch (err) {
    if (isDuplicateKey(err)) {
      return (await repo.holds(userId, appId)) ? DUPLICATE : UNSUPPORTED;
    }
    return refusedFields(err);
  }
}

// to is checked as a PATCH checks it. The stored value decides: already to,
// duplicate; from, applied; anything else was changed elsewhere too, so to
// wins and the value it replaces goes in conflicts.
async function set(
  userId: string,
  op: Record<string, unknown>,
  now: Date,
): Promise<RunResult> {
  const { appId, field, from, to } = op;
  if (typeof field !== "string" || !SETTABLE.includes(field)) {
    return UNSUPPORTED;
  }
  if (!isText(from) || !isText(to)) return UNSUPPORTED;
  if (!isId(appId)) return NOT_FOUND;
  const key = field as WritableField;
  try {
    const value = normalizeInput({ [key]: to }, { partial: true })[key] ?? null;
    const text = asText(value);
    // Read again whenever the value changes between the read and the update.
    for (;;) {
      const doc = await repo.getHeld(userId, appId);
      if (doc === null) return NOT_FOUND;
      const read = (doc.get(key) as string | Date | null | undefined) ?? null;
      const stored = asText(read);
      if (stored === text) return DUPLICATE;
      const conflict =
        stored === from
          ? undefined
          : { field: key, kept: text, other: stored, at: now };
      if (await repo.setField(userId, appId, key, read, value, conflict)) {
        return { outcome: conflict ? "conflict" : "applied" };
      }
    }
  } catch (err) {
    return refusedFields(err);
  }
}

// to is checked as a PATCH checks it. The time is kept between createdAt and
// now, the entry goes where statusSlot puts it, and the status is the newest
// entry's, so a change older than the last one shows in the history only.
async function status(
  userId: string,
  op: Record<string, unknown>,
  occurredAt: Date,
  now: Date,
): Promise<RunResult> {
  const { appId, to } = op;
  if (typeof to !== "string") return UNSUPPORTED;
  if (!isId(appId)) return NOT_FOUND;
  const { values, errors } = checkFields(
    { status: to },
    { partial: true, now },
  );
  if (values.status == null) {
    return { outcome: "rejected", error: MESSAGES.checkFields, fields: errors };
  }
  const next = values.status;
  // Read again whenever an entry is added between the read and the update.
  for (;;) {
    const doc = await repo.getHeld(userId, appId);
    if (doc === null) return NOT_FOUND;
    const entry = {
      status: next,
      changedAt: clamp(occurredAt, doc.createdAt, now),
    };
    const history = doc.statusHistory;
    const position = statusSlot(history, next, entry.changedAt);
    if (position === null) return DUPLICATE;
    const newest = position === history.length ? next : doc.status;
    const length = history.length;
    if (
      await repo.insertStatus(userId, appId, length, position, entry, newest)
    ) {
      return APPLIED;
    }
  }
}

// deletedAt is the operation's time, kept between createdAt and now.
async function trash(
  userId: string,
  op: Record<string, unknown>,
  occurredAt: Date,
  now: Date,
): Promise<RunResult> {
  const { appId } = op;
  if (!isId(appId)) return NOT_FOUND;
  // Read again if it's moved to Trash between the read and the update.
  for (;;) {
    const doc = await repo.getHeld(userId, appId);
    if (doc === null) return NOT_FOUND;
    if (doc.deletedAt !== null) return DUPLICATE;
    const at = clamp(occurredAt, doc.createdAt, now);
    const result = await repo.trash(userId, appId, at);
    if (result.matchedCount === 1) return APPLIED;
  }
}

// A conflict id no query can take is one the application doesn't hold.
async function dismissConflict(
  userId: string,
  op: Record<string, unknown>,
): Promise<RunResult> {
  const { appId, conflictId } = op;
  if (typeof conflictId !== "string") return UNSUPPORTED;
  if (!isId(appId)) return NOT_FOUND;
  if (ID.test(conflictId)) {
    if (await repo.dismissConflict(userId, appId, conflictId)) return APPLIED;
  }
  return (await repo.holds(userId, appId)) ? DUPLICATE : NOT_FOUND;
}

function isDuplicateKey(err: unknown): boolean {
  return err instanceof mongoose.mongo.MongoServerError && err.code === 11000;
}

// A bad field, with the messages a 400 would carry; any other error goes on
// to the route.
function refusedFields(err: unknown): RunResult {
  if (err instanceof HttpError && err.fields !== undefined) {
    return { outcome: "rejected", error: err.error, fields: err.fields };
  }
  if (err instanceof mongoose.Error.ValidationError) {
    return {
      outcome: "rejected",
      error: MESSAGES.checkFields,
      fields: validationFields(err),
    };
  }
  throw err;
}
