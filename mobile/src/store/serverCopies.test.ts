import { buildApplication } from "../../../shared/testData.js";
import { openNodeDb } from "../../test/nodeSqlite";
import type { Db } from "../db/adapter";
import { migrate } from "../db/schema";
import { queueOps } from "./outbox";
import { dropMissing, getCopy, listCopies, saveCopies } from "./serverCopies";

const AT = "2026-12-20T09:00:00.000Z";

let db: Db;

beforeEach(async () => {
  db = openNodeDb();
  await migrate(db);
});

// listCopies promises no order.
async function copyIds(): Promise<string[]> {
  return (await listCopies(db)).map((copy) => copy.id).sort();
}

describe("saveCopies", () => {
  it("stores each application whole, active or trashed", async () => {
    const active = buildApplication({
      id: "app-1",
      company: `O'Neil & "Sons" São Paulo 🚀`,
      jobDescription: "First line\nSecond line",
      notes: [
        {
          id: "note-1",
          body: "Called the recruiter",
          createdAt: "2026-11-02T12:00:00.000Z",
        },
      ],
      conflicts: [
        {
          id: "conflict-1",
          field: "location",
          kept: "Remote",
          other: null,
          at: "2026-11-03T12:00:00.000Z",
        },
      ],
    });
    const trashed = buildApplication({
      id: "app-2",
      deletedAt: "2026-11-04T12:00:00.000Z",
    });

    await saveCopies(db, [active, trashed]);

    expect(await copyIds()).toEqual(["app-1", "app-2"]);
    expect(await getCopy(db, "app-1")).toEqual(active);
    expect(await getCopy(db, "app-2")).toEqual(trashed);
  });

  it("replaces a copy with the same id and leaves the others", async () => {
    await saveCopies(db, [
      buildApplication({ id: "app-1", role: "Engineer" }),
      buildApplication({ id: "app-2", role: "Designer" }),
    ]);

    await saveCopies(db, [buildApplication({ id: "app-1", role: "Manager" })]);

    expect(await copyIds()).toEqual(["app-1", "app-2"]);
    expect((await getCopy(db, "app-1"))?.role).toBe("Manager");
    expect((await getCopy(db, "app-2"))?.role).toBe("Designer");
  });
});

describe("getCopy", () => {
  it("gives null for an unknown id", async () => {
    await saveCopies(db, [buildApplication({ id: "app-1" })]);

    expect(await getCopy(db, "app-9")).toBeNull();
  });
});

describe("dropMissing", () => {
  beforeEach(async () => {
    await saveCopies(db, [
      buildApplication({ id: "app-1" }),
      buildApplication({ id: "app-2" }),
      buildApplication({ id: "app-3" }),
    ]);
  });

  it("deletes the copies whose id isn't listed", async () => {
    await dropMissing(db, ["app-1", "app-3", "app-9"]);

    expect(await copyIds()).toEqual(["app-1", "app-3"]);
  });

  it("deletes every copy when no id is left", async () => {
    await dropMissing(db, []);

    expect(await copyIds()).toEqual([]);
  });

  // Its refused result moves the change to Sync problems first; until then,
  // the change it's waiting for still shows.
  it("keeps a copy that has a queued operation", async () => {
    await queueOps(db, [
      { v: 1, type: "trash", appId: "app-2", occurredAt: AT },
    ]);

    await dropMissing(db, ["app-1"]);

    expect(await copyIds()).toEqual(["app-1", "app-2"]);
  });
});
