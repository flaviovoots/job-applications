import { randomUUID } from "expo-crypto";

import { eraseSession, getDeviceId, getSession, saveSession } from "./storage";

// An in-memory SecureStore. The factory runs before this line, but its
// functions read mockItems only when called.
const mockItems = new Map<string, string>();

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async (key: string) => mockItems.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockItems.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockItems.delete(key);
  }),
}));
jest.mock("expo-crypto", () => ({ randomUUID: jest.fn() }));

const UUID_1 = "0b6a3f6e-2c1d-4e8f-9a7b-1c2d3e4f5a6b";
const UUID_2 = "7f8e9d0c-1b2a-4c3d-8e9f-a0b1c2d3e4f5";
const SESSION = { token: "tok-1", email: "a@example.com" };

beforeEach(() => {
  mockItems.clear();
  jest.clearAllMocks();
  jest.mocked(randomUUID).mockReturnValue(UUID_1);
});

describe("the session", () => {
  it("is nothing before a sign-in", async () => {
    await expect(getSession()).resolves.toBeNull();
  });

  it("gives back the token and email it saved", async () => {
    await saveSession(SESSION);

    await expect(getSession()).resolves.toEqual(SESSION);
  });

  it("replaces the one saved before", async () => {
    await saveSession(SESSION);
    await saveSession({ token: "tok-2", email: "b@example.com" });

    await expect(getSession()).resolves.toEqual({
      token: "tok-2",
      email: "b@example.com",
    });
  });

  it("is nothing once erased", async () => {
    await saveSession(SESSION);
    await eraseSession();

    await expect(getSession()).resolves.toBeNull();
    expect(mockItems.has("token")).toBe(false);
    expect(mockItems.has("email")).toBe(false);
  });

  // Left by a save or an erase that failed halfway.
  it.each([
    ["the token", "token", "tok-1"],
    ["the email", "email", "a@example.com"],
  ])("is nothing when only %s is stored", async (_name, key, value) => {
    mockItems.set(key, value);

    await expect(getSession()).resolves.toBeNull();
  });
});

describe("getDeviceId", () => {
  it("makes a UUID on its first call and gives the same one after", async () => {
    await expect(getDeviceId()).resolves.toBe(UUID_1);

    jest.mocked(randomUUID).mockReturnValue(UUID_2);

    await expect(getDeviceId()).resolves.toBe(UUID_1);
    expect(randomUUID).toHaveBeenCalledTimes(1);
  });

  it("stays when the session is erased", async () => {
    const deviceId = await getDeviceId();
    await saveSession(SESSION);
    await eraseSession();
    jest.mocked(randomUUID).mockReturnValue(UUID_2);

    await expect(getDeviceId()).resolves.toBe(deviceId);
  });
});

// Phones keep these items across app updates: renaming a key would sign
// them out and give them a new device id, which leaves the old device
// document on the server until its token expires.
it("keeps the items under the keys token, email and deviceId", async () => {
  await saveSession(SESSION);
  await getDeviceId();

  expect(Object.fromEntries(mockItems)).toEqual({
    token: "tok-1",
    email: "a@example.com",
    deviceId: UUID_1,
  });
});
