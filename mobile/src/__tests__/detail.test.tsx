import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { userEvent } from "@testing-library/react-native";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  within,
} from "expo-router/testing-library";
import type { ReactNode } from "react";
import { Linking } from "react-native";

import { formatTime } from "../../../shared/dates.js";
import type { SyncApplication } from "../../../shared/sync.js";
import { buildApplication } from "../../../shared/testData.js";
import { openNodeDb } from "../../test/nodeSqlite";
import Detail from "../app/applications/[id]/index";
import type { Db } from "../db/adapter";
import { DatabaseProvider } from "../db/DatabaseProvider";
import { openDatabase } from "../db/expoSqlite";
import { migrate } from "../db/schema";
import { makeQueryClient } from "../store/queries";
import { saveCopies } from "../store/serverCopies";
import { useSync } from "../sync/SyncProvider";

// Factories, since the real files load native modules, which throw on import
// outside a build that has them.
jest.mock("../db/expoSqlite", () => ({ openDatabase: jest.fn() }));
jest.mock("../sync/SyncProvider", () => ({ useSync: jest.fn() }));

let db: Db;
let client: QueryClient;
let syncNow: jest.Mock<Promise<void>, []>;

beforeEach(async () => {
  jest.resetAllMocks();
  db = openNodeDb();
  await migrate(db);
  jest.mocked(openDatabase).mockResolvedValue(db);
  client = makeQueryClient();
  syncNow = jest.fn();
  jest.mocked(useSync).mockReturnValue({
    state: {
      running: false,
      slow: false,
      lastResult: "offline",
      lastSyncAt: null,
    },
    syncNow,
    syncSoon: jest.fn(),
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
    { "applications/[id]/index": Detail },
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
  expect(texts.slice(0, texts.indexOf("Timeline"))).toEqual(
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
  expect(texts.slice(0, texts.indexOf("Timeline"))).toEqual(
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
  expect(screen.queryByRole("link")).not.toBeOnTheScreen();
});

it("opens the job URL in the browser when tapped", async () => {
  await renderApplication({ jobUrl: "https://example.com/job?id=1#apply" });

  await fireEvent.press(screen.getByRole("link"));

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
  // The Status field's badge, then the timeline's.
  for (const badge of screen.getAllByText("Interviewing")) {
    expect(badge).toHaveStyle({ backgroundColor: "#fef3c6" });
  }
  expect(screen.getAllByText("Interviewing")).toHaveLength(2);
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
