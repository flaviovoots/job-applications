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
import { Linking, Text } from "react-native";

import type { Conflict } from "../../../shared/api.js";
import { displayDay, formatTime, todayLocal } from "../../../shared/dates.js";
import type { SyncApplication } from "../../../shared/sync.js";
import { buildApplication } from "../../../shared/testData.js";
import { openNodeDb } from "../../test/nodeSqlite";
import Detail from "../app/applications/[id]/index";
import type { Db } from "../db/adapter";
import { DatabaseProvider } from "../db/DatabaseProvider";
import { openDatabase } from "../db/expoSqlite";
import { migrate } from "../db/schema";
import { listOps } from "../store/outbox";
import { makeQueryClient, refreshLocalData } from "../store/queries";
import { saveCopies } from "../store/serverCopies";
import { useSync } from "../sync/SyncProvider";

// Factories, since the real files load native modules, which throw on import
// outside a build that has them.
jest.mock("@react-native-community/datetimepicker", () => ({
  DateTimePickerAndroid: { open: jest.fn() },
}));
jest.mock("../db/expoSqlite", () => ({ openDatabase: jest.fn() }));
jest.mock("../sync/SyncProvider", () => ({ useSync: jest.fn() }));

const NOT_SAVED = "Couldn't save on this phone. Try again.";

let db: Db;
let client: QueryClient;
let syncNow: jest.Mock<Promise<void>, []>;
let syncSoon: jest.Mock<void, []>;

