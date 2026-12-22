import {
  act,
  fireEvent,
  renderRouter,
  screen,
  waitFor,
} from "expo-router/testing-library";
import * as Network from "expo-network";
import { Observe } from "expo-observe";
import { router } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { AppState } from "react-native";

import type { SyncResponse } from "../../../shared/sync.js";
import { buildApplication } from "../../../shared/testData.js";
import { openNodeDb } from "../../test/nodeSqlite";
import { ApiError, apiFetch } from "../api";
import RootLayout from "../app/_layout";
import Edit from "../app/applications/[id]/edit";
import Detail from "../app/applications/[id]/index";
import Index from "../app/index";
import New from "../app/new";
import RuntimeCheck from "../app/runtime-check";
import SignIn from "../app/sign-in";
import SyncProblems from "../app/sync-problems";
import {
  checkSession,
  expireSession,
  type Session,
  signIn,
  signOut,
} from "../auth/session";
import { getSession } from "../auth/storage";
import { openDatabase } from "../db/expoSqlite";
import { migrate } from "../db/schema";

jest.mock("@react-native-community/datetimepicker", () => ({
  DateTimePickerAndroid: { open: jest.fn() },
}));
jest.mock("../api", () => ({
  ...jest.requireActual<typeof import("../api")>("../api"),
  apiFetch: jest.fn(),
}));
// A factory, since the real file imports the sign-in module, which throws
// on import outside a build that has it.
jest.mock("../auth/session", () => ({
  checkSession: jest.fn(),
  expireSession: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(),
}));
jest.mock("../auth/storage");
// Factories, since the real files load native modules.
jest.mock("../db/expoSqlite", () => ({ openDatabase: jest.fn() }));
jest.mock("expo-network", () => ({ addNetworkStateListener: jest.fn() }));
jest.mock("expo-splash-screen", () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve(true)),
  hide: jest.fn(),
}));
// Replaced whole: jest-expo 58.0.16's mock of Observe's native part lacks a
// function that `Observe.configure` calls. The hook always gives the same
// function, so a test can see when a screen marks itself interactive.
const mockMarkInteractive = jest.fn();
jest.mock("expo-observe", () => ({
  Observe: { configure: jest.fn() },
  ObserveRoot: ({ children }: { children: React.ReactNode }) => children,
  useObserve: () => ({ markInteractive: mockMarkInteractive }),
}));

// The layout's file calls it when it loads, before any test clears the
// mocks.
const configureCalls = jest.mocked(Observe.configure).mock.calls.slice();

const SIGNED_IN: Session = { kind: "signedIn", email: "a@example.com" };
const SIGNED_OUT: Session = { kind: "signedOut" };
const SIGN_IN_BUTTON = { name: "Sign in with Google" };
const SIGN_OUT_BUTTON = { name: "Sign out" };

// POST /api/sync's answer for an account with these applications.
function buildAnswer(
  applications: SyncResponse["applications"] = [],
): SyncResponse {
  return {
    serverNow: "2026-12-15T11:00:00.000Z",
    results: [],
    applications,
    ids: applications.map((application) => application.id),
  };
}

// The app's own screens, opened at its start URL unless the test says.
async function renderApp(
  session: Session | Promise<Session>,
  initialUrl = "/",
) {
  jest.mocked(checkSession).mockReturnValue(Promise.resolve(session));
  await renderRouter(
    {
      _layout: RootLayout,
      index: Index,
      "sign-in": SignIn,
      "runtime-check": RuntimeCheck,
      "applications/[id]/index": Detail,
      "applications/[id]/edit": Edit,
      new: New,
      "sync-problems": SyncProblems,
    },
    { initialUrl },
  );
}

// A promise answered when the test says.
function pending<T>(): [Promise<T>, (value: T) => Promise<void>] {
  let answer!: (value: T) => void;
  const promise = new Promise<T>((resolve) => {
    answer = resolve;
  });
  return [promise, (value) => act(async () => answer(value))];
}

beforeEach(async () => {
  jest.resetAllMocks();
  const db = openNodeDb();
  await migrate(db);
  jest.mocked(openDatabase).mockResolvedValue(db);

  // What a sync needs, with nothing on the server.
  jest
    .mocked(getSession)
    .mockResolvedValue({ token: "tok-1", email: "a@example.com" });
  jest.mocked(apiFetch).mockResolvedValue(buildAnswer());
  const subscription = { remove: jest.fn() } as never;
  jest.mocked(AppState.addEventListener).mockReturnValue(subscription);
  jest.mocked(Network.addNetworkStateListener).mockReturnValue(subscription);
});

it("keeps the splash screen up until the session is checked", async () => {
  const [session, answer] = pending<Session>();
  await renderApp(session);

  expect(SplashScreen.hide).not.toHaveBeenCalled();

  await answer(SIGNED_OUT);

  expect(SplashScreen.hide).toHaveBeenCalled();
});

