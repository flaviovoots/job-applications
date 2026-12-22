import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import * as Network from "expo-network";
import type { ReactNode } from "react";
import { AppState, type AppStateStatus } from "react-native";

import type { SyncRequest, SyncResponse } from "../../../shared/sync.js";
import { buildApplication } from "../../../shared/testData.js";
import { openNodeDb } from "../../test/nodeSqlite";
import { ApiError, apiFetch, type ApiFetchOptions, NetworkError } from "../api";
import { type AuthState, useAuth } from "../auth/AuthProvider";
import { getSession } from "../auth/storage";
import type { Db } from "../db/adapter";
import { DatabaseProvider } from "../db/DatabaseProvider";
import { openDatabase } from "../db/expoSqlite";
import { migrate } from "../db/schema";
import { claimLocalData, eraseLocalData } from "../store/account";
import { setMeta } from "../store/meta";
import { countOps, listOps, type NewOp, queueOps } from "../store/outbox";
import {
  makeQueryClient,
  useApplicationList,
  useQueueCounts,
} from "../store/queries";
import { saveCopies } from "../store/serverCopies";
import { SyncProvider, useSync } from "./SyncProvider";

jest.mock("../api", () => ({
  ...jest.requireActual<typeof import("../api")>("../api"),
  apiFetch: jest.fn(),
}));
// A factory, since the real file imports the sign-in module, which throws
// on import outside a build that has it.
jest.mock("../auth/AuthProvider", () => ({ useAuth: jest.fn() }));
jest.mock("../auth/storage");
// Factories, since the real files load native modules.
jest.mock("../db/expoSqlite", () => ({ openDatabase: jest.fn() }));
jest.mock("expo-network", () => ({ addNetworkStateListener: jest.fn() }));

const EMAIL = "a@example.com";
const SIGNED_IN: AuthState = { kind: "signedIn", email: EMAIL };
const SIGNED_OUT: AuthState = { kind: "signedOut" };
const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const LAST_SYNC_AT = "2026-12-14T09:00:00.000Z";
const IDLE = {
  running: false,
  slow: false,
  lastResult: null,
  lastSyncAt: null,
};

let db: Db;
let client: QueryClient;
let expire: jest.Mock<Promise<void>, []>;
let appStateListeners: Set<(status: AppStateStatus) => void>;
let networkListeners: Set<(state: Network.NetworkState) => void>;

beforeEach(async () => {
  jest.resetAllMocks();
  jest.useFakeTimers();

  db = openNodeDb();
  await migrate(db);
  await claimLocalData(db, EMAIL);
  jest.mocked(openDatabase).mockResolvedValue(db);
  client = makeQueryClient();

  expire = jest.fn().mockResolvedValue(undefined);
  setAuth(SIGNED_IN);
  jest.mocked(getSession).mockResolvedValue({ token: "tok-1", email: EMAIL });
  jest.mocked(apiFetch).mockResolvedValue(buildAnswer());

  appStateListeners = new Set();
  AppState.currentState = "active";
  jest
    .mocked(AppState.addEventListener)
    .mockImplementation((_type, listener) => {
      appStateListeners.add(listener);
      return { remove: () => appStateListeners.delete(listener) } as never;
    });
  networkListeners = new Set();
  jest
    .mocked(Network.addNetworkStateListener)
    .mockImplementation((listener) => {
      networkListeners.add(listener);
      return { remove: () => networkListeners.delete(listener) } as never;
    });
});

afterEach(() => {
  client.clear();
  jest.useRealTimers();
});

function setAuth(state: AuthState): void {
  jest.mocked(useAuth).mockReturnValue({
    state,
    signIn: jest.fn(),
    signOut: jest.fn(),
    expire,
  });
}

function buildAnswer(): SyncResponse {
  return {
    serverNow: "2026-12-15T11:00:00.000Z",
    results: [],
    applications: [buildApplication({ id: "app-1", role: "Manager" })],
    ids: ["app-1"],
  };
}

// The server's answer when it applies every operation sent.
async function applyAll(
  _path: string,
  { body }: ApiFetchOptions = {},
): Promise<SyncResponse> {
  const { ops } = body as SyncRequest;
  return {
    ...buildAnswer(),
    results: ops.map(({ seq }) => ({ seq, outcome: "applied" })),
  };
}

