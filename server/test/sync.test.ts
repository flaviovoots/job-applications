import type { Express } from "express";
import mongoose from "mongoose";
import request from "supertest";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { ApplicationDetail, ApplicationInput } from "../../shared/api.js";
import { MESSAGES } from "../../shared/fields.js";
import type { OpResult } from "../../shared/sync.js";
import { Application } from "../src/applications/model.js";
import { MobileDevice } from "../src/auth/devices.js";
import {
  buildInput,
  connectTestDb,
  DETAIL_KEYS,
  disconnectTestDb,
  makeTestApp,
  signIn,
  testConfig,
} from "./helpers.js";

// The phone's requests go out as it sends them: JSON, with a bearer token, no
// Origin and no cookie. The web's writes go through the cookie routes.

let app: Express;

beforeAll(async () => {
  await connectTestDb();
  await MobileDevice.init();
});

afterAll(disconnectTestDb);

beforeEach(async () => {
  await MobileDevice.deleteMany({});
  await Application.deleteMany({});
  ({ app } = makeTestApp());
});

const requestId = expect.stringMatching(/^[0-9a-f-]{36}$/);

// One device id per user: a device id signed in by another account replaces
// the first one's device document, and its token stops working.
const DEVICE_IDS: Record<string, string> = {
  "alice@example.com": "0b9c3f5e-6a1d-4c2b-9e8f-7a6b5c4d3e2f",
  "bob@example.com": "5d2e8f1a-3b4c-4d6e-8f9a-1b2c3d4e5f6a",
};

async function phoneToken(email: string): Promise<string> {
  const res = await request(app)
    .post("/auth/mobile/google")
    .send({
      idToken: `valid:${email}`,
      deviceId: DEVICE_IDS[email],
      deviceName: "Pixel 9 Pro XL",
    });
  expect(res.status).toBe(200);
  return res.body.token;
}

async function webAgent(email: string) {
  const agent = request.agent(app);
  await signIn(agent, email);
  return agent;
}

function sync(token: string, body: unknown) {
  return request(app)
    .post("/api/sync")
    .set("Authorization", `Bearer ${token}`)
    .send(body as object);
}

type Agent = Awaited<ReturnType<typeof webAgent>>;

async function create(agent: Agent, company: string): Promise<string> {
  const res = await agent
    .post("/api/applications")
    .send(buildInput({ company }));
  expect(res.status).toBe(201);
  return res.body.id;
}

const MINUTE = 60 * 1000;

// Writes updatedAt straight into the collection, so Mongoose's timestamps
// don't replace it.
async function setUpdatedAt(id: string, time: Date): Promise<void> {
  await Application.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(id) },
    { $set: { updatedAt: time } },
  );
}

function companies(res: request.Response): string[] {
  return (res.body.applications as ApplicationDetail[])
    .map((a) => a.company)
    .sort();
}

function byId(list: ApplicationDetail[]): ApplicationDetail[] {
  return [...list].sort((a, b) => a.id.localeCompare(b.id));
}

describe("POST /api/sync, first sync", () => {
  it("gives every application, active and trashed, with live notes and all ids", async () => {
    const alice = await webAgent("alice@example.com");
    const active = await alice
      .post("/api/applications")
      .send(buildInput({ company: "Active" }));
    const activeUrl = `/api/applications/${active.body.id}`;
    await alice.post(`${activeUrl}/notes`).send({ body: "Called" });
    const gone = await alice.post(`${activeUrl}/notes`).send({ body: "Gone" });
    await alice.delete(`${activeUrl}/notes/${gone.body.id}`).expect(204);
    const trashed = await alice
      .post("/api/applications")
      .send(buildInput({ company: "Trashed" }));
    const trashedUrl = `/api/applications/${trashed.body.id}`;
    await alice.post(`${trashedUrl}/notes`).send({ body: "Before Trash" });
    await alice.delete(trashedUrl).expect(204);
    const token = await phoneToken("alice@example.com");

    const before = Date.now();
    const res = await sync(token, { since: null, ops: [] });
    const after = Date.now();

    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual([
      "applications",
      "ids",
      "results",
      "serverNow",
    ]);
    expect(res.body.results).toEqual([]);
    const serverNow = Date.parse(res.body.serverNow);
    expect(serverNow).toBeGreaterThanOrEqual(before);
    expect(serverNow).toBeLessThanOrEqual(after);
    expect(new Date(serverNow).toISOString()).toBe(res.body.serverNow);

    const applications: ApplicationDetail[] = res.body.applications;
    for (const application of applications) {
      expect(Object.keys(application).sort()).toEqual(DETAIL_KEYS);
    }
    // Each as the export gives it, the trashed one with its notes.
    const exported = await alice.get("/api/export");
    expect(byId(applications)).toEqual(byId(exported.body.applications));
    const found = new Map(applications.map((a) => [a.company, a]));
    expect(found.get("Active")!.notes.map((n) => n.body)).toEqual(["Called"]);
    expect(found.get("Trashed")!.notes.map((n) => n.body)).toEqual([
      "Before Trash",
    ]);
    expect(found.get("Trashed")!.deletedAt).not.toBeNull();
    expect([...res.body.ids].sort()).toEqual(
      [active.body.id, trashed.body.id].sort(),
    );
  });

  it("gives empty lists to a user with no applications", async () => {
    const token = await phoneToken("alice@example.com");

    const res = await sync(token, { since: null, ops: [] });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ results: [], applications: [], ids: [] });
  });
});

