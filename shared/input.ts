// The checks of the application fields and of a note's text, shared by the
// server's routes and the Android app, which checks each before queueing it.
import { cleanBullets } from "./bullets.js";
import { parseDay } from "./dates.js";
import {
  LIMITS,
  MESSAGES,
  STATUSES,
  WORK_MODES,
  WRITABLE_FIELDS,
  type WritableField,
} from "./fields.js";

// The fields as trimmed text, null when emptied; appliedDate is YYYY-MM-DD.
export type FieldValues = Partial<Record<WritableField, string | null>>;

// errors holds field messages, as in a 400 from the web routes. A field with
// a message is left out of values.
export interface CheckedFields {
  values: FieldValues;
  errors: Record<string, string>;
}

interface CheckOptions {
  // An update checks only the fields given; a create also requires company
  // and role.
  partial: boolean;
  // The applied date's cut-off is tomorrow in UTC from now.
  now: Date;
}

// company, role and status can't be emptied; the rest become null.
const NOT_EMPTY: ReadonlySet<WritableField> = new Set([
  "company",
  "role",
  "status",
]);
const REQUIRED_ON_CREATE = ["company", "role"] as const;

function isWritable(key: string): key is WritableField {
  return (WRITABLE_FIELDS as readonly string[]).includes(key);
}

// The web routes' checks: writable fields only, text or null, required ones
// not empty, and a real applied date. Lengths, the URL and the options are
// the schema's checks.
export function normalizeFields(
  values: object,
  { partial, now }: CheckOptions,
): CheckedFields {
  const errors: Record<string, string> = {};
  const normalized: FieldValues = {};

  for (const [key, raw] of Object.entries(values)) {
    if (!isWritable(key)) {
      errors[key] = MESSAGES.notAllowed;
      continue;
    }
    if (raw !== null && typeof raw !== "string") {
      errors[key] = MESSAGES.notText;
      continue;
    }
    const value =
      raw === null
        ? ""
        : key === "jobDescription"
          ? cleanBullets(raw).trim()
          : raw.trim();
    if (value === "") {
      if (NOT_EMPTY.has(key)) errors[key] = MESSAGES.required;
      else normalized[key] = null;
      continue;
    }
    if (key === "appliedDate") {
      const day = parseDay(value, now);
      if (typeof day === "string") errors[key] = day;
      else normalized[key] = value;
      continue;
    }
    normalized[key] = value;
  }

  if (!partial) {
    for (const key of REQUIRED_ON_CREATE) {
      if (!Object.hasOwn(values, key)) errors[key] = MESSAGES.required;
    }
  }

  return { values: normalized, errors };
}

// normalizeFields, plus the schema's checks: each text's length, the URL's
// start, and the status and work mode options. The Android app runs it before
// queueing a field, so the server refuses nothing it lets through.
export function checkFields(
  values: object,
  options: CheckOptions,
): CheckedFields {
  const checked = normalizeFields(values, options);
  for (const [field, value] of Object.entries(checked.values)) {
    const error = value === null ? undefined : schemaError(field, value);
    if (error) {
      checked.errors[field] = error;
      delete checked.values[field as WritableField];
    }
  }
  return checked;
}

function schemaError(field: string, value: string): string | undefined {
  const limit = (LIMITS as Record<string, number | undefined>)[field];
  if (limit !== undefined && value.length > limit) {
    return MESSAGES.tooLong(limit);
  }
  if (field === "jobUrl" && !/^https?:\/\//i.test(value)) {
    return MESSAGES.badUrl;
  }
  const options =
    field === "status" ? STATUSES : field === "workMode" ? WORK_MODES : null;
  if (options && !(options as readonly string[]).includes(value)) {
    return MESSAGES.badOption;
  }
  return undefined;
}

export type CheckedNote =
  { ok: true; text: string } | { ok: false; error: string };

// A note's trimmed text, or the message that refuses it; the limit counts the
// trimmed text.
export function checkNote(raw: unknown): CheckedNote {
  if (raw !== undefined && raw !== null && typeof raw !== "string") {
    return { ok: false, error: MESSAGES.notText };
  }
  const text = raw?.trim() ?? "";
  if (text === "") return { ok: false, error: MESSAGES.required };
  if (text.length > LIMITS.note) {
    return { ok: false, error: MESSAGES.tooLong(LIMITS.note) };
  }
  return { ok: true, text };
}
