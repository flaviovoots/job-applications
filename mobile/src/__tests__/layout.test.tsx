import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";
import { Observe } from "expo-observe";
import * as SplashScreen from "expo-splash-screen";

import { openNodeDb } from "../../test/nodeSqlite";
import RootLayout from "../app/_layout";
import Index from "../app/index";
import RuntimeCheck from "../app/runtime-check";
import SignIn from "../app/sign-in";
import { checkSession, type Session, signIn, signOut } from "../auth/session";
import { openDatabase } from "../db/expoSqlite";
import { migrate } from "../db/schema";

// A factory, since the real file imports the sign-in module, which throws
// on import outside a build that has it.
jest.mock("../auth/session", () => ({
  checkSession: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(),
}));
// A factory, since the real file loads expo-sqlite's native module.
jest.mock("../db/expoSqlite", () => ({ openDatabase: jest.fn() }));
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

// The app's own screens, opened at its start URL.
async function renderApp(session: Session | Promise<Session>) {
  jest.mocked(checkSession).mockReturnValue(Promise.resolve(session));
  await renderRouter(
    {
      _layout: RootLayout,
      index: Index,
      "sign-in": SignIn,
      "runtime-check": RuntimeCheck,
    },
    { initialUrl: "/" },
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
// splash screen, the sign-in screen is already open, so it waits too.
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

    expect(mockMarkInteractive).toHaveBeenCalled();
  },
);

describe("signed out", () => {
  it("shows the sign-in screen", async () => {
    await renderApp(SIGNED_OUT);

    expect(await screen.findByRole("button", SIGN_IN_BUTTON)).toBeOnTheScreen();
    expect(screen).toHavePathname("/sign-in");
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