// Observe needs it on before any screen mounts, so the layout's file turns
// it on when it loads.
it("turns on Observe's Expo Router integration", () => {
  expect(configureCalls).toEqual([[{ integrations: { "expo-router": true } }]]);
});

// Time to interactive ends when the first screen can be used. Under the
// splash screen, the sign-in screen is already open, so it waits too. The
// list also waits for its rows.
it.each([
  ["signed in", SIGNED_IN],
  ["signed out", SIGNED_OUT],
])(
  "marks the first screen interactive once the session is checked (%s)",
  async (_name, checked) => {
    const [session, answer] = pending<Session>();
    await renderApp(session);

    expect(mockMarkInteractive).not.toHaveBeenCalled();

    await answer(checked);

    await waitFor(() => expect(mockMarkInteractive).toHaveBeenCalled());
  },
);

describe("signed out", () => {
  it.each([
    "/",
    "/applications/app-1",
    "/applications/app-1/edit",
    "/new",
    "/sync-problems",
  ])("shows the sign-in screen at %s, without syncing", async (url) => {
    await renderApp(SIGNED_OUT, url);

    expect(await screen.findByRole("button", SIGN_IN_BUTTON)).toBeOnTheScreen();
    expect(screen).toHavePathname("/sign-in");
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it("goes to the signed-in screen once signed in", async () => {
    jest.mocked(signIn).mockResolvedValue(SIGNED_IN);
    await renderApp(SIGNED_OUT);

    await fireEvent.press(await screen.findByRole("button", SIGN_IN_BUTTON));

    expect(
      await screen.findByText("Signed in as a@example.com"),
    ).toBeOnTheScreen();
    expect(screen).toHavePathname("/");
  });
});

describe("signed in", () => {
  it("shows the email, a Sign out button and a Runtime check link", async () => {
    await renderApp(SIGNED_IN);

    expect(
      await screen.findByText("Signed in as a@example.com"),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", SIGN_OUT_BUTTON)).toBeEnabled();
    expect(screen.getByText("Runtime check")).toBeOnTheScreen();
    expect(screen).toHavePathname("/");
  });

  it("fills the list from the first sync, and opens a row's detail", async () => {
    jest
      .mocked(apiFetch)
      .mockResolvedValue(
        buildAnswer([buildApplication({ id: "app-1", location: "Lisbon" })]),
      );
    await renderApp(SIGNED_IN);

    await fireEvent.press(await screen.findByText("Acme"));

    expect(await screen.findByText("Lisbon")).toBeOnTheScreen();
    expect(screen).toHavePathname("/applications/app-1");
  });

  it.each([
    ["/new", "New application"],
    ["/applications/app-1/edit", "Edit application"],
    ["/sync-problems", "Sync problems"],
  ] as const)("opens %s under the title %s", async (url, title) => {
    await renderApp(SIGNED_IN);
    await screen.findByText("Signed in as a@example.com");

    await act(async () => router.push(url));

    expect(screen).toHavePathname(url);
    // The native header draws it, so it's no text on the screen.
    const headers = screen.root?.queryAll(
      (element) => element.type === "RNSScreenStackHeaderConfig",
    );
    expect(headers?.at(-1)?.props.title).toBe(title);
  });

  it("goes back to the sign-in screen when a sync gets a 401", async () => {
    jest.mocked(apiFetch).mockRejectedValue(new ApiError(401, "Signed out"));
    await renderApp(SIGNED_IN);

    expect(await screen.findByRole("button", SIGN_IN_BUTTON)).toBeOnTheScreen();
    expect(expireSession).toHaveBeenCalledTimes(1);
    expect(screen).toHavePathname("/sign-in");
  });

  it("goes back to the sign-in screen after Sign out", async () => {
    jest.mocked(signOut).mockResolvedValue(undefined);
    await renderApp(SIGNED_IN);

    await fireEvent.press(await screen.findByRole("button", SIGN_OUT_BUTTON));

    expect(await screen.findByRole("button", SIGN_IN_BUTTON)).toBeOnTheScreen();
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(screen).toHavePathname("/sign-in");
  });

  // Signing out waits for the server, up to Render's cold start.
  it("disables Sign out until signing out ends", async () => {
    const [signedOut] = pending<void>();
    jest.mocked(signOut).mockReturnValue(signedOut);
    await renderApp(SIGNED_IN);

    await fireEvent.press(await screen.findByRole("button", SIGN_OUT_BUTTON));

    expect(screen.getByRole("button", SIGN_OUT_BUTTON)).toBeDisabled();
  });
});

it.each([
  ["signed in", SIGNED_IN],
  ["signed out", SIGNED_OUT],
])("opens the runtime check when %s", async (_name, session) => {
  await renderApp(session);

  await fireEvent.press(await screen.findByText("Runtime check"));

  expect(screen).toHavePathname("/runtime-check");
});
