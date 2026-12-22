import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getRandomBytes } from "expo-crypto";
import { router, Stack } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
  within,
} from "expo-router/testing-library";
import type { ReactNode } from "react";

import { displayDay, todayLocal } from "../../../shared/dates.js";
import {
  FIELD_LABELS,
  WRITABLE_FIELDS,
  type WritableField,
} from "../../../shared/fields.js";
import { openNodeDb } from "../../test/nodeSqlite";
import Index from "../app/index";
import New from "../app/new";
import { useAuth } from "../auth/AuthProvider";
import type { Db } from "../db/adapter";
import { DatabaseProvider } from "../db/DatabaseProvider";
import { openDatabase } from "../db/expoSqlite";
import { migrate } from "../db/schema";
import { listOps } from "../store/outbox";
import { makeQueryClient } from "../store/queries";
import { useSync } from "../sync/SyncProvider";

// Factories, since the real files load native modules, which throw on import
// outside a build that has them.
jest.mock("@react-native-community/datetimepicker", () => ({
  DateTimePickerAndroid: { open: jest.fn() },
}));
jest.mock("expo-crypto", () => ({ getRandomBytes: jest.fn() }));
jest.mock("expo-observe", () => ({
  useObserve: () => ({ markInteractive: () => {} }),
}));
jest.mock("../auth/AuthProvider", () => ({ useAuth: jest.fn() }));
jest.mock("../db/expoSqlite", () => ({ openDatabase: jest.fn() }));
jest.mock("../sync/SyncProvider", () => ({ useSync: jest.fn() }));

const CHECK_FIELDS = "Check the fields";
const NOT_SAVED = "Couldn't save on this phone. Try again.";

let db: Db;
let client: QueryClient;
let syncSoon: jest.Mock<void, []>;

