import type { SyncRequest, SyncResponse } from "../../../shared/sync.js";
import { buildApplication } from "../../../shared/testData.js";
import { openNodeDb } from "../../test/nodeSqlite";
import { ApiError, NetworkError } from "../api";
import type { Db } from "../db/adapter";
import { migrate } from "../db/schema";
import { claimLocalData, eraseLocalData } from "../store/account";
import { getMeta, setMeta } from "../store/meta";
import { listCopies, saveCopies } from "../store/serverCopies";
import { syncOnce } from "./engine";

const EMAIL = "a@example.com";
const SINCE = "2026-12-15T10:00:00.000Z";
const LAST_SYNC_AT = "2026-12-15T10:00:02.000Z";
const SERVER_NOW = "2026-12-15T11:00:00.000Z";
// The phone's clock, a little ahead of the server's.
const PHONE_NOW = "2026-12-15T11:00:03.000Z";

let db: Db;
let send: jest.Mock<Promise<SyncResponse>, [SyncRequest]>;
let onSlow: jest.Mock<void, []>;

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(PHONE_NOW) });
  jest.spyOn(console, "warn").mockImplementation(() => {});
  db = openNodeDb();
  await migrate(db);
  await claimLocalData(db, EMAIL);
  send = jest.fn();
  onSlow = jest.fn();
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

function sync() {
  return syncOnce(db, { email: EMAIL, send, onSlow });
}

// The server's answer: one application, unless overrides say otherwise.
function buildAnswer(overrides: Partial<SyncResponse> = {}): SyncResponse {
  return {
    serverNow: SERVER_NOW,
    results: [],
    applications: [buildApplication({ id: "app-1", role: "Manager" })],
    ids: ["app-1"],
    ...overrides,
  };
}

// What an earlier sync left.
async function saveSyncedData(): Promise<void> {
  await saveCopies(db, [
    buildApplication({ id: "app-1", role: "Engineer" }),
    buildApplication({ id: "app-2", role: "Designer" }),
    buildApplication({ id: "app-3", role: "Tester" }),
  ]);
  await setMeta(db, "since", SINCE);
  await setMeta(db, "lastSyncAt", LAST_SYNC_AT);
}

async function localData() {
  const copies = await listCopies(db);
  return {
    roles: Object.fromEntries(copies.map((copy) => [copy.id, copy.role])),
    since: await getMeta(db, "since"),
    lastSyncAt: await getMeta(db, "lastSyncAt"),
    email: await getMeta(db, "email"),
  };
}

// Answers, or fails, after the given time.
function answerAfter(ms: number, answer: SyncResponse | Error): void {
  send.mockImplementation(
    () =>
      new Promise((resolve, reject) => {
        setTimeout(() => {
          if (answer instanceof Error) reject(answer);
          else resolve(answer);
        }, ms);
      }),
  );
}

describe("a sync", () => {
  it("asks for everything at first, then for what changed since the last answer", async () => {
    send.mockResolvedValue(buildAnswer());

    await sync();
    await sync();

    expect(send.mock.calls).toEqual([
      [{ since: null, ops: [] }],
      [{ since: SERVER_NOW, ops: [] }],
    ]);
  });

  it("saves the copies it got, drops the missing ones and stores both times", async () => {
    await saveSyncedData();
    send.mockResolvedValue(
      buildAnswer({
        applications: [
          buildApplication({ id: "app-1", role: "Manager" }),
          buildApplication({ id: "app-4", role: "Analyst" }),
        ],
        ids: ["app-1", "app-3", "app-4"],
      }),
    );

    await expect(sync()).resolves.toBe("synced");

    expect(await localData()).toEqual({
      roles: { "app-1": "Manager", "app-3": "Tester", "app-4": "Analyst" },
      since: SERVER_NOW,
      lastSyncAt: PHONE_NOW,
      email: EMAIL,
    });
  });
});

