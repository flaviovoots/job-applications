import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { buildApplication } from "../../../shared/testData.js";
import { openNodeDb } from "../../test/nodeSqlite";
import type { Db } from "../db/adapter";
import { DatabaseProvider } from "../db/DatabaseProvider";
import { openDatabase } from "../db/expoSqlite";
import { migrate } from "../db/schema";
import { claimLocalData } from "../store/account";
import { getMeta } from "../store/meta";
import { makeQueryClient } from "../store/queries";
import { listCopies, saveCopies } from "../store/serverCopies";
import { AuthProvider, useAuth } from "./AuthProvider";
import {
  checkSession,
  expireSession,
  type Session,
  signIn,
  type SignInResult,
  signOut,
} from "./session";

// A factory, since the real file imports the sign-in module, which throws
// on import outside a build that has it.
jest.mock("./session", () => ({
  checkSession: jest.fn(),
  expireSession: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(),
}));
// A factory, since the real file loads expo-sqlite's native module.
jest.mock("../db/expoSqlite", () => ({ openDatabase: jest.fn() }));

const SIGNED_IN: Session = { kind: "signedIn", email: "a@example.com" };
const OTHER_SIGNED_IN: Session = { kind: "signedIn", email: "b@example.com" };
const SIGNED_OUT: Session = { kind: "signedOut" };

let db: Db;
let client: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return (
    <DatabaseProvider>
      <QueryClientProvider client={client}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    </DatabaseProvider>
  );
}

function renderAuth() {
  return renderHook(() => useAuth(), { wrapper });
}

async function renderSettled(session: Session) {
  jest.mocked(checkSession).mockResolvedValue(session);
  const hook = await renderAuth();
  await waitFor(() => expect(hook.result.current.state).toEqual(session));
  return hook;
}

// What a sync leaves for the account: here, one copy.
async function saveSyncedData(email: string): Promise<void> {
  await claimLocalData(db, email);
  await saveCopies(db, [buildApplication({ id: "app-1" })]);
}

// What the list screen leaves in the cache.
function cacheList(): void {
  client.setQueryData(["applications"], [buildApplication({ id: "app-1" })]);
}

function cachedList(): unknown {
  return client.getQueryData(["applications"]);
}

async function localData() {
  return {
    email: await getMeta(db, "email"),
    ids: (await listCopies(db)).map((copy) => copy.id),
  };
}

// Holds the database's next transaction until the test lets it run.
function holdTransaction(): () => Promise<void> {
  const transaction = db.transaction;
  let release!: () => void;
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  jest.spyOn(db, "transaction").mockImplementationOnce(async (fn) => {
    await released;
    return transaction(fn);
  });
  return () => act(async () => release());
}

function failTransactions(): void {
  jest.spyOn(db, "transaction").mockRejectedValue(new Error("disk I/O error"));
}

beforeEach(async () => {
  jest.resetAllMocks();
  db = openNodeDb();
  await migrate(db);
  jest.mocked(openDatabase).mockResolvedValue(db);
  client = makeQueryClient();
});

