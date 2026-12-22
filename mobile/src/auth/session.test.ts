import { Platform } from "react-native";

import GoogleSignIn from "../../modules/google-sign-in";
import { getConfig } from "../config";
import { checkSession, expireSession, signIn, signOut } from "./session";
import { eraseSession, getDeviceId, getSession, saveSession } from "./storage";

// The real module throws on import outside a build that has it.
jest.mock("../../modules/google-sign-in", () => ({
  __esModule: true,
  default: { signIn: jest.fn(), signOut: jest.fn() },
}));
jest.mock("../config");
jest.mock("./storage");

const API = "http://192.168.1.20:3000";
const CLIENT_ID = "1234-abc.apps.googleusercontent.com";
const DEVICE_ID = "0b6a3f6e-2c1d-4e8f-9a7b-1c2d3e4f5a6b";
const STORED = { token: "tok-1", email: "a@example.com" };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function mockFetch(response: Response) {
  return jest.spyOn(globalThis, "fetch").mockResolvedValue(response);
}

function mockFetchFailure() {
  return jest
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new TypeError("Network request failed"));
}

// The module rejects with an Expo CodedError, which carries a `code`.
function nativeError(code: "CANCELLED" | "FAILED"): Error {
  return Object.assign(new Error(`Google sign-in: ${code}`), { code });
}

// Asked with the account's email before its session is saved.
const mayReplaceData = jest.fn<Promise<boolean>, [string]>();

beforeEach(() => {
  jest.resetAllMocks();
  mayReplaceData.mockResolvedValue(true);
  jest.mocked(getConfig).mockReturnValue({
    apiUrl: API,
    googleClientId: CLIENT_ID,
  });
  jest.mocked(getDeviceId).mockResolvedValue(DEVICE_ID);
  jest.mocked(getSession).mockResolvedValue(STORED);
  jest.mocked(GoogleSignIn.signIn).mockResolvedValue("id-token-1");
  jest.mocked(GoogleSignIn.signOut).mockResolvedValue(undefined);

  // The tests run as iOS by default; the app is built for Android only.
  jest.replaceProperty(Platform, "OS", "android");
  jest
    .spyOn(Platform, "constants", "get")
    .mockReturnValue({ Model: "Pixel 8" } as typeof Platform.constants);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("signIn", () => {
  it("trades the ID token for a bearer token and stores it with the email", async () => {
    const fetchSpy = mockFetch(jsonResponse(200, STORED));

    await expect(signIn(mayReplaceData)).resolves.toEqual({
      kind: "signedIn",
      email: "a@example.com",
    });
    expect(GoogleSignIn.signIn).toHaveBeenCalledWith(CLIENT_ID);
    expect(fetchSpy).toHaveBeenCalledWith(
      `${API}/auth/mobile/google`,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          idToken: "id-token-1",
          deviceId: DEVICE_ID,
          deviceName: "Pixel 8",
        }),
      }),
    );
    expect(saveSession).toHaveBeenCalledWith(STORED);
  });

  it("asks about the phone's data before it saves the session", async () => {
    mockFetch(jsonResponse(200, STORED));

    await signIn(mayReplaceData);

    expect(mayReplaceData.mock.calls).toEqual([["a@example.com"]]);
    expect(mayReplaceData.mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(saveSession).mock.invocationCallOrder[0],
    );
  });

  // The server already made the token; unused, it would last 90 days.
  it("on a no, ends the new token and gives cancelled, saving nothing", async () => {
    const fetchSpy = mockFetch(jsonResponse(200, STORED));
    fetchSpy
      .mockResolvedValueOnce(jsonResponse(200, STORED))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    mayReplaceData.mockResolvedValue(false);

    await expect(signIn(mayReplaceData)).resolves.toEqual({
      kind: "cancelled",
    });

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(fetchSpy).toHaveBeenLastCalledWith(
      `${API}/auth/mobile/logout`,
      expect.objectContaining({
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer tok-1",
        },
      }),
    );
    expect(saveSession).not.toHaveBeenCalled();
  });

  it("gives cancelled on a no even when the token can't be ended", async () => {
    mockFetchFailure().mockResolvedValueOnce(jsonResponse(200, STORED));
    mayReplaceData.mockResolvedValue(false);

    await expect(signIn(mayReplaceData)).resolves.toEqual({
      kind: "cancelled",
    });
    expect(saveSession).not.toHaveBeenCalled();
  });

  it("gives cancelled when the sheet is closed, without calling the server", async () => {
    jest
      .mocked(GoogleSignIn.signIn)
      .mockRejectedValue(nativeError("CANCELLED"));
    const fetchSpy = mockFetch(jsonResponse(200, STORED));

    await expect(signIn(mayReplaceData)).resolves.toEqual({
      kind: "cancelled",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("gives refused when the server answers 403", async () => {
    mockFetch(jsonResponse(403, { error: "Not allowed", requestId: "req-1" }));

    await expect(signIn(mayReplaceData)).resolves.toEqual({ kind: "refused" });
    expect(saveSession).not.toHaveBeenCalled();
  });

  it.each([
    [
      "the module fails",
      () => {
        jest
          .mocked(GoogleSignIn.signIn)
          .mockRejectedValue(nativeError("FAILED"));
        mockFetch(jsonResponse(200, STORED));
      },
    ],
    ["the network fails", () => mockFetchFailure()],
    [
      "the server refuses the ID token",
      () => mockFetch(jsonResponse(401, { error: "Invalid credential" })),
    ],
    [
      "the server fails",
      () => mockFetch(jsonResponse(500, { error: "Internal server error" })),
    ],
  ])("gives failed when %s", async (_name, arrange) => {
    arrange();
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});

    await expect(signIn(mayReplaceData)).resolves.toEqual({ kind: "failed" });
    expect(saveSession).not.toHaveBeenCalled();
    // Shows the reason in Metro's log and Android's logcat.
    expect(warn).toHaveBeenCalled();
  });
});