describe("a failed sync", () => {
  it.each([
    ["offline", "the server can't be reached", new NetworkError()],
    ["signedOut", "the answer is 401", new ApiError(401, "Not signed in")],
    ["failed", "the answer is 403", new ApiError(403, "Not allowed")],
    ["failed", "the answer is 500", new ApiError(500, "Server error")],
    ["failed", "anything else goes wrong", new TypeError("Not a function")],
  ])("gives %s when %s, and changes nothing", async (result, _when, err) => {
    await saveSyncedData();
    const before = await localData();
    send.mockRejectedValue(err);

    await expect(sync()).resolves.toBe(result);

    expect(await localData()).toEqual(before);
  });

  // Copies stored without their since would only be sent again, but a since
  // stored without its copies would lose them.
  it("changes nothing when a write fails halfway", async () => {
    await saveSyncedData();
    const before = await localData();
    await db.exec(
      `CREATE TRIGGER fail BEFORE INSERT ON meta WHEN NEW.key = 'lastSyncAt'
       BEGIN SELECT RAISE(ABORT, 'Write failed'); END`,
    );
    send.mockResolvedValue(buildAnswer());

    await expect(sync()).resolves.toBe("failed");

    expect(await localData()).toEqual(before);
  });

  // The scheduler counts on a result, whatever happens.
  it("gives failed, without a request, when the database can't be read", async () => {
    jest.spyOn(db, "all").mockRejectedValue(new Error("disk I/O error"));

    await expect(sync()).resolves.toBe("failed");

    expect(send).not.toHaveBeenCalled();
  });
});

// Signing out doesn't stop a request already sent.
describe("an answer that comes too late", () => {
  async function syncWhile(change: () => Promise<void>) {
    send.mockImplementation(async () => {
      await change();
      return buildAnswer();
    });
    const result = await sync();
    return { result, data: await localData() };
  }

  it("writes nothing after a sign-out", async () => {
    const { result, data } = await syncWhile(() => eraseLocalData(db));

    expect(result).toBe("failed");
    expect(data).toEqual({
      roles: {},
      since: null,
      lastSyncAt: null,
      email: null,
    });
  });

  it("writes nothing to another account's data", async () => {
    const { result, data } = await syncWhile(() =>
      claimLocalData(db, "b@example.com"),
    );

    expect(result).toBe("failed");
    expect(data).toEqual({
      roles: {},
      since: null,
      lastSyncAt: null,
      email: "b@example.com",
    });
  });

  // It holds only what changed after the old since. Stored over the erased
  // data, it would leave the older applications out for good.
  it("writes nothing once the same account has signed out and in again", async () => {
    await saveSyncedData();

    const { result, data } = await syncWhile(async () => {
      await eraseLocalData(db);
      await claimLocalData(db, EMAIL);
    });

    expect(result).toBe("failed");
    expect(data).toEqual({
      roles: {},
      since: null,
      lastSyncAt: null,
      email: EMAIL,
    });
  });
});

// SQLite refuses the writes of a transaction that has read first, when
// another connection wrote in between. The tests have one connection, so this
// checks the order.
it("writes before it reads in its transaction", async () => {
  send.mockResolvedValue(buildAnswer());
  const statements: string[] = [];
  const { run, all, transaction } = db;
  jest.spyOn(db, "transaction").mockImplementation((fn) =>
    transaction((tx) => {
      jest.spyOn(tx, "run").mockImplementation((sql, params) => {
        statements.push("write");
        return run(sql, params);
      });
      jest.spyOn(tx, "all").mockImplementation((sql, params) => {
        statements.push("read");
        return all(sql, params);
      });
      return fn(tx);
    }),
  );

  await expect(sync()).resolves.toBe("synced");

  expect(statements[0]).toBe("write");
});

// Render's free service sleeps, and takes up to a minute to wake.
describe("onSlow", () => {
  it("is called once when the answer takes more than 5 seconds", async () => {
    answerAfter(60_000, buildAnswer());
    const result = sync();

    await jest.advanceTimersByTimeAsync(4_999);
    expect(onSlow).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    expect(onSlow).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(60_000);
    await expect(result).resolves.toBe("synced");
    expect(onSlow).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["answer", buildAnswer()],
    ["failure", new NetworkError()],
  ])("isn't called for a faster %s", async (_name, answer) => {
    answerAfter(4_000, answer);
    const result = sync();

    await jest.advanceTimersByTimeAsync(60_000);
    await result;

    expect(onSlow).not.toHaveBeenCalled();
  });
});
