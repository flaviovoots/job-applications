import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import * as session from "./session";

/** Loading until the stored session is checked at start. */
export type AuthState = { kind: "loading" } | session.Session;

export type Auth = {
  state: AuthState;
  /** Gives the result, so the sign-in screen can show its message. */
  signIn: () => Promise<session.SignInResult>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

const SIGNED_OUT: session.Session = { kind: "signedOut" };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ kind: "loading" });

  useEffect(() => {
    session.checkSession().then(setState, (err: unknown) => {
      // The app would otherwise stay on its loading screen.
      console.warn("Session check failed:", err);
      setState(SIGNED_OUT);
    });
  }, []);

  const signIn = useCallback(async () => {
    const result = await session.signIn();
    if (result.kind === "signedIn") {
      setState({ kind: "signedIn", email: result.email });
    }
    return result;
  }, []);

  const signOut = useCallback(async () => {
    try {
      await session.signOut();
    } catch (err) {
      // A token left behind is overwritten by the next sign-in.
      console.warn("Sign-out failed:", err);
    }
    setState(SIGNED_OUT);
  }, []);

  const auth = useMemo(
    () => ({ state, signIn, signOut }),
    [state, signIn, signOut],
  );
  return <AuthContext value={auth}>{children}</AuthContext>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside AuthProvider");
  return auth;
}
