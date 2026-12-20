import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MESSAGES } from "../../shared/fields.js";
import { applyOp, type Op, type SyncApplication } from "../../shared/sync.js";
import { Application } from "../src/applications/model.js";
import { runOp, type RunResult } from "../src/sync/apply.js";
import { buildInput, connectTestDb, disconnectTestDb } from "./helpers.js";

const ALICE = "sub-alice@example.com";
const BOB = "sub-bob@example.com";
const UNSUPPORTED = "Unsupported change";

const AT = "2026-12-01T09:00:00.000Z";
const NOW = new Date("2026-12-02T09:00:00.000Z");
const APP_ID = "6750a1b2c3d4e5f6a7b8c9d0";

beforeAll(async () => {
  await connectTestDb();
});

afterAll(disconnectTestDb);

beforeEach(async () => {
  await Application.deleteMany({});
});

function createOp(overrides: Partial<Op> = {}) {
  return {
    v: 1,
    seq: 1,
    appId: APP_ID,
    occurredAt: AT,
    type: "create",
    fields: buildInput(),
    ...overrides,
  } as Op;
}

// The stored application as the API sends it.
async function stored(id = APP_ID) {
  const doc = await Application.findById(id);
  return doc === null ? null : doc.toJSON();
}

describe("runOp create", () => {
  it("stores the application under appId, at the operation's time", async () => {
    expect(await runOp(ALICE, createOp(), NOW)).toEqual({
      outcome: "applied",
    });

    const doc = await Application.findById(APP_ID);
    expect(doc?.userId).toBe(ALICE);
    expect(doc?.toJSON()).toMatchObject({
      id: APP_ID,
      ...buildInput(),
      statusHistory: [{ status: "applied", changedAt: new Date(AT) }],
      notes: [],
      conflicts: [],
      deletedAt: null,
      createdAt: new Date(AT),
    });
  });

  it("uses now when the phone's time is later", async () => {
    const later = "2026-12-05T09:00:00.000Z";
    await runOp(ALICE, createOp({ occurredAt: later }), NOW);

    expect(await stored()).toMatchObject({
      statusHistory: [{ status: "applied", changedAt: NOW }],
      createdAt: NOW,
    });
  });

  it.each([
    ["normalizeInput's", { company: " " }, { company: MESSAGES.required }],
    [
      "the schema's",
      { role: "r".repeat(151) },
      { role: MESSAGES.tooLong(150) },
    ],
  ])(
    "refuses a bad field with %s message, as a 400 does",
    async (_name, overrides, fields) => {
      const op = createOp({ fields: { ...buildInput(), ...overrides } });

      expect(await runOp(ALICE, op, NOW)).toEqual({
        outcome: "rejected",
        error: MESSAGES.checkFields,
        fields,
      });
      expect(await stored()).toBeNull();
    },
  );

  it("gives duplicate for an id this user already holds, and keeps it", async () => {
    await runOp(ALICE, createOp(), NOW);
    const before = await stored();

    const again = createOp({ fields: buildInput({ company: "Globex" }) });
    expect(await runOp(ALICE, again, NOW)).toEqual({ outcome: "duplicate" });
    expect(await stored()).toEqual(before);
  });

  it("refuses an id another user holds, and keeps theirs", async () => {
    await runOp(BOB, createOp(), NOW);
    const before = await stored();

    expect(await runOp(ALICE, createOp(), NOW)).toEqual({
      outcome: "rejected",
      error: UNSUPPORTED,
    });
    expect(await stored()).toEqual(before);
    expect(await Application.countDocuments({ userId: ALICE })).toBe(0);
  });
});