// The app opens from the phone alone, so a sleeping server never holds the
// splash screen up.
describe("checkSession", () => {
  it("is signed in with the stored email, without calling the server", async () => {
    const fetchSpy = mockFetch(jsonResponse(200, { email: "a@example.com" }));

    await expect(checkSession()).resolves.toEqual({
      kind: "signedIn",
      email: "a@example.com",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("is signed out without a stored session", async () => {
    jest.mocked(getSession).mockResolvedValue(null);

    await expect(checkSession()).resolves.toEqual({ kind: "signedOut" });
  });

  // The app would otherwise stay on its loading screen.
  it("is signed out when SecureStore can't be read", async () => {
    jest.mocked(getSession).mockRejectedValue(new Error("Could not decrypt"));

    await expect(checkSession()).resolves.toEqual({ kind: "signedOut" });
  });
});

describe("expireSession", () => {
  // The server has already refused the token, so there's nothing to end there.
  it("erases the session without calling the server", async () => {
    const fetchSpy = mockFetch(new Response(null, { status: 204 }));

    await expireSession();

    expect(eraseSession).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("signOut", () => {
  it("sends the token to POST /auth/mobile/logout, then erases the session and signs out of the module", async () => {
    const fetchSpy = mockFetch(new Response(null, { status: 204 }));

    await signOut();

    expect(fetchSpy).toHaveBeenCalledWith(
      `${API}/auth/mobile/logout`,
      expect.objectContaining({
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer tok-1",
        },
      }),
    );
    expect(eraseSession).toHaveBeenCalled();
    expect(GoogleSignIn.signOut).toHaveBeenCalled();
    expect(fetchSpy.mock.invocationCallOrder[0]).toBeLessThan(
      jest.mocked(eraseSession).mock.invocationCallOrder[0],
    );
  });

  // Offline, the token stays valid on the server until 90 days unused.
  it.each([
    ["the network fails", () => mockFetchFailure()],
    [
      "the server answers 401",
      () => mockFetch(jsonResponse(401, { error: "Not signed in" })),
    ],
    [
      "the server answers 500",
      () => mockFetch(jsonResponse(500, { error: "Internal server error" })),
    ],
  ])("erases the session even when %s", async (_name, arrange) => {
    arrange();

    await expect(signOut()).resolves.toBeUndefined();
    expect(eraseSession).toHaveBeenCalled();
    expect(GoogleSignIn.signOut).toHaveBeenCalled();
  });

  it("skips the request without a stored session, and still erases", async () => {
    jest.mocked(getSession).mockResolvedValue(null);
    const fetchSpy = mockFetch(new Response(null, { status: 204 }));

    await signOut();

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(eraseSession).toHaveBeenCalled();
    expect(GoogleSignIn.signOut).toHaveBeenCalled();
  });

  // The app is signed out by then; the module only clears Credential
  // Manager's record of the account.
  it("resolves when the module's signOut fails", async () => {
    mockFetch(new Response(null, { status: 204 }));
    jest.mocked(GoogleSignIn.signOut).mockRejectedValue(nativeError("FAILED"));
    jest.spyOn(console, "warn").mockImplementation(() => {});

    await expect(signOut()).resolves.toBeUndefined();
    expect(eraseSession).toHaveBeenCalled();
  });
});