describe("POST /api/sync, refused", () => {
  it("gives 401 to a wrong token", async () => {
    const res = await sync("jat_wrong", { since: null, ops: [] });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Not signed in", requestId });
  });

  it("gives 401 to a browser request that isn't signed in", async () => {
    const res = await request(app)
      .post("/api/sync")
      .set("Origin", testConfig().appOrigin)
      .send({ since: null, ops: [] });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Not signed in", requestId });
  });

  it("gives 403 to a request signed in by a cookie", async () => {
    const alice = await webAgent("alice@example.com");

    const res = await alice.post("/api/sync").send({ since: null, ops: [] });

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: "Only the mobile app can sync",
      requestId,
    });
  });

  it.each([
    ["no since", { ops: [] }],
    ["no ops", { since: null }],
    ["a since that is a number", { since: 5, ops: [] }],
    ["a since that isn't a date", { since: "yesterday", ops: [] }],
    ["ops that isn't an array", { since: null, ops: {} }],
    ["an operation that isn't an object", { since: null, ops: [5] }],
    ["an operation without seq", { since: null, ops: [{ v: 1 }] }],
    ["a seq that is text", { since: null, ops: [{ seq: "1" }] }],
    ["a seq that isn't whole", { since: null, ops: [{ seq: 1.5 }] }],
    ["a seq of 0", { since: null, ops: [{ seq: 0 }] }],
    [
      "a seq equal to the one before",
      { since: null, ops: [{ seq: 2 }, { seq: 2 }] },
    ],
    [
      "a seq below the one before",
      { since: null, ops: [{ seq: 3 }, { seq: 2 }] },
    ],
    ["a body that is an array", [1]],
  ])("gives 400 to %s", async (_name, body) => {
    const token = await phoneToken("alice@example.com");

    const res = await sync(token, body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Invalid sync request", requestId });
  });

  it("runs none of the operations of a request it refuses", async () => {
    const token = await phoneToken("alice@example.com");

    const res = await sync(token, {
      since: null,
      ops: [createOp(1), { ...createOp(1), appId: MISSING_ID }],
    });

    expect(res.status).toBe(400);
    expect(await Application.countDocuments()).toBe(0);
    expect(await aliceDevice()).toMatchObject({ lastAppliedSeq: 0 });
  });
});

// Operations as the phone queues them, each made a few minutes before the
// request: the application first, then its status, then the rest, so the
// server keeps every time as it is.
const APP_ID = "6750a1b2c3d4e5f6a7b8c9d0";
const MISSING_ID = "6750a1b2c3d4e5f6a7b8c9d1";

function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * MINUTE).toISOString();
}

function op(seq: number, rest: Record<string, unknown>) {
  return { v: 1, seq, appId: APP_ID, occurredAt: minutesAgo(1), ...rest };
}

function createOp(seq: number, input: Partial<ApplicationInput> = {}) {
  return op(seq, {
    type: "create",
    fields: buildInput(input),
    occurredAt: minutesAgo(3),
  });
}