describe("runOp with an operation it can't read", () => {
  const valid = createOp();

  it.each([
    ["not an object", "create"],
    ["an unknown type", { ...valid, type: "rename" }],
    ["another v", { ...valid, v: 2 }],
    ["no v", { ...valid, v: undefined }],
    ["no fields", { ...valid, fields: undefined }],
    ["fields that aren't an object", { ...valid, fields: ["Acme"] }],
    ["no occurredAt", { ...valid, occurredAt: undefined }],
    ["an occurredAt that is no time", { ...valid, occurredAt: "yesterday" }],
    ["no appId", { ...valid, appId: undefined }],
    ["an appId in upper case", { ...valid, appId: APP_ID.toUpperCase() }],
    ["an appId of 23 digits", { ...valid, appId: APP_ID.slice(1) }],
  ])("refuses %s as an unsupported change", async (_name, op) => {
    expect(await runOp(ALICE, op, NOW)).toEqual({
      outcome: "rejected",
      error: UNSUPPORTED,
    });
    expect(await Application.countDocuments()).toBe(0);
  });
});

function setOp(field: string, from: string | null, to: string | null) {
  return {
    v: 1,
    seq: 2,
    appId: APP_ID,
    occurredAt: AT,
    type: "set",
    field,
    from,
    to,
  } as Op;
}

describe("runOp set", () => {
  // Alice's application, with location "Lisbon" and applied 2026-11-10.
  beforeEach(async () => {
    await runOp(ALICE, createOp(), NOW);
  });

  it("stores the value when the stored one is from", async () => {
    expect(
      await runOp(ALICE, setOp("location", "Lisbon", "Porto"), NOW),
    ).toEqual({ outcome: "applied" });
    expect(await stored()).toMatchObject({ location: "Porto", conflicts: [] });
  });

  it("gives duplicate when the stored value is already to, and writes nothing", async () => {
    const before = await stored();

    expect(
      await runOp(ALICE, setOp("location", "Porto", "Lisbon"), NOW),
    ).toEqual({ outcome: "duplicate" });
    expect(await stored()).toEqual(before);
  });

  it("stores to and records the value it replaced when both sides changed it", async () => {
    expect(
      await runOp(ALICE, setOp("location", "Porto", "Berlin"), NOW),
    ).toEqual({ outcome: "conflict" });
    expect(await stored()).toMatchObject({
      location: "Berlin",
      conflicts: [
        {
          id: expect.any(String),
          field: "location",
          kept: "Berlin",
          other: "Lisbon",
          at: NOW,
        },
      ],
    });
  });

  it("compares the applied date as text", async () => {
    const from = setOp("appliedDate", "2026-11-10", "2026-11-12");
    expect(await runOp(ALICE, from, NOW)).toEqual({ outcome: "applied" });
    expect(await stored()).toMatchObject({ appliedDate: "2026-11-12" });

    const same = setOp("appliedDate", "2026-11-01", "2026-11-12");
    expect(await runOp(ALICE, same, NOW)).toEqual({ outcome: "duplicate" });
  });

  it.each([
    [
      "normalizeInput's",
      setOp("company", "Acme", " "),
      { company: MESSAGES.required },
    ],
    [
      "the schema's",
      setOp("jobUrl", null, "ftp://acme.example"),
      { jobUrl: MESSAGES.badUrl },
    ],
  ])(
    "refuses a bad value with %s message, as a PATCH does",
    async (_name, op, fields) => {
      const before = await stored();

      expect(await runOp(ALICE, op, NOW)).toEqual({
        outcome: "rejected",
        error: MESSAGES.checkFields,
        fields,
      });
      expect(await stored()).toEqual(before);
    },
  );

  it("works on an application in Trash", async () => {
    await Application.updateOne({ _id: APP_ID }, { deletedAt: NOW });

    expect(
      await runOp(ALICE, setOp("location", "Lisbon", "Porto"), NOW),
    ).toEqual({ outcome: "applied" });
    expect(await stored()).toMatchObject({ location: "Porto", deletedAt: NOW });
  });

  it.each([
    ["a missing", "6750a1b2c3d4e5f6a7b8c9d1"],
    ["a malformed", "xyz"],
  ])("gives notFound for %s id", async (_name, appId) => {
    const op = { ...setOp("location", "Lisbon", "Porto"), appId };
    expect(await runOp(ALICE, op, NOW)).toEqual({ outcome: "notFound" });
  });

  // Each reads "Lisbon"; the update of the second finds it changed, reads
  // again and records the first one's value as replaced.
  it("ends two phones' changes from the same value with one stored and one in conflicts", async () => {
    const results = await Promise.all([
      runOp(ALICE, setOp("location", "Lisbon", "Porto"), NOW),
      runOp(ALICE, setOp("location", "Lisbon", "Berlin"), NOW),
    ]);

    expect(results.map((r) => r.outcome).sort()).toEqual([
      "applied",
      "conflict",
    ]);
    const doc = (await stored())!;
    const [conflict] = doc.conflicts as { kept: string; other: string }[];
    expect([conflict.kept, conflict.other].sort()).toEqual(["Berlin", "Porto"]);
    expect(doc.location).toBe(conflict.kept);
  });

  it.each([
    ["status", { ...setOp("status", "saved", "applied") }],
    ["a field the phone can't write", { ...setOp("userId", null, "x") }],
    ["no field", { ...setOp("location", "Lisbon", "Porto"), field: undefined }],
    ["no from", { ...setOp("location", "Lisbon", "Porto"), from: undefined }],
    ["no to", { ...setOp("location", "Lisbon", "Porto"), to: undefined }],
    [
      "a to that isn't text",
      { ...setOp("location", "Lisbon", "Porto"), to: 5 },
    ],
  ])("refuses a set of %s as an unsupported change", async (_name, op) => {
    const before = await stored();

    expect(await runOp(ALICE, op, NOW)).toEqual({
      outcome: "rejected",
      error: UNSUPPORTED,
    });
    expect(await stored()).toEqual(before);
  });
});

