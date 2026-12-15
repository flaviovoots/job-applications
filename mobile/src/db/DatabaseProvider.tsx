import * as SplashScreen from "expo-splash-screen";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { StyleSheet, Text, View } from "react-native";

import type { Db } from "./adapter";
import { openDatabase } from "./expoSqlite";

type OpenState =
  | { kind: "opening" }
  | { kind: "open"; db: Db }
  | { kind: "failed"; message: string };

const DatabaseContext = createContext<Db | null>(null);

/**
 * Opens the phone's database at start. It renders nothing until then, so the
 * splash screen stays up, and the layout hides it later. Nothing works
 * without the database, so a failed open shows its error in the app's place.
 */
export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<OpenState>({ kind: "opening" });
  const failed = state.kind === "failed";

  useEffect(() => {
    openDatabase().then(
      (db) => setState({ kind: "open", db }),
      (err: unknown) =>
        setState({
          kind: "failed",
          message: err instanceof Error ? err.message : String(err),
        }),
    );
  }, []);

  useEffect(() => {
    if (failed) SplashScreen.hide();
  }, [failed]);

  if (state.kind === "opening") return null;
  if (state.kind === "failed") {
    return (
      <View style={styles.screen}>
        <Text accessibilityRole="alert" style={styles.title}>
          Couldn't open the local database.
        </Text>
        <Text selectable style={styles.message}>
          {state.message}
        </Text>
      </View>
    );
  }
  return <DatabaseContext value={state.db}>{children}</DatabaseContext>;
}

export function useDatabase(): Db {
  const db = useContext(DatabaseContext);
  if (!db) throw new Error("useDatabase must be used inside DatabaseProvider");
  return db;
}

const styles = StyleSheet.create({
  // Centered, since no header keeps it clear of the status bar here.
  screen: {
    flex: 1,
    justifyContent: "center",
    padding: 16,
    gap: 8,
    backgroundColor: "#ffffff",
  },
  title: {
    fontSize: 16,
    fontWeight: "600",
    color: "#b91c1c",
  },
  message: {
    fontSize: 16,
    color: "#111827",
  },
});
