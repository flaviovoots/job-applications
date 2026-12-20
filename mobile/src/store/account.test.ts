import { buildApplication } from "../../../shared/testData.js";
import { openNodeDb } from "../../test/nodeSqlite";
import type { Db } from "../db/adapter";
import { migrate } from "../db/schema";
import { claimLocalData, eraseLocalData } from "./account";
import { getMeta, setMeta } from "./meta";
import { listCopies, saveCopies } from "./serverCopies";

const SINCE = "2026-12-15T10:00:00.000Z";
const LAST_SYNC_AT = "2026-12-15T10:00:02.000Z";

let db: Db;

beforeEach(async () => {
  db = openNodeDb();
  await migrate(db);
});

// What a sync leaves: one copy, and when it ran.
async function saveSyncedData(): Promise<void> {
  await saveCopies(db, [buildApplication({ id: "app-1" })]);
  await setMeta(db, "since", SINCE);
  await setMeta(db, "lastSyncAt", LAST_SYNC_AT);
}

async function localData() {
  return {
    ids: (await listCopies(db)).map((copy) => copy.id),
    since: await getMeta(db, "since"),
    lastSyncAt: await getMeta(db, "lastSyncAt"),
    email: await getMeta(db, "email"),
  };
}

describe("claimLocalData", () => {
  it("changes nothing when the data is already the account's", async () => {
    await claimLocalData(db, "a@example.com");
    await saveSyncedData();

    await claimLocalData(db, "a@example.com");

    expect(await localData()).toEqual({
      ids: ["app-1"],
      since: SINCE,
      lastSyncAt: LAST_SYNC_AT,
      email: "a@example.com",
    });
  });

  it("erases another account's data and stores the new email", async () => {
    await claimLocalData(db, "a@example.com");
    await saveSyncedData();

    await claimLocalData(db, "b@example.com");

    expect(await localData()).toEqual({
      ids: [],
      since: null,
      lastSyncAt: null,
      email: "b@example.com",
    });
  });

  it("erases data without an email and stores the new one", async () => {
    await saveSyncedData();

    await claimLocalData(db, "a@example.com");

    expect(await localData()).toEqual({
      ids: [],
      since: null,
      lastSyncAt: null,
      email: "a@example.com",
    });
  });
});

describe("eraseLocalData", () => {
  it("empties both tables and keeps them", async () => {
    await claimLocalData(db, "a@example.com");
    await saveSyncedData();

    await eraseLocalData(db);

    expect(await localData()).toEqual({
      ids: [],
      since: null,
      lastSyncAt: null,
      email: null,
    });
    // The next account's first sync writes to the same tables.
    await saveSyncedData();
    expect(await localData()).toMatchObject({ ids: ["app-1"], since: SINCE });
  });
});

// Copies erased with since still stored would never come back: the next sync
// would ask only for what changed after it.
it.each([
  ["claimLocalData", () => claimLocalData(db, "b@example.com")],
  ["eraseLocalData", () => eraseLocalData(db)],
])("%s erases nothing when it fails halfway", async (_name, erase) => {
  await claimLocalData(db, "a@example.com");
  await saveSyncedData();
  const before = await localData();
  await db.exec(
    `CREATE TRIGGER fail BEFORE DELETE ON meta
     BEGIN SELECT RAISE(ABORT, 'Write failed'); END`,
  );

  await expect(erase()).rejects.toThrow("Write failed");

  expect(await localData()).toEqual(before);
});
