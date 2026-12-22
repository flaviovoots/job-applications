import type { ApplicationInput } from "../../../shared/api.js";
import { buildApplication } from "../../../shared/testData.js";
import { openNodeDb } from "../../test/nodeSqlite";
import type { Db } from "../db/adapter";
import { migrate } from "../db/schema";
import { type NewOp, queueOps } from "./outbox";
import { saveCopies } from "./serverCopies";
import { getVisible, listVisible } from "./visible";

const AT = "2026-12-20T09:00:00.000Z";
const NEW_ID = "6b27991000010a0f10abcdff";

const fields: ApplicationInput = {
  company: "Globex",
  role: "Analyst",
  status: "saved",
  appliedDate: null,
  jobUrl: null,
  location: "Porto",
  salaryRange: null,
  workMode: "hybrid",
  nextStep: null,
  jobDescription: null,
  coverLetter: null,
};

function setLocation(appId: string, from: string | null, to: string): NewOp {
  return {
    v: 1,
    type: "set",
    appId,
    occurredAt: AT,
    field: "location",
    from,
    to,
  };
}

let db: Db;

beforeEach(async () => {
  db = openNodeDb();
  await migrate(db);
});

// listVisible promises no order.
async function visibleById() {
  const list = await listVisible(db);
  return Object.fromEntries(list.map((app) => [app.id, app]));
}

describe("listVisible", () => {
  it("gives the copies as they are when nothing is queued", async () => {
    const first = buildApplication({ id: "app-1" });
    const trashed = buildApplication({ id: "app-2", deletedAt: AT });
    await saveCopies(db, [first, trashed]);

    expect(await visibleById()).toEqual({ "app-1": first, "app-2": trashed });
  });

  it("shows a waiting edit to one field over a newer copy of the others", async () => {
    await saveCopies(db, [buildApplication({ id: "app-1", location: null })]);
    await queueOps(db, [
      setLocation("app-1", null, "Porto"),
      setLocation("app-1", "Porto", "Lisbon"),
    ]);
    // A sync brings the web's change to another field.
    const newer = buildApplication({
      id: "app-1",
      role: "Manager",
      location: null,
      updatedAt: AT,
    });
    await saveCopies(db, [newer]);

    expect(await visibleById()).toEqual({
      "app-1": { ...newer, location: "Lisbon" },
    });
  });

  it("gives an application that exists only in the queue", async () => {
    await queueOps(db, [
      { v: 1, type: "create", appId: NEW_ID, occurredAt: AT, fields },
    ]);

    expect(await visibleById()).toEqual({
      [NEW_ID]: {
        id: NEW_ID,
        ...fields,
        statusHistory: [{ status: "saved", changedAt: AT }],
        notes: [],
        conflicts: [],
        deletedAt: null,
        createdAt: AT,
        updatedAt: AT,
      },
    });
  });

  it("gives one waiting for Trash with its time", async () => {
    await saveCopies(db, [buildApplication({ id: "app-1" })]);
    await queueOps(db, [
      { v: 1, type: "trash", appId: "app-1", occurredAt: AT },
    ]);

    expect((await visibleById())["app-1"].deletedAt).toBe(AT);
  });

  // A sync that commits between two reads could show the new copy without
  // the change it carried, or the change twice.
  it("reads the copies and the queue in one statement", async () => {
    await saveCopies(db, [buildApplication({ id: "app-1" })]);
    await queueOps(db, [setLocation("app-1", null, "Lisbon")]);
    const all = jest.spyOn(db, "all");

    await listVisible(db);

    expect(all).toHaveBeenCalledTimes(1);
  });
});

describe("getVisible", () => {
  beforeEach(async () => {
    await saveCopies(db, [
      buildApplication({ id: "app-1", location: null }),
      buildApplication({ id: "app-2", location: null }),
    ]);
  });

  it("replays only that application's operations", async () => {
    await queueOps(db, [
      setLocation("app-1", null, "Lisbon"),
      setLocation("app-2", null, "Porto"),
    ]);

    expect(await getVisible(db, "app-1")).toEqual(
      buildApplication({ id: "app-1", location: "Lisbon" }),
    );
  });

  it("gives an application that exists only in the queue", async () => {
    await queueOps(db, [
      { v: 1, type: "create", appId: NEW_ID, occurredAt: AT, fields },
      setLocation(NEW_ID, "Porto", "Lisbon"),
    ]);

    expect(await getVisible(db, NEW_ID)).toMatchObject({
      id: NEW_ID,
      company: "Globex",
      location: "Lisbon",
    });
  });

  it("gives null for an id the phone doesn't hold", async () => {
    expect(await getVisible(db, "app-9")).toBeNull();
  });

  it("reads the copy and the queue in one statement", async () => {
    await queueOps(db, [setLocation("app-1", null, "Lisbon")]);
    const all = jest.spyOn(db, "all");

    await getVisible(db, "app-1");

    expect(all).toHaveBeenCalledTimes(1);
  });
});
