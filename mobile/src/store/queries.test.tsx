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
import {
  makeQueryClient,
  readDetail,
  readList,
  useApplication,
  useApplicationList,
} from "./queries";
import { saveCopies } from "./serverCopies";

// A factory, since the real file loads expo-sqlite's native module.
jest.mock("../db/expoSqlite", () => ({ openDatabase: jest.fn() }));

const DELETED_AT = "2026-12-01T12:00:00.000Z";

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
