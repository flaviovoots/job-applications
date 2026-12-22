import { buildApplication } from "../../../shared/testData.js";
import { openNodeDb } from "../../test/nodeSqlite";
import type { Db } from "../db/adapter";
import { migrate } from "../db/schema";
import { claimLocalData, eraseLocalData, unsentChanges } from "./account";
import { getMeta, setMeta } from "./meta";
import { countOps, listOps, type NewOp, queueOps } from "./outbox";
import { addProblem, countProblems } from "./problems";
import { listCopies, saveCopies } from "./serverCopies";

const SINCE = "2026-12-15T10:00:00.000Z";
const LAST_SYNC_AT = "2026-12-15T10:00:02.000Z";
const AT = "2026-12-20T09:00:00.000Z";

const trash: NewOp = { v: 1, type: "trash", appId: "app-1", occurredAt: AT };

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

// What the user leaves: a change waiting, and one the server refused.
async function saveUnsentData(): Promise<void> {
  await queueOps(db, [trash]);
  await addProblem(db, {
    op: { ...trash, seq: 1 },
    outcome: "notFound",
    message: "It was deleted forever on another device.",
    application: "Acme – Engineer",
    at: AT,
  });
}

async function localData() {
  return {
    ids: (await listCopies(db)).map((copy) => copy.id),
    since: await getMeta(db, "since"),
    lastSyncAt: await getMeta(db, "lastSyncAt"),
    email: await getMeta(db, "email"),
    waiting: await countOps(db),
    problems: await countProblems(db),
  };
}

describe("claimLocalData", () => {
  it("changes nothing when the data is already the account's", async () => {
    await claimLocalData(db, "a@example.com");
    await saveSyncedData();
    await saveUnsentData();

    await claimLocalData(db, "a@example.com");

    expect(await localData()).toEqual({
      ids: ["app-1"],
      since: SINCE,
      lastSyncAt: LAST_SYNC_AT,
      email: "a@example.com",
      waiting: 1,
      problems: 1,
    });
  });

  it("erases another account's data and stores the new email", async () => {
    await claimLocalData(db, "a@example.com");
    await saveSyncedData();
    await saveUnsentData();

    await claimLocalData(db, "b@example.com");

    expect(await localData()).toEqual({
      ids: [],
      since: null,
      lastSyncAt: null,
      email: "b@example.com",
      waiting: 0,
      problems: 0,
    });
  });

  it("erases data without an email and stores the new one", async () => {
    await saveSyncedData();
    await saveUnsentData();

    await claimLocalData(db, "a@example.com");

    expect(await localData()).toEqual({
      ids: [],
      since: null,
      lastSyncAt: null,
      email: "a@example.com",
      waiting: 0,
      problems: 0,
    });
  });
});

describe("eraseLocalData", () => {
  it("empties every table and keeps them", async () => {
    await claimLocalData(db, "a@example.com");
    await saveSyncedData();
    await saveUnsentData();

    await eraseLocalData(db);

    expect(await localData()).toEqual({
      ids: [],
      since: null,
      lastSyncAt: null,
      email: null,
      waiting: 0,
      problems: 0,
    });
    // The next account's first sync writes to the same tables.
    await saveSyncedData();
    await saveUnsentData();
    expect(await localData()).toMatchObject({
      ids: ["app-1"],
      since: SINCE,
      waiting: 1,
      problems: 1,
    });
  });

  // The server keeps the phone's last seq when the same account signs in
  // again, and would skip an operation numbered from 1 as a duplicate.
  it("keeps the seqs going on from the last", async () => {
    await queueOps(db, [trash, trash]);

    await eraseLocalData(db);
    await queueOps(db, [trash]);

    expect(await listOps(db)).toEqual([{ ...trash, seq: 3 }]);
  });
});

describe("unsentChanges", () => {
  it("gives the changes waiting, the open problems and their account", async () => {
    await claimLocalData(db, "a@example.com");
    await saveUnsentData();
    await queueOps(db, [trash]);

    expect(await unsentChanges(db)).toEqual({
      waiting: 2,
      problems: 1,
      email: "a@example.com",
    });
  });

  it("gives none, and no account, on a new database", async () => {
    expect(await unsentChanges(db)).toEqual({
      waiting: 0,
      problems: 0,
      email: null,
    });
  });

  it("reads them in one statement", async () => {
    const all = jest.spyOn(db, "all");

    await unsentChanges(db);

    expect(all).toHaveBeenCalledTimes(1);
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
  await saveUnsentData();
  const before = await localData();
  await db.exec(
    `CREATE TRIGGER fail BEFORE DELETE ON meta
     BEGIN SELECT RAISE(ABORT, 'Write failed'); END`,
  );

  await expect(erase()).rejects.toThrow("Write failed");

  expect(await localData()).toEqual(before);
});
