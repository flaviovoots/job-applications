import { describe, expect, it } from "vitest";
import type { Status } from "./fields.js";
import { applyOp, type Op } from "./sync.js";
import { buildApplication } from "./testData.js";

const AT = "2026-12-01T09:00:00.000Z";
const base = { v: 1, seq: 1, appId: "app-1", occurredAt: AT } as const;

const fields = {
  company: "Globex",
  role: "Analyst",
  status: "applied",
  appliedDate: "2026-11-30",
  jobUrl: "https://globex.example/jobs/1",
  location: "Porto",
  salaryRange: null,
  workMode: "hybrid",
  nextStep: null,
  jobDescription: null,
  coverLetter: null,
} as const;

const create = { ...base, type: "create", fields } satisfies Op;
const set = {
  ...base,
  type: "set",
  field: "location",
  from: null,
  to: "Lisbon",
} satisfies Op;
const status = { ...base, type: "status", to: "applied" } satisfies Op;
const trash = { ...base, type: "trash" } satisfies Op;
const dismiss = {
  ...base,
  type: "dismissConflict",
  conflictId: "c-1",
} satisfies Op;
const noteAdd = {
  ...base,
  type: "noteAdd",
  noteId: "n-9",
  body: "Called",
} satisfies Op;
const noteEdit = {
  ...base,
  type: "noteEdit",
  noteId: "n-1",
  from: "First",
  to: "First, edited",
} satisfies Op;
const noteDelete = { ...base, type: "noteDelete", noteId: "n-1" } satisfies Op;

// History entries at these times, oldest first.
const T1 = "2026-11-01T12:00:00.000Z";
const T2 = "2026-11-10T12:00:00.000Z";
const T3 = "2026-11-20T12:00:00.000Z";

// An application whose history is these entries, oldest first; its status is
// the last one's.
function withHistory(...entries: [Status, string][]) {
  return buildApplication({
    status: entries[entries.length - 1][0],
    statusHistory: entries.map(([s, changedAt]) => ({ status: s, changedAt })),
  });
}

function statusAt(to: Status, occurredAt: string): Op {
  return { ...base, occurredAt, type: "status", to };
}

const conflict = (id: string) => ({
  id,
  field: "location" as const,
  kept: "Lisbon",
  other: "Porto",
  at: T2,
});

const first = { id: "n-1", body: "First", createdAt: T1 };
const second = { id: "n-2", body: "Second", createdAt: T3 };

