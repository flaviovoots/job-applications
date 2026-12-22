import type { ApplicationInput, Conflict } from "../../../shared/api.js";
import {
  type Status,
  WRITABLE_FIELDS,
  type WritableField,
} from "../../../shared/fields.js";
import { checkFields } from "../../../shared/input.js";
import type { SyncApplication } from "../../../shared/sync.js";
import { type NewOp, newId } from "./outbox";

// Turns what a screen holds into the operations to queue, or into the field
// messages of checkFields, the server's own checks, so the server refuses
// nothing the phone lets through.

/** The form's fields as typed, "" when empty. */
export type FormValues = Record<WritableField, string>;

/** The operations to queue, or why none can be. */
export type Edit =
  { ok: true; ops: NewOp[] } | { ok: false; errors: Record<string, string> };

/** A conflict on one of the fields, which "Use <value>" can take. */
export type FieldConflict = Conflict & {
  field: Exclude<Conflict["field"], "note">;
};

/** The application's fields as a form starts with them. */
export function toFormValues(app: SyncApplication): FormValues {
  const values = {} as FormValues;
  for (const field of WRITABLE_FIELDS) values[field] = app[field] ?? "";
  return values;
}

/** One `create`, with a new id, for the New form. */
export function newApplication(values: FormValues, now: Date): Edit {
  const checked = checkFields(values, { partial: false, now });
  if (hasErrors(checked.errors)) return { ok: false, errors: checked.errors };
  // Every field was given and passed, so company, role and status are set.
  const fields = Object.fromEntries(
    WRITABLE_FIELDS.map((field) => [field, checked.values[field] ?? null]),
  ) as unknown as ApplicationInput;
  return {
    ok: true,
    ops: [
      {
        v: 1,
        type: "create",
        appId: newId(),
        occurredAt: now.toISOString(),
        fields,
      },
    ],
  };
}

/**
 * One operation per field whose checked value differs from the one the form
 * opened with, for the Edit form. Each `set` carries that value as `from`:
 * when a sync has changed the field since, the server records a conflict
 * instead of overwriting the change unseen. `opened` is the application as
 * the form opened it.
 */
export function editApplication(
  opened: SyncApplication,
  values: FormValues,
  now: Date,
): Edit {
  const checked = checkFields(values, { partial: true, now });
  if (hasErrors(checked.errors)) return { ok: false, errors: checked.errors };

  const ops: NewOp[] = [];
  for (const field of WRITABLE_FIELDS) {
    const from = opened[field];
    const to = checked.values[field] ?? null;
    if (to === from) continue;
    if (field === "status") {
      ops.push(statusOp(opened, to as Status, now));
    } else {
      ops.push({ ...base(opened.id, now), type: "set", field, from, to });
    }
  }
  return { ok: true, ops };
}

/** "Use <value>": the other value replaces the one shown, and the notice goes. */
export function takeOtherValue(
  app: SyncApplication,
  conflict: FieldConflict,
  now: Date,
): NewOp[] {
  return [
    {
      ...base(app.id, now),
      type: "set",
      field: conflict.field,
      from: app[conflict.field],
      to: conflict.other,
    },
    ...dismissNotice(app, conflict, now),
  ];
}

/** "Dismiss" on a conflict: the value shown stays, and the notice goes. */
export function dismissNotice(
  app: SyncApplication,
  conflict: FieldConflict,
  now: Date,
): NewOp[] {
  return [
    { ...base(app.id, now), type: "dismissConflict", conflictId: conflict.id },
  ];
}

export function moveToTrash(app: SyncApplication, now: Date): NewOp[] {
  return [{ ...base(app.id, now), type: "trash" }];
}

function base(appId: string, now: Date) {
  return { v: 1, appId, occurredAt: now.toISOString() } as const;
}

// At the phone's time, or a millisecond after the newest entry shown when
// the phone's clock is behind it: placed before that entry, the change would
// leave the status shown as it was.
function statusOp(app: SyncApplication, to: Status, now: Date): NewOp {
  const newest = app.statusHistory.at(-1);
  const after = newest ? new Date(newest.changedAt).getTime() + 1 : 0;
  const at = new Date(Math.max(now.getTime(), after));
  return { ...base(app.id, at), type: "status", to };
}

function hasErrors(errors: Record<string, string>): boolean {
  return Object.keys(errors).length > 0;
}
