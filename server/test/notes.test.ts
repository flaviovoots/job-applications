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
import {
  buildInput,
  connectTestDb,
  disconnectTestDb,
  makeTestApp,
  signIn,
} from "./helpers.js";

const CREATED_AT = "2026-11-14T15:30:00.000Z";
const LATER = "2026-11-15T09:00:00.000Z";

const requestId = expect.stringMatching(/^[0-9a-f-]{36}$/);
const objectId = expect.stringMatching(/^[0-9a-f]{24}$/);

let alice: request.Agent;
let appId: string;
let appUrl: string;

beforeAll(async () => {
  await connectTestDb();
});

afterAll(disconnectTestDb);

// Alice, signed in, with one application, at CREATED_AT on a faked clock.
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(CREATED_AT));
  await Application.deleteMany({});
  const { app } = makeTestApp();
  alice = request.agent(app);
  await signIn(alice, "alice@example.com");
  const created = await alice.post("/api/applications").send(buildInput());
  appId = created.body.id;
  appUrl = `/api/applications/${appId}`;
});

afterEach(() => {
  vi.useRealTimers();
});

// One note added at CREATED_AT; the clock then moves on to LATER.
async function addOne() {
  const added = await alice.post(`${appUrl}/notes`).send({ body: "Called" });
  vi.setSystemTime(new Date(LATER));
  return { note: added.body, url: `${appUrl}/notes/${added.body.id}` };
}

describe("POST /api/applications/:id/notes", () => {
  it("adds a trimmed note with exactly the Note keys", async () => {
    const res = await alice
      .post(`${appUrl}/notes`)
      .send({ body: "  Called  " });

    expect(res.status).toBe(201);
    expect(Object.keys(res.body).sort()).toEqual(["body", "createdAt", "id"]);
    expect(res.body).toEqual({
      id: objectId,
      body: "Called",
      createdAt: CREATED_AT,
    });
  });

  it("lists notes newest first in the detail", async () => {
    const first = await alice.post(`${appUrl}/notes`).send({ body: "First" });
    vi.setSystemTime(new Date(LATER));
    const second = await alice.post(`${appUrl}/notes`).send({ body: "Second" });

    const res = await alice.get(appUrl);

    expect(res.body.notes).toEqual([second.body, first.body]);
    expect(second.body.createdAt).toBe(LATER);
  });

  it.each([
    ["an id that matches nothing", String(new mongoose.Types.ObjectId())],
    ["a malformed id", "nope"],
  ])("gives 404 for %s", async (_name, id) => {
    const res = await alice
      .post(`/api/applications/${id}/notes`)
      .send({ body: "Called" });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found", requestId });
  });
});

describe("the note body", () => {
  it.each([
    [
      "2,001 characters",
      { body: "x".repeat(2001) },
      { body: "At most 2,000 characters" },
    ],
    ["a number", { body: 5 }, { body: "Must be text" }],
    ["only spaces", { body: "   " }, { body: "Required" }],
    ["no body", {}, { body: "Required" }],
    ["another key", { body: "x", extra: "y" }, { extra: "Not allowed" }],
  ])("refuses %s and adds no note", async (_name, sent, fields) => {
    const res = await alice.post(`${appUrl}/notes`).send(sent);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: "Check the fields",
      fields,
      requestId,
    });
    expect((await alice.get(appUrl)).body.notes).toEqual([]);
  });

  it("refuses a JSON array", async () => {
    const res = await alice.post(`${appUrl}/notes`).send(["Called"]);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Invalid request body", requestId });
  });

  it("counts 2,000 characters after trimming", async () => {
    const text = "x".repeat(2000);

    const res = await alice.post(`${appUrl}/notes`).send({ body: ` ${text} ` });

    expect(res.status).toBe(201);
    expect(res.body.body).toBe(text);
  });
});

