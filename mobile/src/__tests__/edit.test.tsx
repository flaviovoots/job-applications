import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import type { ReactNode } from "react";
import { Text } from "react-native";

import { FIELD_LABELS, type WritableField } from "../../../shared/fields.js";
import type { SyncApplication } from "../../../shared/sync.js";
import { buildApplication } from "../../../shared/testData.js";
import { openNodeDb } from "../../test/nodeSqlite";
import Edit from "../app/applications/[id]/edit";
import type { Db } from "../db/adapter";
import { DatabaseProvider } from "../db/DatabaseProvider";
import { openDatabase } from "../db/expoSqlite";
import { migrate } from "../db/schema";
import { listOps, queueOps } from "../store/outbox";
import { makeQueryClient, refreshLocalData } from "../store/queries";
import { dropMissing, saveCopies } from "../store/serverCopies";
import { useSync } from "../sync/SyncProvider";

// Factories, since the real files load native modules, which throw on import
// outside a build that has them.
jest.mock("@react-native-community/datetimepicker", () => ({
  DateTimePickerAndroid: { open: jest.fn() },
}));
jest.mock("../db/expoSqlite", () => ({ openDatabase: jest.fn() }));
jest.mock("../sync/SyncProvider", () => ({ useSync: jest.fn() }));

const STORED = buildApplication({
  id: "app-1",
  status: "applied",
  appliedDate: "2026-11-10",
  location: "Porto",
  workMode: "remote",
  coverLetter: "Dear Acme",
});

let db: Db;
let client: QueryClient;
let syncSoon: jest.Mock<void, []>;

beforeEach(async () => {
  jest.resetAllMocks();
  db = openNodeDb();
  await migrate(db);
  await saveCopies(db, [STORED]);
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

// The Edit screen, opened over the detail page.
async function renderEdit() {
  await renderRouter(
    {
      _layout: () => <Stack />,
      "applications/[id]/index": () => <Text>Detail screen</Text>,
      "applications/[id]/edit": Edit,
    },
    { initialUrl: "/applications/app-1", wrapper },
  );
  await act(async () => router.push("/applications/app-1/edit"));
}

async function renderForm() {
  await renderEdit();
  await screen.findByTestId("application-form");
}

// Stores what a sync brings, and has the screens read it.
async function sync(write: () => Promise<void>) {
  await act(async () => {
    await write();
    await refreshLocalData(client);
  });
}

function input(field: WritableField) {
  return screen.getByLabelText(FIELD_LABELS[field]);
}

async function type(field: WritableField, text: string) {
  await fireEvent.changeText(input(field), text);
}

async function save() {
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));
}

async function expectDetail() {
  await waitFor(() => expect(screen).toHavePathname("/applications/app-1"));
}

it("starts from what the phone shows, a waiting change included", async () => {
  await queueOps(db, [
    {
      v: 1,
      type: "set",
      appId: "app-1",
      occurredAt: "2026-12-20T09:00:00.000Z",
      field: "location",
      from: "Porto",
      to: "Lisbon",
    },
  ]);

  await renderForm();

  expect(input("company").props.value).toBe("Acme");
  expect(input("location").props.value).toBe("Lisbon");
  expect(input("nextStep").props.value).toBe("");
  expect(input("coverLetter").props.value).toBe("Dear Acme");
  expect(screen.getByRole("radio", { name: "Applied" })).toBeChecked();
  expect(screen.getByRole("radio", { name: "Remote" })).toBeChecked();
  expect(screen.getByText("Nov 10, 2026")).toBeOnTheScreen();
});

it("queues the changed fields on Save, and goes back to the detail page", async () => {
  await renderForm();
  await type("location", "Lisbon");
  await type("coverLetter", "");
  await fireEvent.press(screen.getByRole("radio", { name: "Offer" }));

  await save();

  await expectDetail();
  const op = { v: 1, appId: "app-1", occurredAt: expect.any(String) };
  expect(await listOps(db)).toEqual([
    { ...op, seq: 1, type: "status", to: "offer" },
    {
      ...op,
      seq: 2,
      type: "set",
      field: "location",
      from: "Porto",
      to: "Lisbon",
    },
    {
      ...op,
      seq: 3,
      type: "set",
      field: "coverLetter",
      from: "Dear Acme",
      to: null,
    },
  ]);
  expect(syncSoon).toHaveBeenCalledTimes(1);
});

it("goes back with nothing queued when no field changed", async () => {
  await renderForm();
  await type("location", "Porto ");

  await save();

  await expectDetail();
  expect(await listOps(db)).toEqual([]);
  expect(syncSoon).not.toHaveBeenCalled();
});

describe("while a sync", () => {
  it("changes the application, keeps the form and what each field opened with", async () => {
    await renderForm();
    await type("location", "Remote");

    await sync(() =>
      saveCopies(db, [
        { ...STORED, location: "Lisbon", coverLetter: "Rewritten" },
      ]),
    );

    expect(input("location").props.value).toBe("Remote");
    expect(input("coverLetter").props.value).toBe("Dear Acme");

    await save();

    // From Porto, so the server records the conflict; the cover letter,
    // untouched here, isn't sent.
    await expectDetail();
    expect(await listOps(db)).toMatchObject([
      { type: "set", field: "location", from: "Porto", to: "Remote" },
    ]);
  });

  it("removes the application, keeps the form, and Save still queues the text", async () => {
    await renderForm();
    await type("nextStep", "Call on Tuesday");

    await sync(() => dropMissing(db, []));

    expect(input("nextStep").props.value).toBe("Call on Tuesday");

    await save();

    // The server refuses it, so the text goes to Sync problems.
    await expectDetail();
    expect(await listOps(db)).toMatchObject([
      { type: "set", field: "nextStep", from: null, to: "Call on Tuesday" },
    ]);
  });
});

describe("with nothing to edit", () => {
  it.each<[string, SyncApplication]>([
    ["missing", buildApplication({ id: "app-2" })],
    ["in Trash", { ...STORED, deletedAt: "2026-12-01T12:00:00.000Z" }],
  ])("says so when the application is %s", async (_where, copy) => {
    await dropMissing(db, []);
    await saveCopies(db, [copy]);

    await renderEdit();

    expect(await screen.findByText("Application not found.")).toBeOnTheScreen();
    expect(screen.queryByTestId("application-form")).not.toBeOnTheScreen();
  });

  it("says so when the phone's copy can't be read", async () => {
    const all = jest.fn().mockRejectedValue(new Error("disk I/O error"));
    jest.mocked(openDatabase).mockResolvedValue({ ...db, all });

    await renderEdit();

    expect(
      await screen.findByText("Couldn't read the application."),
    ).toBeOnTheScreen();
  });
});
