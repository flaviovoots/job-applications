import { getRandomBytes } from "expo-crypto";

import { openNodeDb } from "../../test/nodeSqlite";
import type { Db } from "../db/adapter";
import { migrate } from "../db/schema";
import {
  countOps,
  deleteOps,
  listOps,
  type NewOp,
  newId,
  queueOps,
} from "./outbox";

jest.mock("expo-crypto", () => ({ getRandomBytes: jest.fn() }));

const AT = "2026-12-20T09:00:00.000Z";

const setLocation: NewOp = {
  v: 1,
  type: "set",
  appId: "app-1",
  occurredAt: AT,
  field: "location",
  from: null,
  to: "Lisbon",
};
const toApplied: NewOp = {
  v: 1,
  type: "status",
  appId: "app-1",
  occurredAt: AT,
  to: "applied",
};
const trashOther: NewOp = {
  v: 1,
  type: "trash",
  appId: "app-2",
  occurredAt: AT,
};

let db: Db;

beforeEach(async () => {
  db = openNodeDb();
  await migrate(db);
});

describe("queueOps and listOps", () => {
  it("give the operations back in the order queued, each with its seq", async () => {
    await queueOps(db, [setLocation, toApplied]);
    await queueOps(db, [trashOther]);

    expect(await listOps(db)).toEqual([
      { ...setLocation, seq: 1 },
      { ...toApplied, seq: 2 },
      { ...trashOther, seq: 3 },
    ]);
  });

  it("queue none of the operations when one can't be written", async () => {
    await db.exec(
      `CREATE TRIGGER fail BEFORE INSERT ON outbox WHEN NEW.app_id = 'app-2'
       BEGIN SELECT RAISE(ABORT, 'Write failed'); END`,
    );

    await expect(queueOps(db, [setLocation, trashOther])).rejects.toThrow(
      "Write failed",
    );

    expect(await listOps(db)).toEqual([]);
  });

  // A transaction that reads before its first write fails with "database is
  // locked" when a sync writes in between; one that only writes waits.
  it("read nothing while queueing", async () => {
    const all = jest.spyOn(db, "all");

    await queueOps(db, [setLocation, toApplied]);

    expect(all).not.toHaveBeenCalled();
  });

  it("start no transaction for no operations", async () => {
    const transaction = jest.spyOn(db, "transaction");

    await queueOps(db, []);

    expect(transaction).not.toHaveBeenCalled();
  });
});

describe("deleteOps and countOps", () => {
  it("delete only the operations with the given seqs", async () => {
    await queueOps(db, [setLocation, toApplied, trashOther]);

    await deleteOps(db, [1, 3, 9]);

    expect(await listOps(db)).toEqual([{ ...toApplied, seq: 2 }]);
    expect(await countOps(db)).toBe(1);
  });

  it("count none in an empty queue", async () => {
    expect(await countOps(db)).toBe(0);
  });

  // The server skips an operation whose seq it has already applied.
  it("never give a seq twice, even once the queue is emptied", async () => {
    await queueOps(db, [setLocation, toApplied]);
    await deleteOps(db, [1, 2]);

    await queueOps(db, [trashOther]);

    expect(await listOps(db)).toEqual([{ ...trashOther, seq: 3 }]);
  });
});

describe("newId", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date("2026-12-20T09:00:00.000Z") });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("gives the time in seconds, then 8 random bytes, as 24 lowercase hex digits", () => {
    jest
      .mocked(getRandomBytes)
      .mockReturnValue(Uint8Array.from([0, 1, 10, 15, 16, 171, 205, 255]));

    const id = newId();

    // 2026-12-20T09:00:00Z is 1_797_757_200 seconds after 1970, 0x6b279910.
    expect(id).toBe("6b279910" + "00010a0f10abcdff");
    expect(getRandomBytes).toHaveBeenCalledWith(8);
  });
});
