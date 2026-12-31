import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  renderRouter,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import type { ReactNode } from "react";

import type { Op } from "../../../shared/sync.js";
import { openNodeDb } from "../../test/nodeSqlite";
import SyncProblems from "../app/sync-problems";
import type { Db } from "../db/adapter";
import { DatabaseProvider } from "../db/DatabaseProvider";
import { openDatabase } from "../db/expoSqlite";
import { migrate } from "../db/schema";
import type { NewOp } from "../store/outbox";
import { addProblem, listProblems, type NewProblem } from "../store/problems";
import { makeQueryClient } from "../store/queries";

// Factories, since the real files load native modules, which throw on import
// outside a build that has them.
jest.mock("../db/expoSqlite", () => ({ openDatabase: jest.fn() }));
jest.mock("../sync/SyncProvider", () => ({}));

const DELETED = "It was deleted forever on another device.";

let db: Db;
let client: QueryClient;

beforeEach(async () => {
  jest.resetAllMocks();
  db = openNodeDb();
  await migrate(db);
  jest.mocked(openDatabase).mockResolvedValue(db);
  client = makeQueryClient();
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

// An operation with what all of them carry.
type Change = NewOp extends infer T
  ? T extends unknown
    ? Omit<T, "v" | "appId" | "occurredAt">
    : never
  : never;

function store(change: Change, overrides: Partial<NewProblem> = {}) {
  const op = {
    v: 1,
    seq: 1,
    appId: "app-1",
    occurredAt: "2026-12-20T09:00:00.000Z",
    ...change,
  } as Op;
  return addProblem(db, {
    op,
    outcome: "notFound",
    message: DELETED,
    application: "Acme – Engineer",
    at: "2026-12-20T10:00:00.000Z",
    ...overrides,
  });
}

const nextStep: Change = {
  type: "set",
  field: "nextStep",
  from: null,
  to: "Call on\nTuesday",
};

async function renderProblems() {
  await renderRouter(
    { "sync-problems": SyncProblems },
    { initialUrl: "/sync-problems", wrapper },
  );
}

// The texts of each problem, in order.
async function problems(): Promise<string[][]> {
  const found = await screen.findAllByTestId("sync-problem");
  return found.map((problem) =>
    within(problem)
      .getAllByText(/./)
      .map((text) => text.props.children as string),
  );
}

it("shows each refused change, the newest first", async () => {
  await store(nextStep);
  await store(
    { type: "status", to: "no_response" },
    { application: "Globex – Analyst", outcome: "rejected", message: "Error" },
  );

  await renderProblems();

  expect(await problems()).toEqual([
    ["Globex – Analyst", "Change status", "Error", "No response", "Dismiss"],
    [
      "Acme – Engineer",
      "Change next step",
      DELETED,
      "Call on\nTuesday",
      "Dismiss",
    ],
  ]);
  // The text can be copied.
  expect(screen.getByText("Call on\nTuesday").props.selectable).toBe(true);
});

it.each<[string, Change, string[]]>([
  [
    "Change job URL",
    { type: "set", field: "jobUrl", from: null, to: "https://example.com" },
    ["https://example.com"],
  ],
  [
    "Change applied date",
    { type: "set", field: "appliedDate", from: null, to: "2026-11-10" },
    ["Nov 10, 2026"],
  ],
  [
    "Clear location",
    { type: "set", field: "location", from: "Porto", to: null },
    [],
  ],
  ["Move to Trash", { type: "trash" }, []],
  ["Dismiss a notice", { type: "dismissConflict", conflictId: "c-1" }, []],
  [
    "Add note",
    { type: "noteAdd", noteId: "n-1", body: "Called\nthe recruiter" },
    ["Called\nthe recruiter"],
  ],
  [
    "Edit note",
    { type: "noteEdit", noteId: "n-1", from: "Called", to: "Called twice" },
    ["Called twice"],
  ],
  ["Delete note", { type: "noteDelete", noteId: "n-1" }, []],
])("names what was tried: %s", async (tried, change, values) => {
  await store(change);

  await renderProblems();

  expect(await problems()).toEqual([
    ["Acme – Engineer", tried, DELETED, ...values, "Dismiss"],
  ]);
});

it("shows every field typed for a new application, with its label", async () => {
  await store(
    {
      type: "create",
      fields: {
        company: "Globex",
        role: "Analyst",
        status: "applied",
        appliedDate: "2026-11-10",
        jobUrl: null,
        location: null,
        salaryRange: null,
        workMode: "onsite",
        nextStep: null,
        jobDescription: "Duties:\n• A",
        coverLetter: null,
      },
    },
    {
      application: "Globex – Analyst",
      outcome: "rejected",
      // One line per field.
      message: "Company: Required\nRole: Required",
    },
  );

  await renderProblems();

  expect(await problems()).toEqual([
    [
      ["Globex – Analyst", "Add application"],
      ["Company: Required\nRole: Required"],
      ["Company", "Globex"],
      ["Role", "Analyst"],
      ["Status", "Applied"],
      ["Applied date", "Nov 10, 2026"],
      ["Work mode", "On-site"],
      ["Job description", "Duties:\n• A"],
      ["Dismiss"],
    ].flat(),
  ]);
  expect(screen.getByText("Duties:\n• A").props.selectable).toBe(true);
});

it("removes only the problem dismissed", async () => {
  await store(nextStep);
  await store({ type: "trash" }, { application: "Globex – Analyst" });
  await renderProblems();
  await problems();

  // The newest's.
  await fireEvent.press(screen.getAllByRole("button", { name: "Dismiss" })[0]);

  await waitFor(() =>
    expect(screen.queryByText("Globex – Analyst")).not.toBeOnTheScreen(),
  );
  expect(screen.getByText("Acme – Engineer")).toBeOnTheScreen();
  expect(await listProblems(db)).toHaveLength(1);
});

it("says so once the last one is dismissed", async () => {
  await store(nextStep);
  await renderProblems();
  await problems();

  await fireEvent.press(screen.getByRole("button", { name: "Dismiss" }));

  expect(await screen.findByText("No sync problems.")).toBeOnTheScreen();
});

it("keeps the problem when it can't be removed, and says so", async () => {
  await store(nextStep);
  await renderProblems();
  await problems();
  jest.spyOn(db, "run").mockRejectedValue(new Error("disk I/O error"));

  await fireEvent.press(screen.getByRole("button", { name: "Dismiss" }));

  expect(
    await screen.findByText("Couldn't save on this phone. Try again."),
  ).toBeOnTheScreen();
  expect(screen.getByText("Call on\nTuesday")).toBeOnTheScreen();
});

it("says so when the problems can't be read", async () => {
  const all = jest.fn().mockRejectedValue(new Error("disk I/O error"));
  jest.mocked(openDatabase).mockResolvedValue({ ...db, all });

  await renderProblems();

  expect(
    await screen.findByText("Couldn't read the sync problems."),
  ).toBeOnTheScreen();
  expect(screen.queryByText("No sync problems.")).not.toBeOnTheScreen();
});