beforeEach(async () => {
  jest.resetAllMocks();
  db = openNodeDb();
  await migrate(db);
  jest.mocked(openDatabase).mockResolvedValue(db);
  client = makeQueryClient();
  syncNow = jest.fn();
  syncSoon = jest.fn();
  jest.mocked(useSync).mockReturnValue({
    state: {
      running: false,
      slow: false,
      lastResult: "offline",
      lastSyncAt: null,
    },
    syncNow,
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

async function renderDetail() {
  await renderRouter(
    {
      _layout: () => <Stack />,
      index: () => <Text>List screen</Text>,
      "applications/[id]/index": Detail,
      "applications/[id]/edit": () => <Text>Edit screen</Text>,
    },
    { initialUrl: "/applications/app-1", wrapper },
  );
}

// The detail of an application that the phone has, once it shows.
async function renderApplication(overrides: Partial<SyncApplication> = {}) {
  await saveCopies(db, [
    buildApplication({ id: "app-1", ...overrides }),
    buildApplication({ id: "app-2", company: "Globex" }),
  ]);
  await renderDetail();
  await screen.findByText("Acme");
}

function page() {
  return screen.getByTestId("application");
}

// Every text under the sync bar, in order, from `first` on.
function textsFrom(first: string): string[] {
  const texts = within(page())
    .getAllByText(/./)
    .map((text) => text.props.children as string);
  return texts.slice(texts.indexOf(first));
}

it("shows the company, the role and the fields in the web's order", async () => {
  await renderApplication({
    status: "applied",
    appliedDate: "2026-11-10",
    jobUrl: "https://example.com/job",
    location: "Lisbon",
    salaryRange: "€50k",
    workMode: "onsite",
    nextStep: "Call on Tuesday",
    jobDescription: "Skills:\n• A\n• B",
    coverLetter: "Dear Acme,\n\nHello.",
  });

  const texts = textsFrom("Acme");
  expect(texts.slice(0, texts.indexOf("Change status"))).toEqual(
    [
      ["Acme", "Engineer"],
      ["Status", "Applied"],
      ["Applied date", "Nov 10, 2026"],
      ["Job URL", "https://example.com/job"],
      ["Location", "Lisbon"],
      ["Salary range", "€50k"],
      ["Work mode", "On-site"],
      ["Next step", "Call on Tuesday"],
      ["Job description", "Skills:\n• A\n• B"],
      ["Cover letter", "Dear Acme,\n\nHello."],
    ].flat(),
  );
  expect(screen.getByRole("header", { name: "Acme" })).toBeOnTheScreen();
});

it("shows Not set for each empty field", async () => {
  await renderApplication();

  const texts = textsFrom("Status");
  expect(texts.slice(0, texts.indexOf("Change status"))).toEqual(
    [
      ["Status", "Saved"],
      ["Applied date", "Not set"],
      ["Job URL", "Not set"],
      ["Location", "Not set"],
      ["Salary range", "Not set"],
      ["Work mode", "Not set"],
      ["Next step", "Not set"],
      ["Job description", "Not set"],
      ["Cover letter", "Not set"],
    ].flat(),
  );
  // No job URL.
  expect(screen.getAllByRole("link")).toEqual([
    screen.getByRole("link", { name: "Edit" }),
  ]);
});

it("opens the job URL in the browser when tapped", async () => {
  await renderApplication({ jobUrl: "https://example.com/job?id=1#apply" });

  await fireEvent.press(screen.getByRole("link", { name: /^https/ }));

  expect(Linking.openURL).toHaveBeenCalledTimes(1);
  expect(Linking.openURL).toHaveBeenCalledWith(
    "https://example.com/job?id=1#apply",
  );
});

it("shows the timeline, oldest first, each entry with its badge and time", async () => {
  const saved = "2026-11-10T14:00:00.000Z";
  const applied = "2026-11-15T04:30:00.000Z";
  const interviewing = "2026-11-20T15:00:00.000Z";
  await renderApplication({
    status: "interviewing",
    // Out of order, as the data may hold it.
    statusHistory: [
      { status: "interviewing", changedAt: interviewing },
      { status: "saved", changedAt: saved },
      { status: "applied", changedAt: applied },
    ],
  });

  const texts = textsFrom("Timeline");
  expect(texts.slice(0, texts.indexOf("Notes"))).toEqual(
    [
      ["Timeline"],
      ["Saved", formatTime(saved)],
      ["Applied", formatTime(applied)],
      ["Interviewing", formatTime(interviewing)],
    ].flat(),
  );
  // The Status field's badge, the quick status's choice, the timeline's badge.
  const [status, , entry] = screen.getAllByText("Interviewing");
  for (const badge of [status, entry]) {
    expect(badge).toHaveStyle({ backgroundColor: "#fef3c6" });
  }
});

it("shows the notes last, newest first, and marks only the edited one", async () => {
  const newer = "2026-11-12T14:00:00.000Z";
  const older = "2026-11-11T14:00:00.000Z";
  await renderApplication({
    // The server's order.
    notes: [
      { id: "note-2", body: "Second call\nwent well", createdAt: newer },
      {
        id: "note-1",
        body: "Called the recruiter",
        createdAt: older,
        editedAt: "2026-11-13T14:00:00.000Z",
      },
    ],
  });

  expect(textsFrom("Notes")).toEqual(
    [
      ["Notes"],
      ["Second call\nwent well", formatTime(newer)],
      ["Called the recruiter", formatTime(older), "edited"],
    ].flat(),
  );
});

it("says No notes yet. when there are none", async () => {
  await renderApplication({ notes: [] });

  expect(textsFrom("Notes")).toEqual(["Notes", "No notes yet."]);
});

describe("with nothing to show", () => {
  it.each<[string, SyncApplication[]]>([
    ["the phone has no copy", []],
    [
      "the application is in Trash",
      [buildApplication({ deletedAt: "2026-12-01T12:00:00.000Z" })],
    ],
  ])("says Application not found. when %s", async (_when, copies) => {
    await saveCopies(db, copies);

    await renderDetail();

    expect(await screen.findByText("Application not found.")).toBeOnTheScreen();
    expect(textsFrom("Application not found.")).toHaveLength(1);
  });

  it("says so when the phone's copy can't be read", async () => {
    const all = jest.fn().mockRejectedValue(new Error("disk I/O error"));
    jest.mocked(openDatabase).mockResolvedValue({ ...db, all });

    await renderDetail();

    expect(
      await screen.findByText("Couldn't read the application."),
    ).toBeOnTheScreen();
  });
});

it("shows the sync bar, and syncs on pulling down", async () => {
  let end!: () => void;
  syncNow.mockReturnValue(
    new Promise((resolve) => {
      end = resolve;
    }),
  );
  const spinning = () => page().props.refreshControl.props.refreshing;
  await renderApplication();
  expect(screen.getByText("Offline · not synced yet")).toBeOnTheScreen();
  expect(spinning()).toBe(false);

  await userEvent.pullToRefresh(page());

  expect(syncNow).toHaveBeenCalledTimes(1);
  expect(spinning()).toBe(true);

  await act(async () => end());

  expect(spinning()).toBe(false);
});

// Stores what a sync brings, and has the page read it.
async function sync(overrides: Partial<SyncApplication>) {
  await act(async () => {
    await saveCopies(db, [buildApplication({ id: "app-1", ...overrides })]);
    await refreshLocalData(client);
  });
}

function failToQueue() {
  jest.spyOn(db, "transaction").mockRejectedValue(new Error("disk I/O error"));
}

async function press(name: string) {
  await fireEvent.press(screen.getByRole("button", { name }));
}

const op = { v: 1, appId: "app-1", occurredAt: expect.any(String) };

describe("the quick status", () => {
  function choice(name: string) {
    return screen.getByRole("radio", { name });
  }

  function saveButton() {
    return screen.getByRole("button", { name: "Save status" });
  }

  it("starts from the stored status and date, with nothing to save", async () => {
    await renderApplication({ status: "applied", appliedDate: "2026-11-10" });

    expect(choice("Applied")).toBeChecked();
    expect(
      screen.getByRole("button", { name: "Applied date: Nov 10, 2026" }),
    ).toBeOnTheScreen();
    expect(saveButton()).toBeDisabled();
  });

  it("can be saved only while it differs from what's stored", async () => {
    await renderApplication({ status: "saved" });

    await fireEvent.press(choice("Rejected"));
    expect(saveButton()).toBeEnabled();

    await fireEvent.press(choice("Saved"));
    expect(saveButton()).toBeDisabled();
  });

  it("fills in today for Applied, queues both changes and shows them", async () => {
    await renderApplication({ status: "saved" });

    await fireEvent.press(choice("Applied"));
    await press("Save status");

    await waitFor(() =>
      expect(textsFrom("Status").slice(0, 4)).toEqual([
        "Status",
        "Applied",
        "Applied date",
        displayDay(todayLocal()),
      ]),
    );
    expect(choice("Applied")).toBeChecked();
    expect(saveButton()).toBeDisabled();
    expect(await listOps(db)).toEqual([
      { ...op, seq: 1, type: "status", to: "applied" },
      {
        ...op,
        seq: 2,
        type: "set",
        field: "appliedDate",
        from: null,
        to: todayLocal(),
      },
    ]);
    expect(syncSoon).toHaveBeenCalledTimes(1);
  });

  it("starts again when the stored status changes, and only then", async () => {
    await renderApplication({ status: "saved" });
    await fireEvent.press(choice("Applied"));

    await sync({ status: "saved", location: "Lisbon" });
    expect(await screen.findByText("Lisbon")).toBeOnTheScreen();
    expect(choice("Applied")).toBeChecked();

    await sync({ status: "offer" });
    await waitFor(() => expect(choice("Offer")).toBeChecked());
    expect(saveButton()).toBeDisabled();
  });

  // A sync that is writing makes the save wait for it.
  it("keeps a choice made while a save is still being written", async () => {
    await renderApplication({ status: "saved" });
    const transaction = db.transaction.bind(db);
    let write = () => {};
    const turn = new Promise<void>((resolve) => (write = resolve));
    jest.spyOn(db, "transaction").mockImplementation(async (fn) => {
      await turn;
      return transaction(fn);
    });

    await fireEvent.press(choice("Offer"));
    await press("Save status");
    await fireEvent.press(choice("Rejected"));
    await act(async () => write());
    await waitFor(() =>
      expect(textsFrom("Status").slice(0, 2)).toEqual(["Status", "Offer"]),
    );

    expect(choice("Rejected")).toBeChecked();
    expect(saveButton()).toBeEnabled();

    await press("Save status");

    await waitFor(() =>
      expect(textsFrom("Status").slice(0, 2)).toEqual(["Status", "Rejected"]),
    );
    expect(saveButton()).toBeDisabled();
    expect(await listOps(db)).toEqual([
      { ...op, seq: 1, type: "status", to: "offer" },
      { ...op, seq: 2, type: "status", to: "rejected" },
    ]);
  });

  it("says so when the queue can't be written, and keeps the choice", async () => {
    await renderApplication({ status: "saved" });
    failToQueue();

    await fireEvent.press(choice("Offer"));
    await press("Save status");

    expect(await screen.findByText(NOT_SAVED)).toBeOnTheScreen();
    expect(choice("Offer")).toBeChecked();
    expect(saveButton()).toBeEnabled();
  });
});

it("opens the form from Edit", async () => {
  await renderApplication();

  await fireEvent.press(screen.getByRole("link", { name: "Edit" }));

  expect(screen).toHavePathname("/applications/app-1/edit");
});

describe("Move to Trash", () => {
  it("queues the move and goes back to the list", async () => {
    await renderApplication();

    await press("Move to Trash");

    await waitFor(() => expect(screen).toHavePathname("/"));
    expect(await listOps(db)).toEqual([{ ...op, seq: 1, type: "trash" }]);
    expect(syncSoon).toHaveBeenCalledTimes(1);
  });

  // The page reads that the application is gone before it closes.
  it("keeps showing the application until the page has gone", async () => {
    await renderApplication();
    // The sync bar's counts, read again with the page, hold it open.
    const { all } = db;
    jest
      .spyOn(db, "all")
      .mockImplementation((sql, params) =>
        sql.includes("sync_problems")
          ? new Promise(() => {})
          : all(sql, params),
      );

    await press("Move to Trash");
    await waitFor(() =>
      expect(client.getQueryData(["applications", "app-1"])).toBeNull(),
    );
    // TanStack tells React a moment later; renderRouter's timers are fake.
    await act(async () => jest.advanceTimersByTime(10));

    expect(screen).toHavePathname("/applications/app-1");
    expect(screen.getByText("Acme")).toBeOnTheScreen();
    expect(screen.queryByText("Application not found.")).not.toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Move to Trash" }),
    ).toBeDisabled();
  });

  it("says so when the queue can't be written, and stays", async () => {
    await renderApplication();
    failToQueue();

    await press("Move to Trash");

    expect(await screen.findByText(NOT_SAVED)).toBeOnTheScreen();
    expect(screen).toHavePathname("/applications/app-1");
    expect(screen.getByRole("button", { name: "Move to Trash" })).toBeEnabled();
  });
});

describe("a conflict's notice", () => {
  function buildConflict(overrides: Partial<Conflict> = {}): Conflict {
    return {
      id: "conflict-1",
      field: "location",
      kept: "Remote",
      other: "Lisbon",
      at: "2026-12-20T09:00:00.000Z",
      ...overrides,
    };
  }

  it.each<[Conflict["field"], string | null, string, string]>([
    [
      "location",
      "Lisbon",
      "Location was also changed elsewhere to Lisbon.",
      "Use Lisbon",
    ],
    [
      "appliedDate",
      "2026-11-12",
      "Applied date was also changed elsewhere to Nov 12, 2026.",
      "Use Nov 12, 2026",
    ],
    [
      "workMode",
      "onsite",
      "Work mode was also changed elsewhere to On-site.",
      "Use On-site",
    ],
    ["location", null, "Location was also cleared elsewhere.", "Clear it"],
    [
      "coverLetter",
      null,
      "Cover letter was also cleared elsewhere.",
      "Clear it",
    ],
  ])("names the other value: %s, %p", async (field, other, text, use) => {
    await renderApplication({ conflicts: [buildConflict({ field, other })] });

    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: use })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Dismiss" })).toBeOnTheScreen();
  });

  it.each<[Conflict["field"], string]>([
    ["nextStep", "Next step"],
    ["jobDescription", "Job description"],
    ["coverLetter", "Cover letter"],
  ])("shows the other text of %s below it, to copy", async (field, label) => {
    await renderApplication({
      conflicts: [buildConflict({ field, other: "Call on\nTuesday" })],
    });

    const texts = textsFrom(`${label} was also changed elsewhere to:`);
    expect(texts.slice(1, 4)).toEqual([
      "Call on\nTuesday",
      "Use that text",
      "Dismiss",
    ]);
    expect(screen.getByText("Call on\nTuesday").props.selectable).toBe(true);
  });

  it("shows above the fields, one per conflict", async () => {
    await renderApplication({
      conflicts: [
        buildConflict(),
        buildConflict({
          id: "conflict-2",
          field: "salaryRange",
          other: "€50k",
        }),
      ],
    });

    const texts = textsFrom("Engineer");
    expect(texts.slice(1, texts.indexOf("Status"))).toEqual([
      "Location was also changed elsewhere to Lisbon.",
      "Use Lisbon",
      "Dismiss",
      "Salary range was also changed elsewhere to €50k.",
      "Use €50k",
      "Dismiss",
    ]);
  });

  it("queues the other value on Use, shows it, and goes", async () => {
    await renderApplication({
      location: "Remote",
      conflicts: [buildConflict()],
    });

    await press("Use Lisbon");

    await waitFor(() =>
      expect(screen.queryByText(/changed elsewhere/)).not.toBeOnTheScreen(),
    );
    expect(screen.getByText("Lisbon")).toBeOnTheScreen();
    expect(await listOps(db)).toEqual([
      {
        ...op,
        seq: 1,
        type: "set",
        field: "location",
        from: "Remote",
        to: "Lisbon",
      },
      { ...op, seq: 2, type: "dismissConflict", conflictId: "conflict-1" },
    ]);
    expect(syncSoon).toHaveBeenCalledTimes(1);
  });

  it("goes on Dismiss, and the phone's value stays", async () => {
    await renderApplication({
      location: "Remote",
      conflicts: [buildConflict()],
    });

    await press("Dismiss");

    await waitFor(() =>
      expect(screen.queryByText(/changed elsewhere/)).not.toBeOnTheScreen(),
    );
    expect(textsFrom("Location")[1]).toBe("Remote");
    expect(await listOps(db)).toEqual([
      { ...op, seq: 1, type: "dismissConflict", conflictId: "conflict-1" },
    ]);
  });

  it("says so when the queue can't be written, and stays", async () => {
    await renderApplication({ conflicts: [buildConflict()] });
    failToQueue();

    await press("Dismiss");

    expect(await screen.findByText(NOT_SAVED)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Use Lisbon" })).toBeEnabled();
  });
});
