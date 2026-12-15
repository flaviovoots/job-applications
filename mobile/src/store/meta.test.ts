import { openNodeDb } from "../../test/nodeSqlite";
import type { Db } from "../db/adapter";
import { migrate } from "../db/schema";
import { getMeta, setMeta } from "./meta";

let db: Db;

beforeEach(async () => {
  db = openNodeDb();
  await migrate(db);
});

describe("meta", () => {
  it("gives null for a key never set", async () => {
    await setMeta(db, "email", "a@example.com");

    expect(await getMeta(db, "since")).toBeNull();
  });

  it("gives back each key's own value", async () => {
    await setMeta(db, "since", "2026-12-15T10:00:00.000Z");
    await setMeta(db, "lastSyncAt", "2026-12-15T10:00:02.000Z");
    await setMeta(db, "email", "a@example.com");

    expect(await getMeta(db, "since")).toBe("2026-12-15T10:00:00.000Z");
    expect(await getMeta(db, "lastSyncAt")).toBe("2026-12-15T10:00:02.000Z");
    expect(await getMeta(db, "email")).toBe("a@example.com");
  });

  it("replaces a value set before", async () => {
    await setMeta(db, "email", "a@example.com");
    await setMeta(db, "email", "b@example.com");

    expect(await getMeta(db, "email")).toBe("b@example.com");
  });
});