afterEach(() => {
  jest.restoreAllMocks();
  // Its timers would keep Jest running.
  client.clear();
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

  it("keeps the account's local data", async () => {
    await saveSyncedData("a@example.com");

    await renderSettled(SIGNED_IN);

    expect(await localData()).toEqual({
      email: "a@example.com",
      ids: ["app-1"],
    });
  });

  // The list would otherwise show another account's applications.
  it("is loading until the local data is the account's", async () => {
    await saveSyncedData("b@example.com");
    const release = holdTransaction();
    jest.mocked(checkSession).mockResolvedValue(SIGNED_IN);

    const { result } = await renderAuth();
    expect(result.current.state).toEqual({ kind: "loading" });

    await release();
    await waitFor(() => expect(result.current.state).toEqual(SIGNED_IN));
    expect(await localData()).toEqual({ email: "a@example.com", ids: [] });
  });

  it("is signed out when the local data can't be claimed", async () => {
    failTransactions();
    jest.mocked(checkSession).mockResolvedValue(SIGNED_IN);
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});

    const { result } = await renderAuth();

    await waitFor(() => expect(result.current.state).toEqual(SIGNED_OUT));
    expect(warn).toHaveBeenCalled();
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

  it("is signed in only once the local data is the account's", async () => {
    await saveSyncedData("b@example.com");
    const { result } = await renderSettled(SIGNED_OUT);
    jest.mocked(signIn).mockResolvedValue(SIGNED_IN);
    const release = holdTransaction();

    let signingIn!: Promise<SignInResult>;
    await act(async () => {
      signingIn = result.current.signIn();
    });
    expect(result.current.state).toEqual(SIGNED_OUT);

    await release();
    expect(await signingIn).toEqual(SIGNED_IN);
    expect(result.current.state).toEqual(SIGNED_IN);
    expect(await localData()).toEqual({ email: "a@example.com", ids: [] });
  });

  // The sign-in screen then says "Sign-in failed. Try again."
  it("gives failed and stays signed out when the local data can't be claimed", async () => {
    const { result } = await renderSettled(SIGNED_OUT);
    jest.mocked(signIn).mockResolvedValue(SIGNED_IN);
    failTransactions();
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});

    const outcome = await act(() => result.current.signIn());

    expect(outcome).toEqual({ kind: "failed" });
    expect(result.current.state).toEqual(SIGNED_OUT);
    expect(warn).toHaveBeenCalled();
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

  it.each([
    ["works", () => jest.mocked(signOut).mockResolvedValue(undefined)],
    [
      "fails",
      () => jest.mocked(signOut).mockRejectedValue(new Error("Keystore")),
    ],
  ])(
    "erases the local data and the cache when the session's signOut %s",
    async (_name, arrange) => {
      await saveSyncedData("a@example.com");
      const { result } = await renderSettled(SIGNED_IN);
      cacheList();
      arrange();
      jest.spyOn(console, "warn").mockImplementation(() => {});

      await act(() => result.current.signOut());

      expect(await localData()).toEqual({ email: null, ids: [] });
      expect(cachedList()).toBeUndefined();
    },
  );

  // Data left behind is still its account's: another one's sign-in erases it.
  it("is signed out even when the local data can't be erased", async () => {
    await saveSyncedData("a@example.com");
    const { result } = await renderSettled(SIGNED_IN);
    cacheList();
    failTransactions();
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});

    await act(() => result.current.signOut());

    expect(result.current.state).toEqual(SIGNED_OUT);
    expect(cachedList()).toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });
});

// A sync got a 401: the token no longer works.
describe("expire", () => {
  it("erases the session, not the local data, and is signed out", async () => {
    await saveSyncedData("a@example.com");
    const { result } = await renderSettled(SIGNED_IN);

    await act(() => result.current.expire());

    expect(expireSession).toHaveBeenCalledTimes(1);
    expect(signOut).not.toHaveBeenCalled();
    expect(result.current.state).toEqual(SIGNED_OUT);
    expect(await localData()).toEqual({
      email: "a@example.com",
      ids: ["app-1"],
    });
  });

  // The next start tries the token again, and its sync expires it again.
  it("is signed out even when the session can't be erased", async () => {
    const { result } = await renderSettled(SIGNED_IN);
    jest.mocked(expireSession).mockRejectedValue(new Error("Keystore"));
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});

    await act(() => result.current.expire());

    expect(result.current.state).toEqual(SIGNED_OUT);
    expect(warn).toHaveBeenCalled();
  });

  it("leaves the local data for the same account's next sign-in", async () => {
    await saveSyncedData("a@example.com");
    const { result } = await renderSettled(SIGNED_IN);
    await act(() => result.current.expire());
    jest.mocked(signIn).mockResolvedValue(SIGNED_IN);

    await act(() => result.current.signIn());

    expect(await localData()).toEqual({
      email: "a@example.com",
      ids: ["app-1"],
    });
  });

  // The cache outlives expire() too, and would show the first account's list.
  it("leaves nothing for another account's sign-in, in the cache either", async () => {
    await saveSyncedData("a@example.com");
    const { result } = await renderSettled(SIGNED_IN);
    cacheList();
    await act(() => result.current.expire());
    jest.mocked(signIn).mockResolvedValue(OTHER_SIGNED_IN);

    await act(() => result.current.signIn());

    expect(result.current.state).toEqual(OTHER_SIGNED_IN);
    expect(await localData()).toEqual({ email: "b@example.com", ids: [] });
    expect(cachedList()).toBeUndefined();
  });
});

it("useAuth throws outside AuthProvider", async () => {
  // React logs the render error too.
  jest.spyOn(console, "error").mockImplementation(() => {});

  await expect(renderHook(() => useAuth())).rejects.toThrow(
    "useAuth must be used inside AuthProvider",
  );
});
