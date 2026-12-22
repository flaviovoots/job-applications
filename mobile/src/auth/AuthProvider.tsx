import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { useDatabase } from "../db/DatabaseProvider";
import {
  claimLocalData,
  eraseLocalData,
  unsentChanges,
} from "../store/account";
import { confirmErase } from "./confirmErase";
import * as session from "./session";

/** Loading until the stored session is checked at start. */
export type AuthState = { kind: "loading" } | session.Session;

export type Auth = {
  state: AuthState;
  /**
   * Gives the result, so the sign-in screen can show its message. It asks
   * before another account erases unsent changes; a no gives `cancelled`.
   */
  signIn: () => Promise<session.SignInResult>;
  /** Also erases the local data. */
  signOut: () => Promise<void>;
  /** Signs out after a sync's 401, keeping the local data. */
  expire: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

const SIGNED_OUT: session.Session = { kind: "signedOut" };

/** Needs the database and TanStack Query's provider above it. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const db = useDatabase();
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ kind: "loading" });

  // Runs before the state becomes signed in, so no screen ever shows another
  // account's applications, from the database or from the cache, which
  // outlives expire().
  const claim = useCallback(
    async (email: string) => {
      await claimLocalData(db, email);
      queryClient.clear();
    },
    [db, queryClient],
  );

  useEffect(() => {
    async function openSession() {
      try {
        const checked = await session.checkSession();
        if (checked.kind === "signedIn") await claim(checked.email);
        setState(checked);
      } catch (err) {
        // The app would otherwise stay on its loading screen.
        console.warn("Session check failed:", err);
        setState(SIGNED_OUT);
      }
    }
    void openSession();
  }, [claim]);

  // The account's own changes stay. Copies alone are erased without asking:
  // the server has them too.
  const mayReplaceData = useCallback(
    async (email: string) => {
      const unsent = await unsentChanges(db);
      if (unsent.email === email) return true;
      if (unsent.waiting === 0 && unsent.problems === 0) return true;
      return confirmErase(unsent);
    },
    [db],
  );

  const signIn = useCallback(async (): Promise<session.SignInResult> => {
    const result = await session.signIn(mayReplaceData);
    if (result.kind === "signedIn") {
      try {
        await claim(result.email);
      } catch (err) {
        console.warn("Claiming the local data failed:", err);
        return { kind: "failed" };
      }
      setState({ kind: "signedIn", email: result.email });
    }
    return result;
  }, [claim, mayReplaceData]);

  const signOut = useCallback(async () => {
    try {
      await session.signOut();
    } catch (err) {
      // A token left behind is overwritten by the next sign-in.
      console.warn("Sign-out failed:", err);
    }
    try {
      await eraseLocalData(db);
    } catch (err) {
      // Data left behind is erased when another account signs in.
      console.warn("Erasing the local data failed:", err);
    }
    // After the erase, so a query that runs again finds nothing.
    queryClient.clear();
    setState(SIGNED_OUT);
  }, [db, queryClient]);

  const expire = useCallback(async () => {
    try {
      await session.expireSession();
    } catch (err) {
      // With the token left behind, the next start's sync gets a 401 again.
      console.warn("Erasing the session failed:", err);
    }
    setState(SIGNED_OUT);
  }, []);

  const auth = useMemo(
    () => ({ state, signIn, signOut, expire }),
    [state, signIn, signOut, expire],
  );
  return <AuthContext value={auth}>{children}</AuthContext>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside AuthProvider");
  return auth;
}
