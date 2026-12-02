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
import { Application } from "../src/applications/model.js";
import { createLogger } from "../src/http/logger.js";
import {
  buildInput,
  captureStream,
  connectTestDb,
  DETAIL_KEYS,
  disconnectTestDb,
  makeTestApp,
  signIn,
  SUMMARY_KEYS,
} from "./helpers.js";

const CREATED_AT = "2026-11-14T15:30:00.000Z";
const FIRST_TRASHED = "2026-11-15T09:00:00.000Z";
const SECOND_TRASHED = "2026-11-16T09:00:00.000Z";

const TRASH_SUMMARY_KEYS = [...SUMMARY_KEYS, "deletedAt"].sort();
const TRASHED_DETAIL_KEYS = DETAIL_KEYS.filter((key) => key !== "notes");

const requestId = expect.stringMatching(/^[0-9a-f-]{36}$/);
const notFound = { error: "Not found", requestId };

let alice: request.Agent;

beforeAll(async () => {
  await connectTestDb();
});

afterAll(disconnectTestDb);

// Alice, signed in, at CREATED_AT on a faked clock.
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(CREATED_AT));
  await Application.deleteMany({});
  const { app } = makeTestApp();
  alice = request.agent(app);
  await signIn(alice, "alice@example.com");
});

afterEach(() => {
  vi.useRealTimers();
});

// Alice's new application's id.
async function create(company: string): Promise<string> {
  const res = await alice
    .post("/api/applications")
    .send(buildInput({ company }));
  return res.body.id;
}

// Moves it to Trash with the clock at `at`.
async function trashAt(id: string, at: string) {
  vi.setSystemTime(new Date(at));
  await alice.delete(`/api/applications/${id}`).expect(204);
}

describe("GET /api/trash", () => {
  it("lists only trashed applications, newest deletedAt first, with exactly the TrashSummary keys", async () => {
    const first = await create("First");
    const second = await create("Second");
    await create("Kept");
    await trashAt(first, FIRST_TRASHED);
    await trashAt(second, SECOND_TRASHED);

    const res = await alice.get("/api/trash");

    expect(res.status).toBe(200);
    expect(res.body.map((row: { id: string }) => row.id)).toEqual([
      second,
      first,
    ]);
    for (const row of res.body) {
      expect(Object.keys(row).sort()).toEqual(TRASH_SUMMARY_KEYS);
    }
    expect(res.body[0].deletedAt).toBe(SECOND_TRASHED);
    expect(res.body[1].deletedAt).toBe(FIRST_TRASHED);
  });

  it("gives [] when nothing is in Trash", async () => {
    await create("Kept");

    const res = await alice.get("/api/trash");

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});

describe("GET /api/trash/:id", () => {
  it("gives a trashed application with exactly the TrashedDetail keys, so no notes", async () => {
    const id = await create("Acme");
    await alice
      .post(`/api/applications/${id}/notes`)
      .send({ body: "Called" })
      .expect(201);
    await trashAt(id, FIRST_TRASHED);

    const res = await alice.get(`/api/trash/${id}`);

    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(TRASHED_DETAIL_KEYS);
    expect(res.body).toMatchObject({
      id,
      company: "Acme",
      deletedAt: FIRST_TRASHED,
    });
  });

  it.each([
    ["an active id", () => create("Active")],
    [
      "an id that matches nothing",
      async () => String(new mongoose.Types.ObjectId()),
    ],
    ["a malformed id", async () => "nope"],
  ])("gives 404 for %s", async (_name, makeId) => {
    const id = await makeId();

    const res = await alice.get(`/api/trash/${id}`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual(notFound);
  });
});

describe("POST /api/trash/:id/restore", () => {
  it("brings it back with its notes and history unchanged, and no new history entry", async () => {
    const id = await create("Acme");
    const url = `/api/applications/${id}`;
    await alice.post(`${url}/notes`).send({ body: "Called" }).expect(201);
    await alice.patch(url).send({ status: "interviewing" }).expect(200);
    const before = (await alice.get(url)).body;
    await trashAt(id, FIRST_TRASHED);

    const res = await alice.post(`/api/trash/${id}/restore`).send({});

    expect(res.status).toBe(204);
    const list = await alice.get("/api/applications");
    expect(list.body.map((row: { id: string }) => row.id)).toEqual([id]);
    expect((await alice.get("/api/trash")).body).toEqual([]);
    const after = (await alice.get(url)).body;
    expect(after.deletedAt).toBeNull();
    expect(after.notes).toEqual(before.notes);
    expect(after.statusHistory).toEqual(before.statusHistory);
    expect(after.statusHistory).toHaveLength(2);
  });

  it.each([
    [
      "an id restored already",
      async () => {
        const id = await create("Back");
        await trashAt(id, FIRST_TRASHED);
        await alice.post(`/api/trash/${id}/restore`).send({}).expect(204);
        return id;
      },
    ],
    ["an active id", () => create("Active")],
    [
      "an id that matches nothing",
      async () => String(new mongoose.Types.ObjectId()),
    ],
    ["a malformed id", async () => "nope"],
  ])("gives 404 for %s", async (_name, makeId) => {
    const id = await makeId();

    const res = await alice.post(`/api/trash/${id}/restore`).send({});

    expect(res.status).toBe(404);
    expect(res.body).toEqual(notFound);
  });
});

describe("DELETE /api/trash/:id", () => {
  let lines: string[];

  // The same as the outer beforeEach, on an app whose logs are kept.
  beforeEach(async () => {
    const capture = captureStream();
    lines = capture.lines;
    const { app } = makeTestApp({
      logger: createLogger({ destination: capture.stream }),
    });
    alice = request.agent(app);
    await signIn(alice, "alice@example.com");
  });

  function purgedEntries(): Record<string, unknown>[] {
    return lines
      .map((line) => JSON.parse(line))
      .filter((entry) => entry.msg === "application.purged");
  }

  it("deletes it with its notes, and logs application.purged with the note count", async () => {
    const id = await create("Acme");
    const url = `/api/applications/${id}`;
    await alice.post(`${url}/notes`).send({ body: "Called" }).expect(201);
    const added = await alice.post(`${url}/notes`).send({ body: "Emailed" });
    await alice.delete(`${url}/notes/${added.body.id}`).expect(204);
    await trashAt(id, FIRST_TRASHED);

    const res = await alice.delete(`/api/trash/${id}`);

    expect(res.status).toBe(204);
    expect(await Application.findById(id)).toBeNull();
    expect((await alice.get(`/api/trash/${id}`)).status).toBe(404);
    expect((await alice.get(url)).status).toBe(404);
    expect(purgedEntries()).toEqual([expect.objectContaining({ notes: 2 })]);
    expect(lines.join("")).not.toContain("Acme");
  });

  it("gives 404 for an active id and leaves the document unchanged", async () => {
    const id = await create("Active");
    const before = await Application.findById(id).lean();

    const res = await alice.delete(`/api/trash/${id}`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual(notFound);
    expect(await Application.findById(id).lean()).toEqual(before);
    expect(purgedEntries()).toEqual([]);
  });

  it.each([
    [
      "an id purged already",
      async () => {
        const id = await create("Gone");
        await trashAt(id, FIRST_TRASHED);
        await alice.delete(`/api/trash/${id}`).expect(204);
        return id;
      },
    ],
    [
      "an id that matches nothing",
      async () => String(new mongoose.Types.ObjectId()),
    ],
    ["a malformed id", async () => "nope"],
  ])("gives 404 for %s", async (_name, makeId) => {
    const id = await makeId();

    const res = await alice.delete(`/api/trash/${id}`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual(notFound);
  });
});