function statusOp(to: string, occurredAt: string) {
  return {
    v: 1,
    seq: 3,
    appId: APP_ID,
    occurredAt,
    type: "status",
    to,
  } as Op;
}

// Times after the application's createdAt (AT) and before NOW.
const T1 = "2026-12-01T12:00:00.000Z";
const T2 = "2026-12-01T15:00:00.000Z";

async function history() {
  const doc = await Application.findById(APP_ID);
  return {
    status: doc?.status,
    entries: doc?.statusHistory.map((e) => [
      e.status,
      e.changedAt.toISOString(),
    ]),
  };
}

describe("runOp status", () => {
  // Alice's application, Applied at AT.
  beforeEach(async () => {
    await runOp(ALICE, createOp(), NOW);
  });

  // An entry from the web: Interviewing at T2.
  async function interviewingAtT2() {
    await Application.updateOne(
      { _id: APP_ID },
      {
        status: "interviewing",
        $push: { statusHistory: { status: "interviewing", changedAt: T2 } },
      },
    );
  }

  it("adds a newer entry, which becomes the status", async () => {
    expect(await runOp(ALICE, statusOp("interviewing", T1), NOW)).toEqual({
      outcome: "applied",
    });
    expect(await history()).toEqual({
      status: "interviewing",
      entries: [
        ["applied", AT],
        ["interviewing", T1],
      ],
    });
  });

  it("puts an older change in the timeline only", async () => {
    await interviewingAtT2();

    expect(await runOp(ALICE, statusOp("offer", T1), NOW)).toEqual({
      outcome: "applied",
    });
    expect(await history()).toEqual({
      status: "interviewing",
      entries: [
        ["applied", AT],
        ["offer", T1],
        ["interviewing", T2],
      ],
    });
  });

  it("keeps the time between createdAt and now", async () => {
    await interviewingAtT2();

    await runOp(ALICE, statusOp("saved", "2026-11-01T09:00:00.000Z"), NOW);
    await runOp(ALICE, statusOp("offer", "2026-12-09T09:00:00.000Z"), NOW);

    expect(await history()).toEqual({
      status: "offer",
      entries: [
        ["applied", AT],
        ["saved", AT],
        ["interviewing", T2],
        ["offer", NOW.toISOString()],
      ],
    });
  });

  it.each([
    ["before", "applied", T1],
    ["after", "interviewing", T1],
  ])(
    "gives duplicate when the entry just %s has that status, and writes nothing",
    async (_name, to, occurredAt) => {
      await interviewingAtT2();
      const before = await stored();

      expect(await runOp(ALICE, statusOp(to, occurredAt), NOW)).toEqual({
        outcome: "duplicate",
      });
      expect(await stored()).toEqual(before);
    },
  );

  it("refuses an unknown status, as a PATCH does", async () => {
    const before = await stored();

    expect(await runOp(ALICE, statusOp("done", T1), NOW)).toEqual({
      outcome: "rejected",
      error: MESSAGES.checkFields,
      fields: { status: MESSAGES.badOption },
    });
    expect(await stored()).toEqual(before);
  });

  it("works on an application in Trash", async () => {
    await Application.updateOne({ _id: APP_ID }, { deletedAt: NOW });

    expect(await runOp(ALICE, statusOp("offer", T1), NOW)).toEqual({
      outcome: "applied",
    });
    expect((await history()).status).toBe("offer");
  });

  it("gives notFound for a missing id", async () => {
    const op = { ...statusOp("offer", T1), appId: "6750a1b2c3d4e5f6a7b8c9d1" };
    expect(await runOp(ALICE, op, NOW)).toEqual({ outcome: "notFound" });
  });

  // Each reads a one-entry history; the update of the second finds it longer,
  // reads again and puts its entry in its place.
  it("keeps both of two changes made at once, in time order", async () => {
    const results = await Promise.all([
      runOp(ALICE, statusOp("interviewing", T1), NOW),
      runOp(ALICE, statusOp("offer", T2), NOW),
    ]);

    expect(results).toEqual([{ outcome: "applied" }, { outcome: "applied" }]);
    expect(await history()).toEqual({
      status: "offer",
      entries: [
        ["applied", AT],
        ["interviewing", T1],
        ["offer", T2],
      ],
    });
  });

  it.each([
    ["no to", { ...statusOp("offer", T1), to: undefined }],
    ["a to that isn't text", { ...statusOp("offer", T1), to: 5 }],
  ])("refuses a status of %s as an unsupported change", async (_name, op) => {
    expect(await runOp(ALICE, op, NOW)).toEqual({
      outcome: "rejected",
      error: UNSUPPORTED,
    });
  });
});

