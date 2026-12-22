import type {
  OpResult,
  SyncRequest,
  SyncResponse,
} from "../../../shared/sync.js";
import { buildApplication } from "../../../shared/testData.js";
import { openNodeDb } from "../../test/nodeSqlite";
import { ApiError, NetworkError } from "../api";
import type { Db } from "../db/adapter";
import { migrate } from "../db/schema";
import { claimLocalData, eraseLocalData } from "../store/account";
import { getMeta, setMeta } from "../store/meta";
import { listOps, type NewOp, queueOps } from "../store/outbox";
import { listProblems } from "../store/problems";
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

// A change to one field, made on the phone.
function setOp(
  appId: string,
  field: Extract<NewOp, { type: "set" }>["field"],
  to: string,
): NewOp {
  const occurredAt = "2026-12-15T10:30:00.000Z";
  return { v: 1, type: "set", appId, occurredAt, field, from: null, to };
}

async function queuedSeqs(): Promise<number[]> {
  return (await listOps(db)).map((op) => op.seq);
}

function sentSeqs(): number[] {
  return send.mock.calls[0][0].ops.map((op) => op.seq);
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

describe("the operations sent", () => {
  it("are the queued ones, in order", async () => {
    await saveSyncedData();
    const ops = [
      setOp("app-2", "location", "Lisbon"),
      setOp("app-1", "nextStep", "Call back"),
    ];
    await queueOps(db, ops);
    send.mockRejectedValue(new NetworkError());

    await sync();

    expect(send.mock.calls).toEqual([
      [
        {
          since: SINCE,
          ops: [
            { ...ops[0], seq: 1 },
            { ...ops[1], seq: 2 },
          ],
        },
      ],
    ]);
  });

  // The server refuses a body over 100 KB. Each "é" is one character but two
  // bytes: five of these are 50 KB of characters and 100 KB of body.
  it("are as many as fit in 90 KB, counted in bytes", async () => {
    const long = setOp("app-1", "jobDescription", "é".repeat(10_000));
    await queueOps(db, [long, long, long, long, long]);
    send.mockRejectedValue(new NetworkError());

    await sync();

    expect(sentSeqs()).toEqual([1, 2, 3, 4]);
  });

  // Skipping it would apply the later ones before it.
  it("stop at the first that doesn't fit, even if a later one would", async () => {
    await queueOps(db, [
      setOp("app-1", "jobDescription", "x".repeat(50_000)),
      setOp("app-1", "coverLetter", "x".repeat(50_000)),
      setOp("app-1", "location", "Lisbon"),
    ]);
    send.mockRejectedValue(new NetworkError());

    await sync();

    expect(sentSeqs()).toEqual([1]);
  });

  // The queue would otherwise never move again.
  it("are at least one, whatever its size", async () => {
    await queueOps(db, [
      setOp("app-1", "jobDescription", "x".repeat(100_000)),
      setOp("app-1", "location", "Lisbon"),
    ]);
    send.mockRejectedValue(new NetworkError());

    await sync();

    expect(sentSeqs()).toEqual([1]);
  });
});

describe("the operations' results", () => {
  it("take the applied, duplicate and conflict ones off the queue", async () => {
    await saveSyncedData();
    await queueOps(db, [
      setOp("app-1", "location", "Lisbon"),
      setOp("app-1", "nextStep", "Call back"),
      setOp("app-1", "salaryRange", "50k"),
    ]);
    send.mockResolvedValue(
      buildAnswer({
        results: [
          { seq: 1, outcome: "applied" },
          { seq: 2, outcome: "duplicate" },
          { seq: 3, outcome: "conflict" },
        ],
      }),
    );

    await expect(sync()).resolves.toBe("synced");

    expect(await queuedSeqs()).toEqual([]);
    expect(await listProblems(db)).toEqual([]);
    expect((await localData()).roles).toEqual({ "app-1": "Manager" });
  });

  it.each<[string, string, Omit<OpResult, "seq">]>([
    [
      "the field messages",
      "Next step: At most 1,000 characters",
      {
        outcome: "rejected",
        error: "Check the fields",
        fields: { nextStep: "At most 1,000 characters" },
      },
    ],
    [
      "each field message on its own line",
      "Role: Required\nnickname: Not allowed",
      {
        outcome: "rejected",
        error: "Check the fields",
        fields: { role: "Required", nickname: "Not allowed" },
      },
    ],
    [
      "the error",
      "Unsupported change",
      { outcome: "rejected", error: "Unsupported change" },
    ],
    [
      "what happened to the application",
      "It was deleted forever on another device.",
      { outcome: "notFound" },
    ],
  ])(
    "move a refused one to Sync problems with %s",
    async (_name, message, result) => {
      await saveSyncedData();
      const refused = setOp("app-1", "nextStep", "Call back");
      await queueOps(db, [refused]);
      send.mockResolvedValue(buildAnswer({ results: [{ seq: 1, ...result }] }));

      await expect(sync()).resolves.toBe("synced");

      expect(await queuedSeqs()).toEqual([]);
      expect(await listProblems(db)).toEqual([
        {
          id: 1,
          appId: "app-1",
          op: { ...refused, seq: 1 },
          outcome: result.outcome,
          message,
          application: "Acme – Engineer",
          at: PHONE_NOW,
        },
      ]);
    },
  );

  // The answer's copy has the server's names, and the queue its last ones.
  it("name the application as the phone shows it, its waiting changes included", async () => {
    await saveSyncedData();
    await queueOps(db, [
      setOp("app-1", "role", "Lead"),
      setOp("app-1", "nextStep", "Call back"),
      setOp("app-1", "company", "Globex"),
    ]);
    send.mockResolvedValue(
      buildAnswer({
        results: [
          { seq: 1, outcome: "applied" },
          { seq: 2, outcome: "rejected", error: "Unsupported change" },
          { seq: 3, outcome: "rejected", error: "Unsupported change" },
        ],
      }),
    );

    await sync();

    expect((await listProblems(db)).map((p) => p.application)).toEqual([
      "Globex – Lead",
      "Globex – Lead",
    ]);
  });

  // CUJ M5. The copy goes in the same sync as the operation that held it.
  it("let an application deleted forever elsewhere go at once", async () => {
    await saveSyncedData();
    await queueOps(db, [setOp("app-2", "nextStep", "Call back")]);
    send.mockResolvedValue(
      buildAnswer({
        results: [{ seq: 1, outcome: "notFound" }],
        applications: [],
        ids: ["app-1", "app-3"],
      }),
    );

    await sync();

    expect((await localData()).roles).toEqual({
      "app-1": "Engineer",
      "app-3": "Tester",
    });
    expect(await listProblems(db)).toMatchObject([
      { application: "Acme – Designer", outcome: "notFound" },
    ]);
  });

  // An Edit form left open while a sync removed the application.
  it("keep a refused change to an application the phone no longer has", async () => {
    await queueOps(db, [setOp("gone", "nextStep", "Call back")]);
    send.mockResolvedValue(
      buildAnswer({ results: [{ seq: 1, outcome: "notFound" }] }),
    );

    await expect(sync()).resolves.toBe("synced");

    expect(await listProblems(db)).toMatchObject([
      { appId: "gone", application: "Unknown application" },
    ]);
  });

  it("leave an operation queued while the request was out", async () => {
    await saveSyncedData();
    await queueOps(db, [setOp("app-2", "location", "Lisbon")]);
    send.mockImplementation(async () => {
      await queueOps(db, [setOp("app-2", "nextStep", "Call back")]);
      return buildAnswer({ results: [{ seq: 1, outcome: "notFound" }] });
    });

    await expect(sync()).resolves.toBe("synced");

    expect(await queuedSeqs()).toEqual([2]);
    // Its application stays on the phone until that one has its result.
    expect((await localData()).roles).toHaveProperty("app-2");
  });

  // Signed out and in again before the first sync ended: `since` is null
  // both times, so the answer is stored, but the queue was erased.
  it("are ignored for an operation no longer queued", async () => {
    await queueOps(db, [setOp("app-1", "location", "Lisbon")]);
    send.mockImplementation(async () => {
      await eraseLocalData(db);
      await claimLocalData(db, EMAIL);
      return buildAnswer({ results: [{ seq: 1, outcome: "notFound" }] });
    });

    await expect(sync()).resolves.toBe("synced");

    expect(await listProblems(db)).toEqual([]);
  });

  // A server from before the operations answers with no results. Taken as
  // synced, the changes would be sent again at once, forever.
  it.each<[string, OpResult[]]>([
    ["none", []],
    ["one too few", [{ seq: 1, outcome: "applied" }]],
    [
      "another operation's",
      [
        { seq: 1, outcome: "applied" },
        { seq: 3, outcome: "applied" },
      ],
    ],
  ])(
    "store nothing and give failed when there's %s",
    async (_name, results) => {
      await saveSyncedData();
      const before = await localData();
      await queueOps(db, [
        setOp("app-1", "location", "Lisbon"),
        setOp("app-1", "nextStep", "Call back"),
      ]);
      send.mockResolvedValue(buildAnswer({ results }));

      await expect(sync()).resolves.toBe("failed");

      expect(await localData()).toEqual(before);
      expect(await queuedSeqs()).toEqual([1, 2]);
    },
  );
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
    await queueOps(db, [setOp("app-1", "location", "Lisbon")]);
    const before = await localData();
    send.mockRejectedValue(err);

    await expect(sync()).resolves.toBe(result);

    expect(await localData()).toEqual(before);
    expect(await queuedSeqs()).toEqual([1]);
  });

  // Copies stored without their since would only be sent again, but a since
  // stored without its copies would lose them.
  it("changes nothing when a write fails halfway", async () => {
    await saveSyncedData();
    await queueOps(db, [setOp("app-1", "location", "Lisbon")]);
    const before = await localData();
    await db.exec(
      `CREATE TRIGGER fail BEFORE INSERT ON meta WHEN NEW.key = 'lastSyncAt'
       BEGIN SELECT RAISE(ABORT, 'Write failed'); END`,
    );
    send.mockResolvedValue(
      buildAnswer({ results: [{ seq: 1, outcome: "notFound" }] }),
    );

    await expect(sync()).resolves.toBe("failed");

    expect(await localData()).toEqual(before);
    expect(await queuedSeqs()).toEqual([1]);
    expect(await listProblems(db)).toEqual([]);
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
