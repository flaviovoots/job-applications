import { act, render, renderHook, screen } from "@testing-library/react-native";
import * as SplashScreen from "expo-splash-screen";
import { Text } from "react-native";

import { openNodeDb } from "../../test/nodeSqlite";
import type { Db } from "./adapter";
import { DatabaseProvider, useDatabase } from "./DatabaseProvider";
import { openDatabase } from "./expoSqlite";

// A factory, since the real file loads expo-sqlite's native module.
jest.mock("./expoSqlite", () => ({ openDatabase: jest.fn() }));
jest.mock("expo-splash-screen", () => ({ hide: jest.fn() }));

beforeEach(() => {
  jest.resetAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
});

// The splash screen outlasts the open: the layout hides it once the session
// is checked.
it("renders nothing until the database is open, then its children", async () => {
  let open!: (db: Db) => void;
  jest.mocked(openDatabase).mockReturnValue(
    new Promise((resolve) => {
      open = resolve;
    }),
  );

  await render(
    <DatabaseProvider>
      <Text>The app</Text>
    </DatabaseProvider>,
  );
  expect(screen.toJSON()).toBeNull();

  await act(async () => open(openNodeDb()));
  expect(screen.getByText("The app")).toBeOnTheScreen();
  expect(SplashScreen.hide).not.toHaveBeenCalled();
});

it("gives its children the database, opened once however often it renders", async () => {
  const db = openNodeDb();
  jest.mocked(openDatabase).mockResolvedValue(db);

  const { result, rerender } = await renderHook(() => useDatabase(), {
    wrapper: DatabaseProvider,
  });
  await rerender({});
  await rerender({});

  expect(result.current).toBe(db);
  expect(openDatabase).toHaveBeenCalledTimes(1);
});

// The app would otherwise stay on the splash screen.
it("hides the splash screen and shows the error when the open fails", async () => {
  jest.mocked(openDatabase).mockRejectedValue(new Error("disk I/O error"));

  await render(
    <DatabaseProvider>
      <Text>The app</Text>
    </DatabaseProvider>,
  );

  expect(
    screen.getByText("Couldn't open the local database."),
  ).toBeOnTheScreen();
  expect(screen.getByText("disk I/O error")).toBeOnTheScreen();
  expect(screen.queryByText("The app")).not.toBeOnTheScreen();
  expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
});

it("useDatabase throws outside DatabaseProvider", async () => {
  // React logs the render error too.
  jest.spyOn(console, "error").mockImplementation(() => {});

  await expect(renderHook(() => useDatabase())).rejects.toThrow(
    "useDatabase must be used inside DatabaseProvider",
  );
});
