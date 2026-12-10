import { randomUUID } from "expo-crypto";
import * as SecureStore from "expo-secure-store";

/** The sign-in's answer: the bearer token and the account's email. */
export type StoredSession = { token: string; email: string };

// Phones keep these items across app updates, so storage.test.ts pins the
// keys.
const TOKEN = "token";
const EMAIL = "email";
const DEVICE_ID = "deviceId";

/** The saved token and email, or null unless both are stored. */
export async function getSession(): Promise<StoredSession | null> {
  const [token, email] = await Promise.all([
    SecureStore.getItemAsync(TOKEN),
    SecureStore.getItemAsync(EMAIL),
  ]);
  return token && email ? { token, email } : null;
}

/** Saves the token and email, replacing any saved before. */
export async function saveSession({
  token,
  email,
}: StoredSession): Promise<void> {
  await Promise.all([
    SecureStore.setItemAsync(TOKEN, token),
    SecureStore.setItemAsync(EMAIL, email),
  ]);
}

/** Erases the token and email. The device id stays. */
export async function eraseSession(): Promise<void> {
  // Both deletes start, even when one of them fails.
  await Promise.all([
    SecureStore.deleteItemAsync(TOKEN),
    SecureStore.deleteItemAsync(EMAIL),
  ]);
}

/** The phone's device id, made on the first call and kept after. */
export async function getDeviceId(): Promise<string> {
  const stored = await SecureStore.getItemAsync(DEVICE_ID);
  if (stored) return stored;

  const deviceId = randomUUID();
  await SecureStore.setItemAsync(DEVICE_ID, deviceId);
  return deviceId;
}