// A change too long to share a request with another one.
function longChange(field: "jobDescription" | "coverLetter"): NewOp {
  return {
    v: 1,
    type: "set",
    appId: "app-1",
    occurredAt: "2026-12-15T10:30:00.000Z",
    field,
    from: null,
    to: "x".repeat(60_000),
  };
}

// The seqs each request carried.
function sentSeqs(): number[][] {
  return jest
    .mocked(apiFetch)
    .mock.calls.map(([, options = {}]) =>
      (options.body as SyncRequest).ops.map((op) => op.seq),
    );
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <DatabaseProvider>
      <QueryClientProvider client={client}>
        <SyncProvider>{children}</SyncProvider>
      </QueryClientProvider>
    </DatabaseProvider>
  );
}

function advance(ms: number): Promise<void> {
  return act(() => jest.advanceTimersByTimeAsync(ms));
}

// Renders the provider and lets the first sync end, unless it's held.
async function renderSync() {
  const hook = await renderHook(() => useSync(), { wrapper });
  await advance(SECOND);
  return hook;
}

// The next request runs until the test answers it.
function holdRequest(): (answer: SyncResponse | Error) => Promise<void> {
  let settle!: (answer: SyncResponse | Error) => void;
  jest.mocked(apiFetch).mockReturnValueOnce(
    new Promise((resolve, reject) => {
      settle = (answer) =>
        answer instanceof Error ? reject(answer) : resolve(answer);
    }),
  );
  return async (answer) => {
    settle(answer);
    await advance(SECOND);
  };
}

async function changeAppState(status: AppStateStatus): Promise<void> {
  AppState.currentState = status;
  await act(async () => {
    for (const listener of appStateListeners) listener(status);
  });
  await advance(SECOND);
}

async function changeNetwork(isInternetReachable: boolean): Promise<void> {
  const state = { isConnected: isInternetReachable, isInternetReachable };
  await act(async () => {
    for (const listener of networkListeners) listener(state);
  });
  await advance(SECOND);
}

describe("signed in", () => {
  it("syncs at once, with the stored token", async () => {
    const { result } = await renderSync();

    expect(jest.mocked(apiFetch).mock.calls).toEqual([
      [
        "/api/sync",
        { method: "POST", token: "tok-1", body: { since: null, ops: [] } },
      ],
    ]);
    expect(result.current.state).toMatchObject({
      running: false,
      lastResult: "synced",
    });
  });

  it("says when the server is slow to answer", async () => {
    const answer = holdRequest();
    const { result } = await renderSync();
    expect(result.current.state).toMatchObject({ running: true, slow: false });

    await advance(5 * SECOND);
    expect(result.current.state).toMatchObject({ running: true, slow: true });

    await answer(buildAnswer());
    expect(result.current.state).toMatchObject({ running: false, slow: false });
  });

  it("opens with the time of the last sync, from before the app closed", async () => {
    await setMeta(db, "lastSyncAt", LAST_SYNC_AT);
    jest.mocked(apiFetch).mockRejectedValue(new NetworkError());

    const { result } = await renderSync();

    expect(result.current.state).toMatchObject({
      lastResult: "offline",
      lastSyncAt: LAST_SYNC_AT,
    });
  });

  // The list would otherwise say "No applications yet." for a moment after
  // the first sync.
  it("says synced only once the list is read again", async () => {
    await saveCopies(db, [buildApplication({ id: "app-1", role: "Engineer" })]);
    const answer = holdRequest();
    const { result } = await renderHook(
      () => [useSync().state.lastResult, useApplicationList().data?.[0]?.role],
      { wrapper },
    );
    await advance(SECOND);
    expect(result.current).toEqual([null, "Engineer"]);

    // The list's read now takes longer than the answer helper waits.
    const { all } = db;
    jest.spyOn(db, "all").mockImplementation(async (sql, params) => {
      if (sql.includes("server_copies")) {
        await new Promise((resolve) => setTimeout(resolve, 2 * SECOND));
      }
      return all(sql, params) as never;
    });
    await answer(buildAnswer());
    expect(result.current).toEqual([null, "Engineer"]);

    await advance(2 * SECOND);
    expect(result.current).toEqual(["synced", "Manager"]);
  });
});