function setOp(
  seq: number,
  field: string,
  from: string | null,
  to: string | null,
) {
  return op(seq, { type: "set", field, from, to });
}

function statusOp(seq: number, to: string) {
  return op(seq, { type: "status", to, occurredAt: minutesAgo(2) });
}

function trashOp(seq: number) {
  return op(seq, { type: "trash" });
}

function dismissOp(seq: number, conflictId: string) {
  return op(seq, { type: "dismissConflict", conflictId });
}

function aliceDevice() {
  return MobileDevice.findById(DEVICE_IDS["alice@example.com"]).lean();
}

// As MongoDB holds it, updatedAt included.
function stored(id = APP_ID) {
  return Application.collection.findOne({
    _id: new mongoose.Types.ObjectId(id),
  });
}

const duplicates = (...seqs: number[]) =>
  seqs.map((seq) => ({ seq, outcome: "duplicate" }));

describe("POST /api/sync with operations", () => {
  let token: string;

  beforeEach(async () => {
    token = await phoneToken("alice@example.com");
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("runs them in order, one result each, and answers with what they changed", async () => {
    const since = new Date().toISOString();

    const res = await sync(token, {
      since,
      ops: [
        createOp(1),
        setOp(2, "location", "Lisbon", "Porto"),
        setOp(3, "role", "Designer", "Lead"),
        statusOp(4, "interviewing"),
        { ...setOp(5, "location", "Porto", "Berlin"), appId: MISSING_ID },
        setOp(6, "company", "Acme", " "),
        op(7, { type: "restore" }),
        trashOp(8),
      ],
    });

    expect(res.status).toBe(200);
    expect(res.body.results).toEqual([
      { seq: 1, outcome: "applied" },
      { seq: 2, outcome: "applied" },
      { seq: 3, outcome: "conflict" },
      { seq: 4, outcome: "applied" },
      { seq: 5, outcome: "notFound" },
      {
        seq: 6,
        outcome: "rejected",
        error: MESSAGES.checkFields,
        fields: { company: MESSAGES.required },
      },
      { seq: 7, outcome: "rejected", error: "Unsupported change" },
      { seq: 8, outcome: "applied" },
    ]);
    expect(res.body.ids).toEqual([APP_ID]);
    expect(res.body.applications).toEqual([
      expect.objectContaining({
        id: APP_ID,
        company: "Acme",
        location: "Porto",
        role: "Lead",
        status: "interviewing",
        conflicts: [
          expect.objectContaining({
            field: "role",
            kept: "Lead",
            other: "Engineer",
          }),
        ],
        deletedAt: expect.any(String),
      }),
    ]);
    // serverNow is taken after the operations ran.
    const [application] = res.body.applications as ApplicationDetail[];
    expect(Date.parse(application.updatedAt)).toBeLessThanOrEqual(
      Date.parse(res.body.serverNow),
    );
    expect(await aliceDevice()).toMatchObject({ lastAppliedSeq: 8 });
  });

  // Sent again, the location's change and its undo would apply again.
  it("gives duplicate for each operation of a request sent again, and changes nothing", async () => {
    const body = {
      since: null,
      ops: [
        createOp(1),
        setOp(2, "location", "Lisbon", "Porto"),
        setOp(3, "location", "Porto", "Lisbon"),
        statusOp(4, "interviewing"),
      ],
    };
    await sync(token, body).expect(200);
    const before = await stored();

    const res = await sync(token, body);

    expect(res.status).toBe(200);
    expect(res.body.results).toEqual(duplicates(1, 2, 3, 4));
    expect(await stored()).toEqual(before);
  });

  // A crash after the operations ran, before lastAppliedSeq was stored.
  it("changes nothing when each type runs again with lastAppliedSeq set back", async () => {
    const first = [createOp(1), setOp(2, "location", "Elsewhere", "Porto")];
    const made = await sync(token, { since: null, ops: first });
    const [conflict] = made.body.applications[0].conflicts;
    const second = [
      statusOp(3, "interviewing"),
      trashOp(4),
      dismissOp(5, conflict.id),
    ];
    const rest = await sync(token, { since: null, ops: second });
    expect(rest.body.results.map((r: OpResult) => r.outcome)).toEqual([
      "applied",
      "applied",
      "applied",
    ]);
    const before = await stored();
    await MobileDevice.updateOne(
      { _id: DEVICE_IDS["alice@example.com"] },
      { lastAppliedSeq: 0 },
    );

    const res = await sync(token, { since: null, ops: [...first, ...second] });

    expect(res.body.results).toEqual(duplicates(1, 2, 3, 4, 5));
    expect(await stored()).toEqual(before);
    expect(await aliceDevice()).toMatchObject({ lastAppliedSeq: 5 });
  });

  it("moves lastAppliedSeq past a refused operation, which sent again gets its first result", async () => {
    const ops = [
      createOp(1, { company: " " }),
      { ...trashOp(2), appId: MISSING_ID },
    ];
    const refused = [
      {
        seq: 1,
        outcome: "rejected",
        error: MESSAGES.checkFields,
        fields: { company: MESSAGES.required },
      },
      { seq: 2, outcome: "notFound" },
    ];

    const first = await sync(token, { since: null, ops });
    const again = await sync(token, { since: null, ops });

    expect(first.body.results).toEqual(refused);
    expect(again.body.results).toEqual(refused);
    expect(await aliceDevice()).toMatchObject({ lastAppliedSeq: 2, refused });
    expect(await Application.countDocuments()).toBe(0);
  });

  it("drops the refused results below a request's first seq, and all of them with no operations", async () => {
    const ops = [1, 2].map((seq) => ({ ...trashOp(seq), appId: MISSING_ID }));
    await sync(token, { since: null, ops }).expect(200);

    const later = await sync(token, { since: null, ops: ops.slice(1) });

    expect(later.body.results).toEqual([{ seq: 2, outcome: "notFound" }]);
    expect((await aliceDevice())!.refused).toEqual([
      { seq: 2, outcome: "notFound" },
    ]);

    await sync(token, { since: null, ops: [] }).expect(200);

    expect((await aliceDevice())!.refused).toEqual([]);
  });

  // The first request's update waits. If both ran at once, the other would
  // set Porto, then Berlin, and the first would then find Berlin where it
  // read Lisbon and record a conflict.
  it("ends two requests at once with the same changes (A to B, B to C) at C, with no conflict", async () => {
    await sync(token, { since: null, ops: [createOp(1)] }).expect(200);
    const updateOne = Application.updateOne.bind(Application);
    vi.spyOn(Application, "updateOne").mockImplementationOnce(((
      ...args: Parameters<typeof updateOne>
    ) =>
      new Promise((resolve) => setTimeout(resolve, 200)).then(() =>
        updateOne(...args),
      )) as never);
    const body = {
      since: null,
      ops: [
        setOp(2, "location", "Lisbon", "Porto"),
        setOp(3, "location", "Porto", "Berlin"),
      ],
    };

    const responses = await Promise.all([sync(token, body), sync(token, body)]);

    expect(responses.map((r) => r.status)).toEqual([200, 200]);
    const doc = await Application.findById(APP_ID);
    expect(doc?.location).toBe("Berlin");
    expect(doc?.conflicts).toHaveLength(0);
  });

  it("gives 500 for an unexpected error on the second operation, and the retry skips the first", async () => {
    vi.spyOn(Application, "updateOne").mockRejectedValueOnce(
      new Error("Connection lost"),
    );
    const body = {
      since: null,
      ops: [createOp(1), setOp(2, "location", "Lisbon", "Porto")],
    };

    const failed = await sync(token, body);

    expect(failed.status).toBe(500);
    expect(failed.body).toEqual({ error: "Something went wrong", requestId });
    expect(await aliceDevice()).toMatchObject({ lastAppliedSeq: 1 });

    const retry = await sync(token, body);

    expect(retry.body.results).toEqual([
      { seq: 1, outcome: "duplicate" },
      { seq: 2, outcome: "applied" },
    ]);
    expect((await Application.findById(APP_ID))?.location).toBe("Porto");
  });
});

describe("POST /api/sync with since", () => {
  it("gives those updated two minutes before since or later, and every id", async () => {
    const alice = await webAgent("alice@example.com");
    const since = new Date();
    const ids: string[] = [];
    for (const [company, minutesBefore] of [
      ["One minute", 1],
      ["Two minutes", 2],
      ["Three minutes", 3],
    ] as const) {
      const id = await create(alice, company);
      await setUpdatedAt(
        id,
        new Date(since.getTime() - minutesBefore * MINUTE),
      );
      ids.push(id);
    }
    const token = await phoneToken("alice@example.com");

    const res = await sync(token, { since: since.toISOString(), ops: [] });

    expect(res.status).toBe(200);
    expect(companies(res)).toEqual(["One minute", "Two minutes"]);
    expect([...res.body.ids].sort()).toEqual([...ids].sort());
  });

  // Each web write brings its application back: Mongoose's timestamps move
  // updatedAt on every update the routes make.
  it.each<[string, (agent: Agent, id: string) => Promise<request.Response>]>([
    [
      "an edit",
      (agent, id) =>
        agent.patch(`/api/applications/${id}`).send({ location: "Porto" }),
    ],
    [
      "a status change",
      (agent, id) =>
        agent.patch(`/api/applications/${id}`).send({ status: "interviewing" }),
    ],
    [
      "a note added",
      (agent, id) =>
        agent.post(`/api/applications/${id}/notes`).send({ body: "Called" }),
    ],
    [
      "a note edited",
      async (agent, id) => {
        const [note] = (await agent.get(`/api/applications/${id}`)).body.notes;
        return agent
          .patch(`/api/applications/${id}/notes/${note.id}`)
          .send({ body: "Called back" });
      },
    ],
    [
      "a note deleted",
      async (agent, id) => {
        const [note] = (await agent.get(`/api/applications/${id}`)).body.notes;
        return agent.delete(`/api/applications/${id}/notes/${note.id}`);
      },
    ],
    ["Move to Trash", (agent, id) => agent.delete(`/api/applications/${id}`)],
    ["Restore", (agent, id) => agent.post(`/api/trash/${id}/restore`).send({})],
  ])("brings an application back after %s on the web", async (name, write) => {
    const alice = await webAgent("alice@example.com");
    const id = await create(alice, "Acme");
    const url = `/api/applications/${id}`;
    await alice.post(`${url}/notes`).send({ body: "First" }).expect(201);
    // Restore needs it in Trash first, before updatedAt is set back.
    if (name === "Restore") await alice.delete(url).expect(204);
    await setUpdatedAt(id, new Date(Date.now() - 10 * MINUTE));
    const token = await phoneToken("alice@example.com");
    const since = new Date().toISOString();

    const before = await sync(token, { since, ops: [] });
    expect((await write(alice, id)).status).toBeLessThan(300);
    const after = await sync(token, { since, ops: [] });

    expect(before.body.applications).toEqual([]);
    expect(after.body.applications.map((a: ApplicationDetail) => a.id)).toEqual(
      [id],
    );
  });

  it("drops the id of an application deleted forever", async () => {
    const alice = await webAgent("alice@example.com");
    const kept = await create(alice, "Kept");
    const purged = await create(alice, "Purged");
    await alice.delete(`/api/applications/${purged}`).expect(204);
    await alice.delete(`/api/trash/${purged}`).expect(204);
    const token = await phoneToken("alice@example.com");

    const res = await sync(token, { since: null, ops: [] });

    expect(res.body.ids).toEqual([kept]);
    expect(companies(res)).toEqual(["Kept"]);
  });
});

describe("POST /api/sync across users", () => {
  it("never gives another user's applications or ids", async () => {
    const alice = await webAgent("alice@example.com");
    const bob = await webAgent("bob@example.com");
    const alices = await create(alice, "Alice's");
    const bobs = await create(bob, "Bob's");
    const bobsTrashed = await create(bob, "Bob's trashed");
    await bob.delete(`/api/applications/${bobsTrashed}`).expect(204);
    const aliceToken = await phoneToken("alice@example.com");
    const bobToken = await phoneToken("bob@example.com");
    const since = new Date(Date.now() - MINUTE).toISOString();

    for (const body of [
      { since: null, ops: [] },
      { since, ops: [] },
    ]) {
      const forAlice = await sync(aliceToken, body);
      const forBob = await sync(bobToken, body);

      expect(companies(forAlice)).toEqual(["Alice's"]);
      expect(forAlice.body.ids).toEqual([alices]);
      expect(companies(forBob)).toEqual(["Bob's", "Bob's trashed"]);
      expect([...forBob.body.ids].sort()).toEqual([bobs, bobsTrashed].sort());
    }
  });
});