const MISSING_ID = "6750a1b2c3d4e5f6a7b8c9d1";
const CONFLICT_ID = "6750a1b2c3d4e5f6a7b8c9e1";
const OTHER_CONFLICT_ID = "6750a1b2c3d4e5f6a7b8c9e2";

function trashOp(occurredAt: string) {
  return { v: 1, seq: 4, appId: APP_ID, occurredAt, type: "trash" } as Op;
}

function dismissOp(conflictId: string) {
  return {
    v: 1,
    seq: 5,
    appId: APP_ID,
    occurredAt: AT,
    type: "dismissConflict",
    conflictId,
  } as Op;
}

describe("runOp trash", () => {
  beforeEach(async () => {
    await runOp(ALICE, createOp(), NOW);
  });

  it.each([
    ["at the operation's time", T1, T1],
    ["no earlier than createdAt", "2026-11-01T09:00:00.000Z", AT],
    ["no later than now", "2026-12-09T09:00:00.000Z", NOW.toISOString()],
  ])("moves it to Trash %s", async (_name, occurredAt, deletedAt) => {
    expect(await runOp(ALICE, trashOp(occurredAt), NOW)).toEqual({
      outcome: "applied",
    });
    expect(await stored()).toMatchObject({ deletedAt: new Date(deletedAt) });
  });

  it("gives duplicate when it's in Trash already, and writes nothing", async () => {
    await runOp(ALICE, trashOp(T1), NOW);
    const before = await stored();

    expect(await runOp(ALICE, trashOp(T2), NOW)).toEqual({
      outcome: "duplicate",
    });
    expect(await stored()).toEqual(before);
  });

  it("gives notFound for a missing id", async () => {
    const op = { ...trashOp(T1), appId: MISSING_ID };
    expect(await runOp(ALICE, op, NOW)).toEqual({ outcome: "notFound" });
  });
});