describe("with changes queued", () => {
  it("sends one batch after another until none is left", async () => {
    await queueOps(db, [
      longChange("jobDescription"),
      longChange("coverLetter"),
    ]);
    jest.mocked(apiFetch).mockImplementation(applyAll as typeof apiFetch);

    const { result } = await renderSync();

    expect(sentSeqs()).toEqual([[1], [2]]);
    expect(await countOps(db)).toBe(0);
    expect(result.current.state).toMatchObject({
      running: false,
      lastResult: "synced",
    });
  });

  it("sends one made during a request right after it", async () => {
    const answer = holdRequest();
    jest.mocked(apiFetch).mockImplementation(applyAll as typeof apiFetch);
    await renderSync();
    await queueOps(db, [longChange("coverLetter")]);

    await answer(buildAnswer());

    expect(sentSeqs()).toEqual([[], [1]]);
    expect(await countOps(db)).toBe(0);
  });

  it("reads the screens' data again after each batch", async () => {
    await queueOps(db, [
      longChange("jobDescription"),
      longChange("coverLetter"),
    ]);
    const answerFirst = holdRequest();
    const answerSecond = holdRequest();
    const { result } = await renderHook(
      () => [useSync().state.running, useQueueCounts().data?.waiting],
      { wrapper },
    );
    await advance(SECOND);
    expect(result.current).toEqual([true, 2]);

    await answerFirst({
      ...buildAnswer(),
      results: [{ seq: 1, outcome: "applied" }],
    });
    expect(result.current).toEqual([true, 1]);

    await answerSecond({
      ...buildAnswer(),
      results: [{ seq: 2, outcome: "applied" }],
    });
    expect(result.current).toEqual([false, 0]);
  });

  it("stops at a batch that fails, and keeps it queued", async () => {
    await queueOps(db, [
      longChange("jobDescription"),
      longChange("coverLetter"),
    ]);
    jest
      .mocked(apiFetch)
      .mockImplementationOnce(applyAll as typeof apiFetch)
      .mockRejectedValueOnce(new NetworkError());

    const { result } = await renderSync();

    expect(sentSeqs()).toEqual([[1], [2]]);
    expect((await listOps(db)).map((op) => op.seq)).toEqual([2]);
    expect(result.current.state.lastResult).toBe("offline");
  });

  // The scheduler waits for the sync to end before it starts another.
  it("still ends when the queue can't be counted", async () => {
    const { all } = db;
    jest
      .spyOn(db, "all")
      .mockImplementation(async (sql, params) =>
        sql === "SELECT COUNT(*) AS n FROM outbox"
          ? Promise.reject(new Error("disk I/O error"))
          : (all(sql, params) as never),
      );

    const { result } = await renderSync();

    expect(result.current.state).toMatchObject({
      running: false,
      lastResult: "synced",
    });
  });

  // The rest goes with the next sign-in's first sync.
  it("sends no more batches once signed out", async () => {
    await queueOps(db, [
      longChange("jobDescription"),
      longChange("coverLetter"),
    ]);
    const answer = holdRequest();
    const { rerender } = await renderSync();
    setAuth(SIGNED_OUT);
    await rerender({});

    await answer({
      ...buildAnswer(),
      results: [{ seq: 1, outcome: "applied" }],
    });

    expect(sentSeqs()).toEqual([[1]]);
  });

  // They would be stored in the other account's applications.
  it("never sends them with another account's token", async () => {
    await queueOps(db, [longChange("coverLetter")]);
    jest
      .mocked(getSession)
      .mockResolvedValue({ token: "tok-2", email: "b@example.com" });

    await renderSync();

    expect(apiFetch).not.toHaveBeenCalled();
    expect(await countOps(db)).toBe(1);
  });
});

it.each<AuthState>([{ kind: "loading" }, SIGNED_OUT])(
  "doesn't sync while $kind",
  async (state) => {
    setAuth(state);

    const { result } = await renderSync();
    await changeAppState("active");
    await changeNetwork(true);
    await act(() => result.current.syncNow());
    await act(async () => result.current.syncSoon());
    await advance(HOUR);

    expect(apiFetch).not.toHaveBeenCalled();
    expect(result.current.state).toEqual(IDLE);
  },
);