beforeEach(async () => {
  jest.resetAllMocks();
  db = openNodeDb();
  await migrate(db);
  jest.mocked(openDatabase).mockResolvedValue(db);
  client = makeQueryClient();
  jest.mocked(getRandomBytes).mockReturnValue(new Uint8Array(8));
  jest.mocked(useAuth).mockReturnValue({
    state: { kind: "signedIn", email: "a@example.com" },
    signIn: jest.fn(),
    signOut: jest.fn(),
    expire: jest.fn(),
  });
  syncSoon = jest.fn();
  jest.mocked(useSync).mockReturnValue({
    state: {
      running: false,
      slow: false,
      lastResult: "offline",
      lastSyncAt: null,
    },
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

// The form, opened over the empty list. The header gives the height that the
// keyboard handling needs.
async function renderNew() {
  await renderRouter(
    { _layout: () => <Stack />, index: Index, new: New },
    { initialUrl: "/", wrapper },
  );
  await screen.findByText("No applications yet.");
  await act(async () => router.push("/new"));
}

function form() {
  return screen.getByTestId("application-form");
}

// Every text in the form, in order. A field's message comes right after its
// label, or after its choices.
function texts(): string[] {
  return within(form())
    .getAllByText(/./)
    .map((text) => text.props.children as string);
}

function input(field: WritableField) {
  return screen.getByLabelText(FIELD_LABELS[field]);
}

async function type(field: WritableField, text: string) {
  await fireEvent.changeText(input(field), text);
}

async function choose(name: string) {
  await fireEvent.press(screen.getByRole("radio", { name }));
}

function saveButton() {
  return screen.getByRole("button", { name: "Save" });
}

it("starts empty, as Saved, with the fields in the web's order", async () => {
  await renderNew();

  const labels: string[] = Object.values(FIELD_LABELS);
  expect(texts().filter((text) => labels.includes(text))).toEqual(
    WRITABLE_FIELDS.map((field) => FIELD_LABELS[field]),
  );
  expect(input("company").props.value).toBe("");
  expect(screen.getByRole("radio", { name: "Saved" })).toBeChecked();
  expect(
    screen.getByRole("button", { name: "Applied date: Not set" }),
  ).toBeOnTheScreen();
  expect(screen.getByRole("radio", { name: "Not set" })).toBeChecked();
  expect(screen.getByText("Offline · not synced yet")).toBeOnTheScreen();
});

it("counts the two long texts' characters, the description's as it's saved", async () => {
  await renderNew();
  expect(screen.getAllByText("0 / 10,000")).toHaveLength(2);

  // Saving puts the second bullet on a line of its own: one character more.
  await type("jobDescription", "• A• B");
  await type("coverLetter", "Hello");

  expect(screen.getByText("7 / 10,000")).toBeOnTheScreen();
  expect(screen.getByText("5 / 10,000")).toBeOnTheScreen();
});

it("fills in today when Applied is chosen with no date, and keeps a date picked", async () => {
  await renderNew();

  await choose("Applied");
  expect(screen.getByText(displayDay(todayLocal()))).toBeOnTheScreen();

  await fireEvent.press(
    screen.getByRole("button", { name: /^Applied date: / }),
  );
  const dialog = jest.mocked(DateTimePickerAndroid.open).mock.calls[0][0];
  await act(async () =>
    dialog.onValueChange?.(
      { nativeEvent: { timestamp: 0, utcOffset: 0 } },
      new Date("2026-11-10T00:00:00.000Z"),
    ),
  );
  await choose("Saved");
  await choose("Applied");

  expect(screen.getByText("Nov 10, 2026")).toBeOnTheScreen();
});

it("queues one create on Save, and goes back to the list, which shows it", async () => {
  await renderNew();
  await type("company", " Globex ");
  await type("role", "Analyst");
  await type("jobUrl", "https://example.com/job");
  await type("location", "Porto");
  await type("salaryRange", "€50k");
  await choose("Hybrid");
  await type("nextStep", "Call on Tuesday");
  await type("jobDescription", "Duties: • A");
  await type("coverLetter", "Dear Globex,\n\nHello.");

  await fireEvent.press(saveButton());

  await waitFor(() => expect(screen).toHavePathname("/"));
  expect(await screen.findByText("Globex")).toBeOnTheScreen();
  expect(await listOps(db)).toEqual([
    {
      v: 1,
      seq: 1,
      type: "create",
      appId: expect.stringMatching(/^[0-9a-f]{24}$/),
      occurredAt: expect.any(String),
      fields: {
        company: "Globex",
        role: "Analyst",
        status: "saved",
        appliedDate: null,
        jobUrl: "https://example.com/job",
        location: "Porto",
        salaryRange: "€50k",
        workMode: "hybrid",
        nextStep: "Call on Tuesday",
        jobDescription: "Duties:\n• A",
        coverLetter: "Dear Globex,\n\nHello.",
      },
    },
  ]);
  expect(syncSoon).toHaveBeenCalledTimes(1);
});

it("shows each bad field's message under it, keeps the values and queues nothing", async () => {
  const tooLong = "a".repeat(151);
  await renderNew();
  await type("company", tooLong);
  await type("jobUrl", "example.com");
  await type("location", "Porto");

  await fireEvent.press(saveButton());

  const shown = texts();
  const after = (label: string) => shown[shown.indexOf(label) + 1];
  expect(after("Company")).toBe("At most 150 characters");
  expect(after("Role")).toBe("Required");
  expect(after("Job URL")).toBe("Must start with http:// or https://");
  expect(after("Location")).toBe("Salary range");
  // Beside Save, since the fields above can be off the screen.
  expect(screen.getByRole("alert")).toHaveTextContent(CHECK_FIELDS);
  expect(input("company").props.value).toBe(tooLong);
  expect(input("location").props.value).toBe("Porto");
  expect(screen).toHavePathname("/new");
  expect(await listOps(db)).toEqual([]);
  expect(syncSoon).not.toHaveBeenCalled();
});

it("says so when the queue can't be written, and saves on the next try", async () => {
  await renderNew();
  await type("company", "Globex");
  await type("role", "Analyst");
  const transaction = jest
    .spyOn(db, "transaction")
    .mockRejectedValue(new Error("disk I/O error"));

  await fireEvent.press(saveButton());

  expect(await screen.findByText(NOT_SAVED)).toBeOnTheScreen();
  expect(input("company").props.value).toBe("Globex");
  expect(saveButton()).toBeEnabled();
  expect(screen).toHavePathname("/new");

  transaction.mockRestore();
  await fireEvent.press(saveButton());

  await waitFor(() => expect(screen).toHavePathname("/"));
  expect(await listOps(db)).toHaveLength(1);
});

it("disables Save while it saves, so a second tap adds nothing", async () => {
  await renderNew();
  await type("company", "Globex");
  await type("role", "Analyst");
  jest.spyOn(db, "transaction").mockReturnValue(new Promise(() => {}));

  await fireEvent.press(saveButton());

  expect(saveButton()).toBeDisabled();
});