describe("runOp dismissConflict", () => {
  // Alice's application, with two conflicts.
  beforeEach(async () => {
    await runOp(ALICE, createOp(), NOW);
    const conflict = {
      field: "location",
      kept: "Lisbon",
      other: "Porto",
      at: NOW,
    };
    await Application.updateOne(
      { _id: APP_ID },
      {
        $push: {
          conflicts: [
            { _id: CONFLICT_ID, ...conflict },
            { _id: OTHER_CONFLICT_ID, ...conflict },
          ],
        },
      },
    );
  });

  it("drops that conflict and keeps the other", async () => {
    expect(await runOp(ALICE, dismissOp(CONFLICT_ID), NOW)).toEqual({
      outcome: "applied",
    });
    expect((await stored())?.conflicts).toEqual([
      expect.objectContaining({ id: OTHER_CONFLICT_ID }),
    ]);
  });

  it.each([
    ["one dismissed already", CONFLICT_ID, true],
    ["a malformed id", "xyz", false],
  ])("gives duplicate for %s, and writes nothing", async (_name, id, twice) => {
    if (twice) await runOp(ALICE, dismissOp(id), NOW);
    const before = await stored();

    expect(await runOp(ALICE, dismissOp(id), NOW)).toEqual({
      outcome: "duplicate",
    });
    expect(await stored()).toEqual(before);
  });

  it("gives notFound for a missing application", async () => {
    const op = { ...dismissOp(CONFLICT_ID), appId: MISSING_ID };
    expect(await runOp(ALICE, op, NOW)).toEqual({ outcome: "notFound" });
  });

  it("refuses one without a conflictId as an unsupported change", async () => {
    const op = { ...dismissOp(CONFLICT_ID), conflictId: undefined };
    expect(await runOp(ALICE, op, NOW)).toEqual({
      outcome: "rejected",
      error: UNSUPPORTED,
    });
  });
});

describe("every operation type", () => {
  const OTHER_ID = "6750a1b2c3d4e5f6a7b8c9d2";

  // Alice's application, Applied at AT, with one conflict.
  beforeEach(async () => {
    await runOp(ALICE, createOp(), NOW);
    await Application.updateOne(
      { _id: APP_ID },
      {
        $push: {
          conflicts: {
            _id: CONFLICT_ID,
            field: "location",
            kept: "Lisbon",
            other: "Porto",
            at: NOW,
          },
        },
      },
    );
  });

  // The application as POST /api/sync sends it, without updatedAt.
  async function detail(id: string) {
    const doc = await Application.findById(id);
    if (doc === null) return null;
    const { updatedAt: _, ...rest } = JSON.parse(JSON.stringify(doc));
    return rest;
  }

  function withoutUpdatedAt(app: SyncApplication | null) {
    if (app === null) return null;
    const { updatedAt: _, ...rest } = app;
    return rest;
  }

  it.each<[string, Op]>([
    ["create", createOp({ appId: OTHER_ID })],
    ["set", setOp("location", "Lisbon", "Porto")],
    ["status", statusOp("interviewing", T1)],
    ["trash", trashOp(T1)],
    ["dismissConflict", dismissOp(CONFLICT_ID)],
  ])(
    "%s, with no other change, stores what applyOp gives",
    async (_name, op) => {
      const before = await Application.findById(op.appId);
      const shown =
        before === null
          ? null
          : (JSON.parse(JSON.stringify(before)) as SyncApplication);

      await runOp(ALICE, op, NOW);

      expect(await detail(op.appId)).toEqual(
        withoutUpdatedAt(applyOp(shown, op)),
      );
    },
  );

  it.each<[string, Op, RunResult]>([
    ["create", createOp(), { outcome: "rejected", error: UNSUPPORTED }],
    ["set", setOp("location", "Lisbon", "Porto"), { outcome: "notFound" }],
    ["status", statusOp("interviewing", T1), { outcome: "notFound" }],
    ["trash", trashOp(T1), { outcome: "notFound" }],
    ["dismissConflict", dismissOp(CONFLICT_ID), { outcome: "notFound" }],
  ])(
    "%s by Bob on Alice's application gives what a missing id gives",
    async (_name, op, result) => {
      const before = await stored();

      expect(await runOp(BOB, op, NOW)).toEqual(result);
      expect(await stored()).toEqual(before);
    },
  );
});
