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

export async function signIn(): Promise<SignInResult> {
  try {
    const idToken = await GoogleSignIn.signIn(getConfig().googleClientId);
    const deviceId = await getDeviceId();
    const session = await apiFetch<StoredSession>("/auth/mobile/google", {
      method: "POST",
      body: { idToken, deviceId, deviceName: deviceName() },
    });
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
 * The session the app opens with. Only a 401 signs out: offline, or while
 * the server fails, the stored email stays signed in.
 */
export async function checkSession(): Promise<Session> {
  let stored: StoredSession | null;
  try {
    stored = await getSession();
  } catch {
    // An unreadable SecureStore can't give a token; the next sign-in
    // overwrites it.
    return { kind: "signedOut" };
  }
  if (!stored) return { kind: "signedOut" };

  try {
    const { email } = await apiFetch<{ email: string }>("/api/me", {
      token: stored.token,
    });
    await saveSession({ token: stored.token, email });
    return { kind: "signedIn", email };
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      await eraseSession();
      return { kind: "signedOut" };
    }
    return { kind: "signedIn", email: stored.email };
  }
}

/** Signs this phone out. The device id stays. */
export async function signOut(): Promise<void> {
  const stored = await getSession();
  if (stored) {
    try {
      await apiFetch("/auth/mobile/logout", {
        method: "POST",
        token: stored.token,
      });
    } catch {
      // Offline, or the token already ended: the phone erases it anyway,
      // and the server's copy expires after 90 days unused.
    }
  }
  await eraseSession();

  try {
    await GoogleSignIn.signOut();
  } catch (err) {
    // The app is signed out by now; only Credential Manager's record of
    // the account is left.
    console.warn("Google sign-out failed:", err);
  }
}
