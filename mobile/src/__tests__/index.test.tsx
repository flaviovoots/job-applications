import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { userEvent } from "@testing-library/react-native";
import { Stack } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import type { ReactNode } from "react";
import { Text } from "react-native";

import { buildApplication } from "../../../shared/testData.js";
import { openNodeDb } from "../../test/nodeSqlite";
import Index from "../app/index";
import { useAuth } from "../auth/AuthProvider";
import { confirmErase } from "../auth/confirmErase";
import type { Db } from "../db/adapter";
import { DatabaseProvider } from "../db/DatabaseProvider";
import { openDatabase } from "../db/expoSqlite";
import { migrate } from "../db/schema";
import { queueOps } from "../store/outbox";
import { addProblem } from "../store/problems";
import { makeQueryClient } from "../store/queries";
import { saveCopies } from "../store/serverCopies";
import type { SyncState } from "../sync/scheduler";
import { useSync } from "../sync/SyncProvider";

// Factories, since the real files load native modules, which throw on import
// outside a build that has them.
jest.mock("../auth/AuthProvider", () => ({ useAuth: jest.fn() }));
jest.mock("../auth/confirmErase");
jest.mock("../db/expoSqlite", () => ({ openDatabase: jest.fn() }));
jest.mock("../sync/SyncProvider", () => ({ useSync: jest.fn() }));
// Always the same function, so a test can see when the screen marks itself
// interactive.
const mockMarkInteractive = jest.fn();
jest.mock("expo-observe", () => ({
  useObserve: () => ({ markInteractive: mockMarkInteractive }),
}));

const APPLICATIONS = [
  buildApplication({
    id: "older",
    company: "Globex",
    role: "Designer",
    status: "applied",
    appliedDate: "2026-10-01",
  }),
  buildApplication({ id: "none", company: "Acme", role: "Engineer" }),
  buildApplication({
    id: "trashed",
    company: "Umbrella",
    deletedAt: "2026-12-01T12:00:00.000Z",
  }),
  buildApplication({
    id: "newer",
    company: "Initech",
    role: "Analyst",
    status: "no_response",
    appliedDate: "2026-11-10",
  }),
];
const SYNCED_AT = "2026-12-15T12:00:00.000Z";

let db: Db;
let client: QueryClient;
let signOut: jest.Mock<Promise<void>, []>;
let syncNow: jest.Mock<Promise<void>, []>;

beforeEach(async () => {
  jest.resetAllMocks();
  db = openNodeDb();
  await migrate(db);
  jest.mocked(openDatabase).mockResolvedValue(db);
  client = makeQueryClient();

  signOut = jest.fn();
  jest.mocked(useAuth).mockReturnValue({
    state: { kind: "signedIn", email: "a@example.com" },
    signIn: jest.fn(),
    signOut,
    expire: jest.fn(),
  });
  syncNow = jest.fn();
  setSync({ lastResult: "synced", lastSyncAt: SYNCED_AT });
});

afterEach(() => {
  // Its timers would keep Jest running.
  client.clear();
});

function setSync(state: Partial<SyncState>): void {
  jest.mocked(useSync).mockReturnValue({
    state: {
      running: false,
      slow: false,
      lastResult: null,
      lastSyncAt: null,
      ...state,
    },
    syncNow,
    syncSoon: jest.fn(),
  });
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <DatabaseProvider>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </DatabaseProvider>
  );
}

async function renderIndex() {
  await renderRouter(
    {
      _layout: () => <Stack />,
      index: Index,
      new: () => <Text>New screen</Text>,
      "applications/[id]/index": () => <Text>Detail screen</Text>,
      "runtime-check": () => <Text>Runtime check screen</Text>,
    },
    { initialUrl: "/", wrapper },
  );
}

// The screen once it has read the list.
async function renderList() {
  await renderIndex();
  await waitFor(() => expect(mockMarkInteractive).toHaveBeenCalled());
}

function list() {
  return screen.getByTestId("applications");
}

// The rows' links; the last link is the footer's.
function rows() {
  return within(list()).getAllByRole("link").slice(0, -1);
}

// A promise answered when the test says.
function pending<T>(): [Promise<T>, (value: T) => Promise<void>] {
  let answer!: (value: T) => void;
  const promise = new Promise<T>((resolve) => {
    answer = resolve;
  });
  return [promise, (value) => act(async () => answer(value))];
}

describe("the rows", () => {
  beforeEach(() => saveCopies(db, APPLICATIONS));

  it("show the active applications in the default order, with company, role and badge", async () => {
    await renderList();

    const texts = rows().map((row) =>
      within(row)
        .getAllByText(/./)
        .map((text) => text.props.children),
    );
    expect(texts).toEqual([
      ["Acme", "Engineer", "Saved"],
      ["Initech", "Analyst", "No response"],
      ["Globex", "Designer", "Applied"],
    ]);
    expect(screen.getByText("No response")).toHaveStyle({
      backgroundColor: "#f3e8ff",
    });
  });

  it("open the application's detail when tapped", async () => {
    await renderList();

    await fireEvent.press(rows()[1]);

    expect(screen).toHavePathname("/applications/newer");
    expect(screen.getByText("Detail screen")).toBeOnTheScreen();
  });

  // Opened offline, or before the server answers.
  it("show before any sync ends", async () => {
    setSync({ running: true });

    await renderList();

    expect(screen.getByText("Acme")).toBeOnTheScreen();
    expect(screen.queryByText("Loading applications…")).not.toBeOnTheScreen();
  });
});

