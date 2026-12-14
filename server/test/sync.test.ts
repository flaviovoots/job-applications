import type { Express } from "express";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ApplicationDetail } from "../../shared/api.js";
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
    ["an operation, before Stage M3", { since: null, ops: [{ seq: 1 }] }],
    ["a body that is an array", [1]],
  ])("gives 400 to %s", async (_name, body) => {
    const token = await phoneToken("alice@example.com");

    const res = await sync(token, body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Invalid sync request", requestId });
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
