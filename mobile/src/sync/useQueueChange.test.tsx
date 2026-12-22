import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { buildApplication } from "../../../shared/testData.js";
import { openNodeDb } from "../../test/nodeSqlite";
import type { Db } from "../db/adapter";
import { DatabaseProvider } from "../db/DatabaseProvider";
import { openDatabase } from "../db/expoSqlite";
import { migrate } from "../db/schema";
import { listOps, type NewOp } from "../store/outbox";
import {
  makeQueryClient,
  useApplication,
  useQueueCounts,
} from "../store/queries";
import { saveCopies } from "../store/serverCopies";
import { useSync } from "./SyncProvider";
import { useQueueChange } from "./useQueueChange";

// Factories, since the real files load native modules.
jest.mock("../db/expoSqlite", () => ({ openDatabase: jest.fn() }));
jest.mock("./SyncProvider", () => ({ useSync: jest.fn() }));

const toLisbon: NewOp = {
  v: 1,
  type: "set",
  appId: "app-1",
  occurredAt: "2026-12-20T09:00:00.000Z",
  field: "location",
  from: null,
  to: "Lisbon",
};

let db: Db;
let client: QueryClient;
let syncSoon: jest.Mock<void, []>;

beforeEach(async () => {
  db = openNodeDb();
  await migrate(db);
  await saveCopies(db, [buildApplication({ id: "app-1" })]);
  jest.mocked(openDatabase).mockResolvedValue(db);
  client = makeQueryClient();
  syncSoon = jest.fn();
  jest.mocked(useSync).mockReturnValue({
    state: { running: false, slow: false, lastResult: null, lastSyncAt: null },
    syncNow: jest.fn(),
    syncSoon,
  });
});

afterEach(() => {
  // Its timers would keep Jest running.
  client.clear();
});

function wrapper({ children }: { children: ReactNode }) {
  return (
    <DatabaseProvider>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </DatabaseProvider>
  );
}

// The hook beside what a screen shows.
async function renderScreen() {
  const hook = await renderHook(
    () => ({
      queueChange: useQueueChange(),
      location: useApplication("app-1").data?.location,
      waiting: useQueueCounts().data?.waiting,
    }),
    { wrapper },
  );
  await waitFor(() =>
    expect(hook.result.current).toMatchObject({ location: null, waiting: 0 }),
  );
  return hook;
}

it("queues the operations, shows them and asks for a sync", async () => {
  const { result } = await renderScreen();

  await act(() => result.current.queueChange([toLisbon]));

  expect(await listOps(db)).toEqual([{ ...toLisbon, seq: 1 }]);
  await waitFor(() =>
    expect(result.current).toMatchObject({ location: "Lisbon", waiting: 1 }),
  );
  expect(syncSoon).toHaveBeenCalledTimes(1);
});

// The form then says so, and keeps what was typed.
it("rejects, without a sync, when the queue can't be written", async () => {
  const { result } = await renderScreen();
  jest.spyOn(db, "transaction").mockRejectedValue(new Error("disk I/O error"));

  await expect(result.current.queueChange([toLisbon])).rejects.toThrow(
    "disk I/O error",
  );

  expect(syncSoon).not.toHaveBeenCalled();
});
