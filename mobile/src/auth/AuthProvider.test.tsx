import { act, renderHook, waitFor } from "@testing-library/react-native";

import { AuthProvider, useAuth } from "./AuthProvider";
import {
  checkSession,
  type Session,
  signIn,
  type SignInResult,
  signOut,
} from "./session";

// A factory, since the real file imports the sign-in module, which throws
// on import outside a build that has it.
jest.mock("./session", () => ({
  checkSession: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(),
}));

const SIGNED_IN: Session = { kind: "signedIn", email: "a@example.com" };
const SIGNED_OUT: Session = { kind: "signedOut" };

function renderAuth() {
  return renderHook(() => useAuth(), { wrapper: AuthProvider });
}

async function renderSettled(session: Session) {
  jest.mocked(checkSession).mockResolvedValue(session);
  const hook = await renderAuth();
  await waitFor(() => expect(hook.result.current.state).toEqual(session));
  return hook;
}

beforeEach(() => {
  jest.resetAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("at start", () => {
  it("is loading until checkSession answers, then takes its session", async () => {
    let answer!: (session: Session) => void;
    jest.mocked(checkSession).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );

    const { result } = await renderAuth();
    expect(result.current.state).toEqual({ kind: "loading" });

    await act(async () => answer(SIGNED_IN));
    expect(result.current.state).toEqual(SIGNED_IN);
  });

  it("is signed out when checkSession says so", async () => {
    await renderSettled(SIGNED_OUT);
  });

  it("runs checkSession once, however often it renders", async () => {
    const { rerender } = await renderSettled(SIGNED_IN);

    await rerender({});
    await rerender({});

    expect(checkSession).toHaveBeenCalledTimes(1);
  });

  // The app would otherwise stay on its loading screen.
  it("is signed out when checkSession fails", async () => {
    jest.mocked(checkSession).mockRejectedValue(new Error("Keystore"));
    jest.spyOn(console, "warn").mockImplementation(() => {});

    const { result } = await renderAuth();

    await waitFor(() => expect(result.current.state).toEqual(SIGNED_OUT));
  });
});

describe("signIn", () => {
  it("is signed in with the email and gives the result", async () => {
    const { result } = await renderSettled(SIGNED_OUT);
    jest.mocked(signIn).mockResolvedValue(SIGNED_IN);

    const outcome = await act(() => result.current.signIn());

    expect(outcome).toEqual(SIGNED_IN);
    expect(result.current.state).toEqual(SIGNED_IN);
  });

  // The sign-in screen shows its message from the result.
  it.each<SignInResult>([
    { kind: "cancelled" },
    { kind: "refused" },
    { kind: "failed" },
  ])("stays signed out and gives $kind", async (failure) => {
    const { result } = await renderSettled(SIGNED_OUT);
    jest.mocked(signIn).mockResolvedValue(failure);

    const outcome = await act(() => result.current.signIn());

    expect(outcome).toEqual(failure);
    expect(result.current.state).toEqual(SIGNED_OUT);
  });
});

describe("signOut", () => {
  it("is signed out once the session's signOut finishes", async () => {
    const { result } = await renderSettled(SIGNED_IN);
    jest.mocked(signOut).mockResolvedValue(undefined);

    await act(() => result.current.signOut());

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(result.current.state).toEqual(SIGNED_OUT);
  });

  // A token left behind is overwritten by the next sign-in.
  it("is signed out even when the session's signOut fails", async () => {
    const { result } = await renderSettled(SIGNED_IN);
    jest.mocked(signOut).mockRejectedValue(new Error("Keystore"));
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});

    await act(() => result.current.signOut());

    expect(result.current.state).toEqual(SIGNED_OUT);
    expect(warn).toHaveBeenCalled();
  });
});

it("useAuth throws outside AuthProvider", async () => {
  // React logs the render error too.
  jest.spyOn(console, "error").mockImplementation(() => {});

  await expect(renderHook(() => useAuth())).rejects.toThrow(
    "useAuth must be used inside AuthProvider",
  );
});