describe("applyOp", () => {
  it("create on nothing makes the application, at occurredAt", () => {
    expect(applyOp(null, { ...create, appId: "app-9" })).toEqual({
      id: "app-9",
      ...fields,
      statusHistory: [{ status: "applied", changedAt: AT }],
      notes: [],
      conflicts: [],
      deletedAt: null,
      createdAt: AT,
      updatedAt: AT,
    });
  });

  it("create on an existing application changes nothing", () => {
    const app = buildApplication();
    expect(applyOp(app, create)).toEqual(app);
  });

  it("set writes the field", () => {
    const app = buildApplication();
    expect(applyOp(app, set)).toEqual({ ...app, location: "Lisbon" });
  });

  it("set clears a field with null", () => {
    const app = buildApplication({ location: "Lisbon" });
    const clear = { ...set, from: "Lisbon", to: null } satisfies Op;
    expect(applyOp(app, clear)).toEqual({ ...app, location: null });
  });

  // The phone can't see what the server holds, so it writes and leaves the
  // conflict to the server.
  it("set writes even when from isn't the value shown, with no conflict", () => {
    const app = buildApplication({ location: "Porto" });
    expect(applyOp(app, set)).toEqual({ ...app, location: "Lisbon" });
  });

  it("status adds a newer entry, which becomes the status", () => {
    const app = withHistory(["saved", T1]);
    expect(applyOp(app, statusAt("applied", T2))).toEqual(
      withHistory(["saved", T1], ["applied", T2]),
    );
  });

  it("status puts an older entry in time order; the newest stays the status", () => {
    const app = withHistory(["saved", T1], ["interviewing", T3]);
    expect(applyOp(app, statusAt("applied", T2))).toEqual(
      withHistory(["saved", T1], ["applied", T2], ["interviewing", T3]),
    );
  });

  it("status at the same time as an entry goes after it", () => {
    const app = withHistory(["saved", T1], ["applied", T2]);
    expect(applyOp(app, statusAt("interviewing", T2))).toEqual(
      withHistory(["saved", T1], ["applied", T2], ["interviewing", T2]),
    );
  });

  it.each([
    ["the entry before", withHistory(["saved", T1], ["applied", T2]), T3],
    ["the entry after", withHistory(["saved", T1], ["applied", T3]), T2],
  ])(
    "status changes nothing when %s has that status",
    (_name, app, occurredAt) => {
      expect(applyOp(app, statusAt("applied", occurredAt))).toEqual(app);
    },
  );

  it("trash moves the application to Trash at occurredAt", () => {
    const app = buildApplication();
    expect(applyOp(app, trash)).toEqual({ ...app, deletedAt: AT });
  });

  it("trash keeps an earlier deletedAt", () => {
    const app = buildApplication({ deletedAt: T2 });
    expect(applyOp(app, trash)).toEqual(app);
  });

  it("dismissConflict drops that conflict and keeps the others", () => {
    const app = buildApplication({
      conflicts: [conflict("c-1"), conflict("c-2")],
    });
    expect(applyOp(app, dismiss)).toEqual({
      ...app,
      conflicts: [conflict("c-2")],
    });
  });

  it.each([
    ["after the newest, first", AT, ["n-9", "n-2", "n-1"]],
    ["between two, in time order", T2, ["n-2", "n-9", "n-1"]],
    ["at the same time as one, below it", T3, ["n-2", "n-9", "n-1"]],
    [
      "before the oldest, last",
      "2026-10-01T12:00:00.000Z",
      ["n-2", "n-1", "n-9"],
    ],
  ])("noteAdd puts a note made %s", (_name, occurredAt, order) => {
    const app = buildApplication({ notes: [second, first] });
    const notes = applyOp(app, { ...noteAdd, occurredAt })?.notes;
    expect(notes?.map((note) => note.id)).toEqual(order);
    // No editedAt.
    expect(notes?.find((note) => note.id === "n-9")).toStrictEqual({
      id: "n-9",
      body: "Called",
      createdAt: occurredAt,
    });
  });

  it("noteAdd changes nothing when the note is already there", () => {
    const app = buildApplication({ notes: [first] });
    expect(applyOp(app, { ...noteAdd, noteId: "n-1" })).toEqual(app);
  });

  it("noteEdit writes the text and editedAt, and leaves the note in place", () => {
    const app = buildApplication({ notes: [second, first] });
    expect(applyOp(app, noteEdit)).toEqual({
      ...app,
      notes: [second, { ...first, body: "First, edited", editedAt: AT }],
    });
  });

  it("noteEdit writes even when from isn't the text shown, with no conflict", () => {
    const app = buildApplication({ notes: [{ ...first, body: "Other" }] });
    expect(applyOp(app, noteEdit)).toEqual({
      ...app,
      notes: [{ ...first, body: "First, edited", editedAt: AT }],
    });
  });

  it.each([
    ["the text is already there", [{ ...first, body: "First, edited" }]],
    ["there is no such note", [second]],
  ])("noteEdit changes nothing when %s", (_name, notes) => {
    const app = buildApplication({ notes });
    expect(applyOp(app, noteEdit)).toEqual(app);
  });

  it("noteDelete drops that note and keeps the others", () => {
    const app = buildApplication({ notes: [second, first] });
    expect(applyOp(app, noteDelete)).toEqual({ ...app, notes: [second] });
  });

  it.each<Op>([set, status, trash, dismiss, noteAdd, noteEdit, noteDelete])(
    "$type on nothing gives null",
    (op) => {
      expect(applyOp(null, op)).toBeNull();
    },
  );

  const app = buildApplication({
    notes: [second, first],
    conflicts: [conflict("c-1")],
  });

  it.each<Op>([
    create,
    set,
    status,
    trash,
    dismiss,
    noteAdd,
    noteEdit,
    noteDelete,
  ])("$type never changes the application it's given", (op) => {
    const before = structuredClone(app);
    applyOp(app, op);
    expect(app).toEqual(before);
  });

  it.each<[string, typeof app | null, Op]>([
    ["create on nothing", null, create],
    ["create", app, create],
    ["set", app, set],
    ["status", app, status],
    ["trash", app, trash],
    ["dismissConflict", app, dismiss],
    ["noteAdd", app, noteAdd],
    ["noteEdit", app, noteEdit],
    ["noteDelete", app, noteDelete],
  ])("%s applied twice gives the same as once", (_name, start, op) => {
    const once = applyOp(start, op);
    expect(applyOp(once, op)).toEqual(once);
  });
});
