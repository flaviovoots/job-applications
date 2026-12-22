import { Platform } from "react-native";

import GoogleSignIn from "../../modules/google-sign-in";
import { ApiError, apiFetch } from "../api";
import { getConfig } from "../config";
import {
  eraseSession,
  getDeviceId,
  getSession,
  saveSession,
  type StoredSession,
} from "./storage";

/** Whether the app opens signed in, and as whom. */
export type Session =
  { kind: "signedIn"; email: string } | { kind: "signedOut" };

/** How a tap on "Sign in with Google" ends. */
export type SignInResult =
  | { kind: "signedIn"; email: string }
  | { kind: "cancelled" }
  | { kind: "refused" }
  | { kind: "failed" };

// Android's Build.MODEL ("Pixel 8"), so Atlas shows which phone a device
// document belongs to. The app is built for Android only.
function deviceName(): string {
  return Platform.OS === "android" ? Platform.constants.Model : Platform.OS;
}

// The module rejects with code "CANCELLED" when the user closes the sheet.
function isCancelled(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    err.code === "CANCELLED"
  );
}

/**
 * Signs in with Google and stores the session. Before that, `mayReplaceData`
 * says whether the phone's data may become this account's; on a no, nothing
 * is stored and the result is `cancelled`.
 */
export async function signIn(
  mayReplaceData: (email: string) => Promise<boolean>,
): Promise<SignInResult> {
  try {
    const idToken = await GoogleSignIn.signIn(getConfig().googleClientId);
    const deviceId = await getDeviceId();
    const session = await apiFetch<StoredSession>("/auth/mobile/google", {
      method: "POST",
      body: { idToken, deviceId, deviceName: deviceName() },
    });
    if (!(await mayReplaceData(session.email))) {
      await endToken(session.token);
      return { kind: "cancelled" };
    }
    await saveSession(session);
    return { kind: "signedIn", email: session.email };
  } catch (err) {
    if (isCancelled(err)) return { kind: "cancelled" };
    if (err instanceof ApiError && err.status === 403) {
      return { kind: "refused" };
    }
    console.warn("Sign-in failed:", err);
    return { kind: "failed" };
  }
}

/**
 * The session the app opens with, from the phone alone. The server may be
 * asleep, so the first sync finds out whether the token still works.
 */
export async function checkSession(): Promise<Session> {
  try {
    const stored = await getSession();
    return stored
      ? { kind: "signedIn", email: stored.email }
      : { kind: "signedOut" };
  } catch {
    // An unreadable SecureStore can't give a token; the next sign-in
    // overwrites it.
    return { kind: "signedOut" };
  }
}

/** Erases a session whose token the server no longer accepts (a 401). */
export async function expireSession(): Promise<void> {
  await eraseSession();
}

// Offline, or when the token has already ended, the phone goes on without it:
// the server's copy expires after 90 days unused.
async function endToken(token: string): Promise<void> {
  try {
    await apiFetch("/auth/mobile/logout", { method: "POST", token });
  } catch {
    // Nothing more to do.
  }
}

/** Signs this phone out. The device id stays. */
export async function signOut(): Promise<void> {
  const stored = await getSession();
  if (stored) await endToken(stored.token);
  await eraseSession();

  try {
    await GoogleSignIn.signOut();
  } catch (err) {
    // The app is signed out by now; only Credential Manager's record of
    // the account is left.
    console.warn("Google sign-out failed:", err);
  }
}
