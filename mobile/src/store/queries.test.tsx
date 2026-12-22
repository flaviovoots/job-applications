import {
  onlineManager,
  type QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { buildApplication } from "../../../shared/testData.js";
import { openNodeDb } from "../../test/nodeSqlite";
import type { Db } from "../db/adapter";
import { DatabaseProvider } from "../db/DatabaseProvider";
import { openDatabase } from "../db/expoSqlite";
import { migrate } from "../db/schema";
import { type NewOp, queueOps } from "./outbox";
import { addProblem } from "./problems";
import {
  makeQueryClient,
  readDetail,
  readList,
  refreshLocalData,
  useApplication,
  useApplicationList,
  useQueueCounts,
  useSyncProblems,
} from "./queries";
import { saveCopies } from "./serverCopies";

// A factory, since the real file loads expo-sqlite's native module.
jest.mock("../db/expoSqlite", () => ({ openDatabase: jest.fn() }));

const DELETED_AT = "2026-12-01T12:00:00.000Z";
const AT = "2026-12-20T09:00:00.000Z";

const toLisbon: NewOp = {
  v: 1,
  type: "set",
  appId: "app-1",
  occurredAt: AT,
  field: "location",
  from: null,
  to: "Lisbon",
};
const trash: NewOp = { v: 1, type: "trash", appId: "app-2", occurredAt: AT };
const create: NewOp = {
  v: 1,
  type: "create",
  appId: "new-1",
  occurredAt: AT,
  fields: {
    company: "Globex",
    role: "Analyst",
    status: "saved",
    appliedDate: null,
    jobUrl: null,
    location: null,
    salaryRange: null,
    workMode: null,
    nextStep: null,
    jobDescription: null,
    coverLetter: null,
  },
};

let db: Db;
let client: QueryClient;

beforeEach(async () => {
  db = openNodeDb();
  await migrate(db);
  jest.mocked(openDatabase).mockResolvedValue(db);
  client = makeQueryClient();
});

afterEach(() => {
  // Its timers would keep Jest running.
  client.clear();
  onlineManager.setOnline(true);
});

function wrapper({ children }: { children: ReactNode }) {
  return (
    <DatabaseProvider>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </DatabaseProvider>
  );
}

describe("readList", () => {
  it("gives the active copies, no applied date first, then the newest applied", async () => {
    await saveCopies(db, [
      buildApplication({ id: "older", appliedDate: "2026-11-10" }),
      buildApplication({ id: "newer", appliedDate: "2026-12-01" }),
      buildApplication({ id: "trashed", deletedAt: DELETED_AT }),
      buildApplication({ id: "not-applied", appliedDate: null }),
    ]);

    const list = await readList(db);

    expect(list.map((row) => row.id)).toEqual([
      "not-applied",
      "newer",
      "older",
    ]);
  });

  it("gives what the phone shows: waiting changes, and none waiting for Trash", async () => {
    await saveCopies(db, [
      buildApplication({ id: "app-1", appliedDate: "2026-11-10" }),
      buildApplication({ id: "app-2", appliedDate: "2026-11-11" }),
    ]);
    await queueOps(db, [toLisbon, trash, create]);

    const list = await readList(db);

    expect(list.map((row) => [row.id, row.location])).toEqual([
      ["new-1", null],
      ["app-1", "Lisbon"],
    ]);
  });
});

describe("readDetail", () => {
  it("gives the active copy", async () => {
    const application = buildApplication({ id: "app-1" });
    await saveCopies(db, [application]);

    expect(await readDetail(db, "app-1")).toEqual(application);
  });

  it("gives null for a copy in Trash or a missing one", async () => {
    await saveCopies(db, [
      buildApplication({ id: "trashed", deletedAt: DELETED_AT }),
    ]);

    expect(await readDetail(db, "trashed")).toBeNull();
    expect(await readDetail(db, "missing")).toBeNull();
  });

  it("gives a waiting edit, and null for one waiting for Trash", async () => {
    await saveCopies(db, [
      buildApplication({ id: "app-1" }),
      buildApplication({ id: "app-2" }),
    ]);
    await queueOps(db, [toLisbon, trash]);

    expect(await readDetail(db, "app-1")).toEqual(
      buildApplication({ id: "app-1", location: "Lisbon" }),
    );
    expect(await readDetail(db, "app-2")).toBeNull();
  });
});

describe("the hooks", () => {
  // By default, TanStack Query pauses its queries without a network.
  it("read the phone's copies offline", async () => {
    onlineManager.setOnline(false);
    const application = buildApplication({ id: "app-1" });
    await saveCopies(db, [application]);

    const { result } = await renderHook(
      () => ({ list: useApplicationList(), detail: useApplication("app-1") }),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.list.data).toEqual([application]);
      expect(result.current.detail.data).toEqual(application);
    });
  });

  it("read again once applications is invalidated, not before", async () => {
    await saveCopies(db, [buildApplication({ id: "app-1", role: "Engineer" })]);
    const { result, rerender } = await renderHook(
      ({ id }: { id: string }) => ({
        list: useApplicationList(),
        detail: useApplication(id),
      }),
      { wrapper, initialProps: { id: "app-1" } },
    );
    const roles = () => [
      result.current.list.data?.[0]?.role,
      result.current.detail.data?.role,
    ];
    await waitFor(() => expect(roles()).toEqual(["Engineer", "Engineer"]));
    await saveCopies(db, [buildApplication({ id: "app-1", role: "Manager" })]);

    // Away and back, as when the screen is left and opened again.
    await rerender({ id: "app-2" });
    await waitFor(() => expect(result.current.detail.data).toBeNull());
    const all = jest.spyOn(db, "all");
    await rerender({ id: "app-1" });
    expect(roles()).toEqual(["Engineer", "Engineer"]);
    expect(all).not.toHaveBeenCalled();

    await act(() => client.invalidateQueries({ queryKey: ["applications"] }));
    await waitFor(() => expect(roles()).toEqual(["Manager", "Manager"]));
  });

  it("give the changes waiting and the open problems, refreshed with the list and the details", async () => {
    await saveCopies(db, [
      buildApplication({ id: "app-1" }),
      buildApplication({ id: "app-2" }),
    ]);
    const { result } = await renderHook(
      () => ({
        list: useApplicationList(),
        detail: useApplication("app-1"),
        counts: useQueueCounts(),
        problems: useSyncProblems(),
      }),
      { wrapper },
    );
    await waitFor(() =>
      expect(result.current.counts.data).toEqual({ waiting: 0, problems: 0 }),
    );
    expect(result.current.list.data).toHaveLength(2);
    expect(result.current.problems.data).toEqual([]);

    // A screen's change, then a refused one stored by a sync.
    await queueOps(db, [toLisbon, trash]);
    await addProblem(db, {
      op: { ...create, seq: 1 },
      outcome: "rejected",
      message: "Company: Required",
      application: "Globex – Analyst",
      at: AT,
    });
    await act(() => refreshLocalData(client));

    await waitFor(() => {
      expect(result.current.counts.data).toEqual({ waiting: 2, problems: 1 });
      expect(result.current.problems.data).toMatchObject([
        { application: "Globex – Analyst", message: "Company: Required" },
      ]);
      expect(result.current.list.data?.map((row) => row.id)).toEqual(["app-1"]);
      expect(result.current.detail.data?.location).toBe("Lisbon");
    });
  });

  it("give a failed read's error at once, without retrying", async () => {
    const all = jest.fn().mockRejectedValue(new Error("disk I/O error"));
    jest.mocked(openDatabase).mockResolvedValue({ ...db, all });

    const { result } = await renderHook(() => useApplicationList(), {
      wrapper,
    });

    await waitFor(() =>
      expect(result.current.error).toEqual(new Error("disk I/O error")),
    );
    expect(all).toHaveBeenCalledTimes(1);
  });
});