describe("PATCH /api/applications/:id/notes/:noteId", () => {
  it("changes the body and sets editedAt", async () => {
    const { note, url } = await addOne();

    const res = await alice.patch(url).send({ body: "  Called again  " });

    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual([
      "body",
      "createdAt",
      "editedAt",
      "id",
    ]);
    expect(res.body).toEqual({
      ...note,
      body: "Called again",
      editedAt: LATER,
    });
    expect((await alice.get(appUrl)).body.notes).toEqual([res.body]);
  });

  it("refuses a bad body and keeps the note", async () => {
    const { note, url } = await addOne();

    const res = await alice.patch(url).send({ body: "   " });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: "Check the fields",
      fields: { body: "Required" },
      requestId,
    });
    expect((await alice.get(appUrl)).body.notes).toEqual([note]);
  });

  it("accepts an upper-case note id", async () => {
    const { note } = await addOne();

    const res = await alice
      .patch(`${appUrl}/notes/${note.id.toUpperCase()}`)
      .send({ body: "Changed" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...note, body: "Changed", editedAt: LATER });
  });

  it.each([
    ["a note id that matches nothing", String(new mongoose.Types.ObjectId())],
    ["a malformed note id", "nope"],
  ])("gives 404 for %s", async (_name, noteId) => {
    const { note } = await addOne();

    const res = await alice
      .patch(`${appUrl}/notes/${noteId}`)
      .send({ body: "Changed" });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found", requestId });
    expect((await alice.get(appUrl)).body.notes).toEqual([note]);
  });

  it("gives 404 for a note on another of Alice's applications", async () => {
    const other = await alice.post("/api/applications").send(buildInput());
    const otherUrl = `/api/applications/${other.body.id}`;
    const note = await alice.post(`${otherUrl}/notes`).send({ body: "Called" });

    const res = await alice
      .patch(`${appUrl}/notes/${note.body.id}`)
      .send({ body: "Changed" });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found", requestId });
    expect((await alice.get(otherUrl)).body.notes).toEqual([note.body]);
  });
});

describe("DELETE /api/applications/:id/notes/:noteId", () => {
  it("hides the note and keeps it in the database with deletedAt", async () => {
    const { url } = await addOne();

    const res = await alice.delete(url);

    expect(res.status).toBe(204);
    expect(res.text).toBe("");
    expect((await alice.get(appUrl)).body.notes).toEqual([]);
    const stored = await Application.findById(appId).lean();
    expect(stored?.notes).toEqual([
      expect.objectContaining({ body: "Called", deletedAt: new Date(LATER) }),
    ]);
  });

  it("gives 404 for a note already deleted", async () => {
    const { url } = await addOne();
    await alice.delete(url);

    const res = await alice.delete(url);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found", requestId });
  });

  it("gives 404 for a PATCH of a deleted note and keeps its body", async () => {
    const { url } = await addOne();
    await alice.delete(url);

    const res = await alice.patch(url).send({ body: "Changed" });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found", requestId });
    const stored = await Application.findById(appId).lean();
    expect(stored?.notes[0]).toMatchObject({ body: "Called" });
    expect(stored?.notes[0]).not.toHaveProperty("editedAt");
  });

  it("gives 404 for a malformed note id", async () => {
    await addOne();

    const res = await alice.delete(`${appUrl}/notes/nope`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found", requestId });
  });
});

describe("the notes of an application in Trash", () => {
  it.each([
    ["POST", () => alice.post(`${appUrl}/notes`).send({ body: "New" })],
    ["PATCH", (url: string) => alice.patch(url).send({ body: "Changed" })],
    ["DELETE", (url: string) => alice.delete(url)],
  ])("give 404 on %s and stay as they were", async (_method, send) => {
    const { note, url } = await addOne();
    await alice.delete(appUrl);

    const res = await send(url);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found", requestId });
    await Application.updateOne({ _id: appId }, { deletedAt: null });
    expect((await alice.get(appUrl)).body.notes).toEqual([note]);
  });
});