describe("in the background", () => {
  it("stops, and syncs at once when the app comes back", async () => {
    await renderSync();
    await advance(5 * MINUTE);
    expect(apiFetch).toHaveBeenCalledTimes(2);

    await changeAppState("background");
    await advance(HOUR);
    expect(apiFetch).toHaveBeenCalledTimes(2);

    await changeAppState("active");
    expect(apiFetch).toHaveBeenCalledTimes(3);
    await advance(5 * MINUTE);
    expect(apiFetch).toHaveBeenCalledTimes(4);
  });

  it("waits for the foreground when the app starts there", async () => {
    AppState.currentState = "background";

    await renderSync();
    expect(apiFetch).not.toHaveBeenCalled();

    await changeAppState("active");
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });

  it("ignores the network coming back", async () => {
    await renderSync();
    await changeAppState("background");

    await changeNetwork(false);
    await changeNetwork(true);

    expect(apiFetch).toHaveBeenCalledTimes(1);
  });
});

describe("the network", () => {
  it("syncs when it comes back, not at every event", async () => {
    await renderSync();
    await changeNetwork(true);
    jest.mocked(apiFetch).mockClear();

    // Android sends one each time the signal changes, too.
    await changeNetwork(true);
    await changeNetwork(false);
    expect(apiFetch).not.toHaveBeenCalled();

    await changeNetwork(true);
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });

  // Android sends nothing while there's no network, so the first event is the
  // network coming back.
  it("syncs at its first event when the app opened offline", async () => {
    jest.mocked(apiFetch).mockRejectedValueOnce(new NetworkError());
    const { result } = await renderSync();
    expect(result.current.state.lastResult).toBe("offline");

    await changeNetwork(true);

    expect(apiFetch).toHaveBeenCalledTimes(2);
    expect(result.current.state.lastResult).toBe("synced");
  });
});

describe("a 401", () => {
  it("expires the session and stops", async () => {
    jest.mocked(apiFetch).mockRejectedValue(new ApiError(401, "Not signed in"));

    await renderSync();
    await advance(HOUR);

    expect(expire).toHaveBeenCalledTimes(1);
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });

  // Without a token, the server would refuse the request too.
  it("is what a missing token counts as", async () => {
    jest.mocked(getSession).mockResolvedValue(null);

    await renderSync();

    expect(expire).toHaveBeenCalledTimes(1);
    expect(apiFetch).not.toHaveBeenCalled();
  });

  // It's about the old token; expire() would erase the new one.
  it("changes nothing when it answers a request from before a new sign-in", async () => {
    const answerOld = holdRequest();
    const { result, rerender } = await renderSync();
    await eraseLocalData(db);
    setAuth(SIGNED_OUT);
    await rerender({});
    await claimLocalData(db, EMAIL);
    setAuth(SIGNED_IN);
    await rerender({});
    await advance(SECOND);
    expect(result.current.state.lastResult).toBe("synced");

    await answerOld(new ApiError(401, "Not signed in"));

    expect(expire).not.toHaveBeenCalled();
    expect(result.current.state.lastResult).toBe("synced");
  });
});

describe("signing out", () => {
  it("stops the syncs and forgets the last one", async () => {
    const { result, rerender } = await renderSync();

    setAuth(SIGNED_OUT);
    await rerender({});
    await advance(HOUR);

    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(result.current.state).toEqual(IDLE);
    expect(appStateListeners.size).toBe(0);
    expect(networkListeners.size).toBe(0);
  });
});

describe("syncNow", () => {
  // Pull to refresh shows its spinner until then.
  it("syncs and resolves once the sync ends", async () => {
    const { result } = await renderSync();
    const answer = holdRequest();
    const done = jest.fn();

    await act(async () => void result.current.syncNow().then(done));
    expect(apiFetch).toHaveBeenCalledTimes(2);
    expect(done).not.toHaveBeenCalled();

    await answer(new NetworkError());
    expect(done).toHaveBeenCalledTimes(1);
    expect(result.current.state.lastResult).toBe("offline");
  });
});

describe("syncSoon", () => {
  it("syncs 2 seconds later", async () => {
    const { result } = await renderSync();

    await act(async () => result.current.syncSoon());
    await advance(2 * SECOND - 1);
    expect(apiFetch).toHaveBeenCalledTimes(1);

    await advance(1);
    expect(apiFetch).toHaveBeenCalledTimes(2);
  });
});

it("useSync throws outside SyncProvider", async () => {
  // React logs the render error too.
  const error = jest.spyOn(console, "error").mockImplementation(() => {});

  await expect(renderHook(() => useSync())).rejects.toThrow(
    "useSync must be used inside SyncProvider",
  );
  error.mockRestore();
});
