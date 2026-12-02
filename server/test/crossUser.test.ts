// Bob must never reach Alice's data: a case for every data route.
import type { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Application } from "../src/applications/model.js";
import {
  buildInput,
  connectTestDb,
  disconnectTestDb,
  makeTestApp,
  signIn,
} from "./helpers.js";

let app: Express;
let alice: request.Agent;
let bob: request.Agent;

beforeAll(async () => {
  await connectTestDb();
});

afterAll(disconnectTestDb);

beforeEach(async () => {
  await Application.deleteMany({});
  ({ app } = makeTestApp());
  alice = request.agent(app);
  bob = request.agent(app);
  await signIn(alice, "alice@example.com");
  await signIn(bob, "bob@example.com");
});

describe("another account's applications", () => {
  it("leaves Alice's application out of Bob's list", async () => {
    const created = await alice.post("/api/applications").send(buildInput());
    expect(created.status).toBe(201);

    const res = await bob.get("/api/applications");

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it.each([
    ["GET", (url: string) => bob.get(url)],
    [
      "PATCH",
      (url: string) =>
        bob.patch(url).send({ status: "interviewing", location: "Porto" }),
    ],
    ["DELETE", (url: string) => bob.delete(url)],
  ])("gives Bob 404 on %s of Alice's application", async (_method, send) => {
    const created = await alice.post("/api/applications").send(buildInput());
    const url = `/api/applications/${created.body.id}`;

    const res = await send(url);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: "Not found",
      requestId: expect.any(String),
    });
    const after = await alice.get(url);
    expect(after.body).toEqual(created.body);
  });
});

describe("another account's notes", () => {
  type Urls = { appUrl: string; noteUrl: string };

  it.each([
    [
      "POST",
      ({ appUrl }: Urls) => bob.post(`${appUrl}/notes`).send({ body: "Bob's" }),
    ],
    [
      "PATCH",
      ({ noteUrl }: Urls) => bob.patch(noteUrl).send({ body: "Changed" }),
    ],
    ["DELETE", ({ noteUrl }: Urls) => bob.delete(noteUrl)],
  ])("gives Bob 404 on %s of Alice's notes", async (_method, send) => {
    const created = await alice.post("/api/applications").send(buildInput());
    const appUrl = `/api/applications/${created.body.id}`;
    const note = await alice.post(`${appUrl}/notes`).send({ body: "Called" });
    expect(note.status).toBe(201);

    const res = await send({
      appUrl,
      noteUrl: `${appUrl}/notes/${note.body.id}`,
    });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: "Not found",
      requestId: expect.any(String),
    });
    const after = await alice.get(appUrl);
    expect(after.body.notes).toEqual([note.body]);
  });
});

describe("another account's Trash and export", () => {
  // Alice: one active application and one in Trash. Bob: one of his own, in
  // Trash, so his lists aren't empty.
  async function setUp() {
    await alice
      .post("/api/applications")
      .send(buildInput({ company: "Alice Active" }));
    const alices = await alice
      .post("/api/applications")
      .send(buildInput({ company: "Alice Trashed" }));
    await alice.delete(`/api/applications/${alices.body.id}`).expect(204);
    const bobs = await bob
      .post("/api/applications")
      .send(buildInput({ company: "Bob's" }));
    await bob.delete(`/api/applications/${bobs.body.id}`).expect(204);
    return { aliceTrashedId: alices.body.id, bobId: bobs.body.id };
  }

  it("leaves Alice's applications out of Bob's Trash and export", async () => {
    const { bobId } = await setUp();

    const trash = await bob.get("/api/trash");
    const exported = await bob.get("/api/export");

    expect(trash.status).toBe(200);
    expect(trash.body.map((row: { id: string }) => row.id)).toEqual([bobId]);
    expect(exported.status).toBe(200);
    expect(
      exported.body.applications.map((app: { id: string }) => app.id),
    ).toEqual([bobId]);
    expect(trash.text + exported.text).not.toContain("Alice");
  });

  it.each([
    ["GET", (url: string) => bob.get(url)],
    ["POST restore", (url: string) => bob.post(`${url}/restore`).send({})],
    ["DELETE", (url: string) => bob.delete(url)],
  ])(
    "gives Bob 404 on %s of Alice's trashed application",
    async (_method, send) => {
      const { aliceTrashedId } = await setUp();
      const url = `/api/trash/${aliceTrashedId}`;
      const before = await alice.get(url);

      const res = await send(url);

      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        error: "Not found",
        requestId: expect.any(String),
      });
      const after = await alice.get(url);
      expect(after.status).toBe(200);
      expect(after.body).toEqual(before.body);
    },
  );
});