describe("with no rows", () => {
  it.each<[string, string, Partial<SyncState>]>([
    ["Loading applications…", "the first sync is about to start", {}],
    ["Loading applications…", "the first sync runs", { running: true }],
    [
      "No applications yet.",
      "the first sync has ended",
      { lastResult: "synced", lastSyncAt: SYNCED_AT },
    ],
    [
      "No applications yet.",
      "the first sync has ended offline",
      { lastResult: "offline" },
    ],
    [
      "No applications yet.",
      "a sync worked before the app was opened",
      { running: true, lastSyncAt: SYNCED_AT },
    ],
  ])("says %s when %s", async (text, _when, state) => {
    setSync(state);

    await renderList();

    expect(screen.getByText(text)).toBeOnTheScreen();
  });

  it("says so when the phone's copies can't be read", async () => {
    const all = jest.fn().mockRejectedValue(new Error("disk I/O error"));
    jest.mocked(openDatabase).mockResolvedValue({ ...db, all });

    await renderIndex();

    expect(
      await screen.findByText("Couldn't read the applications."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Loading applications…")).not.toBeOnTheScreen();
  });
});

describe("the sync", () => {
  function spinning(): boolean {
    return list().props.refreshControl.props.refreshing;
  }

  it("shows in the bar above the list", async () => {
    setSync({ lastResult: "offline" });

    await renderList();

    expect(screen.getByText("Offline · not synced yet")).toBeOnTheScreen();
    expect(
      within(list()).queryByText("Offline · not synced yet"),
    ).not.toBeOnTheScreen();
  });

  it("runs on pulling down, with the spinner until it ends", async () => {
    const [sync, end] = pending<void>();
    syncNow.mockReturnValue(sync);
    await renderList();
    expect(spinning()).toBe(false);

    await userEvent.pullToRefresh(list());

    expect(syncNow).toHaveBeenCalledTimes(1);
    expect(spinning()).toBe(true);

    await end();

    expect(spinning()).toBe(false);
  });

  it("shows no spinner when nobody pulled", async () => {
    setSync({ running: true, lastSyncAt: SYNCED_AT });

    await renderList();

    expect(spinning()).toBe(false);
  });
});

it("opens the form from New in the header", async () => {
  await renderList();

  await fireEvent.press(screen.getByRole("link", { name: "New" }));

  expect(screen).toHavePathname("/new");
});

it("ends with the account's email and Runtime check", async () => {
  await saveCopies(db, APPLICATIONS);
  await renderList();
  const footer = within(list());

  expect(footer.getByText("Signed in as a@example.com")).toBeOnTheScreen();
  await fireEvent.press(footer.getByText("Runtime check"));
  expect(screen).toHavePathname("/runtime-check");
});

describe("Sign out", () => {
  const trash = {
    v: 1,
    type: "trash",
    appId: "older",
    occurredAt: "2026-12-20T09:00:00.000Z",
  } as const;

  function button() {
    return within(list()).getByRole("button", { name: "Sign out" });
  }

  it("asks nothing when every change was sent", async () => {
    await saveCopies(db, APPLICATIONS);
    await renderList();

    await fireEvent.press(button());

    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect(confirmErase).not.toHaveBeenCalled();
  });

  it("asks first when changes wait, and does nothing on a no", async () => {
    await queueOps(db, [trash]);
    const [answered, answer] = pending<boolean>();
    jest.mocked(confirmErase).mockReturnValue(answered);
    await renderList();

    await fireEvent.press(button());

    await waitFor(() =>
      expect(confirmErase).toHaveBeenCalledWith(
        expect.objectContaining({ waiting: 1, problems: 0 }),
      ),
    );
    expect(button()).toBeDisabled();

    await answer(false);

    expect(button()).toBeEnabled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("asks when only Sync problems are open, and signs out on a yes", async () => {
    await addProblem(db, {
      op: { ...trash, seq: 1 },
      outcome: "notFound",
      message: "It was deleted forever on another device.",
      application: "Globex – Designer",
      at: "2026-12-20T10:00:00.000Z",
    });
    jest.mocked(confirmErase).mockResolvedValue(true);
    await renderList();

    await fireEvent.press(button());

    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect(confirmErase).toHaveBeenCalledWith(
      expect.objectContaining({ waiting: 0, problems: 1 }),
    );
  });

  // Otherwise a broken database would leave no way out.
  it("signs out without asking when the changes can't be counted", async () => {
    await renderList();
    jest.spyOn(db, "all").mockRejectedValue(new Error("disk I/O error"));

    await fireEvent.press(button());

    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect(confirmErase).not.toHaveBeenCalled();
  });
});

it("marks itself interactive once the list is read, not before", async () => {
  const [read, answer] = pending<never[]>();
  const all = jest.fn().mockReturnValue(read);
  jest.mocked(openDatabase).mockResolvedValue({ ...db, all });
  await renderIndex();
  await waitFor(() => expect(all).toHaveBeenCalled());

  expect(mockMarkInteractive).not.toHaveBeenCalled();

  await answer([]);

  await waitFor(() => expect(mockMarkInteractive).toHaveBeenCalled());
});
