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
import type { ExportFile } from "../../shared/api.js";
import { Application } from "../src/applications/model.js";
import {
  buildInput,
  connectTestDb,
  DETAIL_KEYS,
  disconnectTestDb,
  makeTestApp,
  signIn,
} from "./helpers.js";

const CREATED_AT = "2026-11-14T15:30:00.000Z";
const LATER = "2026-11-15T09:00:00.000Z";
const TRASHED_AT = "2026-11-16T09:00:00.000Z";
const EXPORTED_AT = "2026-11-17T09:00:00.000Z";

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

describe("GET /api/export", () => {
  it("sends every application, active and trashed, with history and live notes, as an attachment", async () => {
    const older = await create("Older");
    const url = `/api/applications/${older}`;
    await alice.post(`${url}/notes`).send({ body: "Called" }).expect(201);
    const deleted = await alice.post(`${url}/notes`).send({ body: "Gone" });
    await alice.delete(`${url}/notes/${deleted.body.id}`).expect(204);
    vi.setSystemTime(new Date(LATER));
    const newer = await create("Newer");
    vi.setSystemTime(new Date(TRASHED_AT));
    await alice.delete(`/api/applications/${newer}`).expect(204);
    vi.setSystemTime(new Date(EXPORTED_AT));

    const res = await alice.get("/api/export?date=2026-11-14");

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^application\/json/);
    expect(res.headers["content-disposition"]).toBe(
      'attachment; filename="job-applications-2026-11-14.json"',
    );
    const body: ExportFile = res.body;
    expect(Object.keys(body).sort()).toEqual(["applications", "exportedAt"]);
    expect(body.exportedAt).toBe(EXPORTED_AT);
    expect(body.applications.map((app) => app.id)).toEqual([newer, older]);
    for (const app of body.applications) {
      expect(Object.keys(app).sort()).toEqual(DETAIL_KEYS);
      expect(app.statusHistory).toHaveLength(1);
    }
    const [trashed, active] = body.applications;
    expect(trashed.deletedAt).toBe(TRASHED_AT);
    expect(active.deletedAt).toBeNull();
    expect(active.notes.map((note) => note.body)).toEqual(["Called"]);
    expect(res.text).toBe(JSON.stringify(body, null, 2));
  });
});

describe("the export's filename", () => {
  // Still Nov 14 in New York, already Nov 15 in UTC.
  beforeEach(() => {
    vi.setSystemTime(new Date("2026-11-15T03:00:00.000Z"));
  });

  function filename(day: string) {
    return `attachment; filename="job-applications-${day}.json"`;
  }

  it("uses a valid date as given", async () => {
    const res = await alice.get("/api/export?date=2026-11-14");

    expect(res.headers["content-disposition"]).toBe(filename("2026-11-14"));
  });

  it.each([
    ["no date", ""],
    ["an impossible date", "?date=2026-02-30"],
    ["text that isn't a date", "?date=nope"],
    ["a date after tomorrow in UTC", "?date=2026-11-17"],
    ["a date given twice", "?date=2026-11-14&date=2026-11-13"],
  ])("uses the server's UTC date for %s", async (_name, query) => {
    const res = await alice.get(`/api/export${query}`);

    expect(res.status).toBe(200);
    expect(res.headers["content-disposition"]).toBe(filename("2026-11-15"));
  });
});
