import { Text } from "react-native";
import {
  act,
  fireEvent,
  renderRouter,
  screen,
} from "expo-router/testing-library";

import SignIn from "../app/sign-in";
import { type Auth, useAuth } from "../auth/AuthProvider";
import type { SignInResult } from "../auth/session";

// A factory, since the real file imports the sign-in module, which throws
// on import outside a build that has it.
jest.mock("../auth/AuthProvider", () => ({ useAuth: jest.fn() }));

const BUTTON = "Sign in with Google";
const REFUSED = "This Google account is not allowed to use this app.";
const FAILED = "Sign-in failed. Try again.";

let signIn: jest.Mock<Promise<SignInResult>, []>;

beforeEach(() => {
  signIn = jest.fn();
  const auth: Auth = {
    state: { kind: "signedOut" },
    signIn,
    signOut: jest.fn(),
    expire: jest.fn(),
  };
  jest.mocked(useAuth).mockReturnValue(auth);
});

async function renderSignIn() {
  await renderRouter(
    {
      "sign-in": SignIn,
      "runtime-check": () => <Text>Runtime check screen</Text>,
    },
    { initialUrl: "/sign-in" },
  );
}

function button() {
  return screen.getByRole("button", { name: BUTTON });
}

// signIn's promise, answered when the test says.
function pendingSignIn(): (result: SignInResult) => Promise<void> {
  let answer!: (result: SignInResult) => void;
  signIn.mockReturnValue(
    new Promise((resolve) => {
      answer = resolve;
    }),
  );
  return (result) => act(async () => answer(result));
}

it("signs in when the button is pressed, which stays disabled until it ends", async () => {
  const answer = pendingSignIn();
  await renderSignIn();
  expect(button()).toBeEnabled();

  await fireEvent.press(button());

  expect(signIn).toHaveBeenCalledTimes(1);
  expect(button()).toBeDisabled();

  await answer({ kind: "cancelled" });

  expect(button()).toBeEnabled();
});

it.each<[SignInResult["kind"], string]>([
  ["refused", REFUSED],
  ["failed", FAILED],
])("shows the web app's message when sign-in is %s", async (kind, message) => {
  signIn.mockResolvedValue({ kind } as SignInResult);
  await renderSignIn();

  await fireEvent.press(button());

  expect(screen.getByText(message)).toBeOnTheScreen();
  expect(button()).toBeEnabled();
});

it("shows nothing when the sheet is closed", async () => {
  signIn.mockResolvedValue({ kind: "cancelled" });
  await renderSignIn();

  await fireEvent.press(button());

  expect(screen.queryByText(REFUSED)).not.toBeOnTheScreen();
  expect(screen.queryByText(FAILED)).not.toBeOnTheScreen();
});

it("clears the last message when the button is pressed again", async () => {
  signIn.mockResolvedValue({ kind: "failed" });
  await renderSignIn();
  await fireEvent.press(button());
  expect(screen.getByText(FAILED)).toBeOnTheScreen();

  pendingSignIn();
  await fireEvent.press(button());

  expect(screen.queryByText(FAILED)).not.toBeOnTheScreen();
});

it("opens the runtime check from its link", async () => {
  await renderSignIn();

  await fireEvent.press(screen.getByText("Runtime check"));

  expect(screen).toHavePathname("/runtime-check");
  expect(screen.getByText("Runtime check screen")).toBeOnTheScreen();
});
