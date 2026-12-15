import { useQueryClient } from "@tanstack/react-query";
import * as Network from "expo-network";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { AppState } from "react-native";

import type { SyncRequest, SyncResponse } from "../../../shared/sync.js";
import { ApiError, apiFetch } from "../api";
import { useAuth } from "../auth/AuthProvider";
import { getSession } from "../auth/storage";
import { useDatabase } from "../db/DatabaseProvider";
import { getMeta } from "../store/meta";
import { APPLICATIONS } from "../store/queries";
import { syncOnce } from "./engine";
import { createScheduler, type Scheduler, type SyncState } from "./scheduler";

export type Sync = {
  state: SyncState;
  /** Syncs now and resolves when the sync ends, however it ends. */
  syncNow: () => Promise<void>;
};

const SyncContext = createContext<Sync | null>(null);

// Signed out, or just signed in, before its scheduler is there.
const IDLE: SyncState = {
  running: false,
  slow: false,
  lastResult: null,
  lastSyncAt: null,
};

async function send(body: SyncRequest): Promise<SyncResponse> {
  const stored = await getSession();
  // The server would refuse it too.
  if (!stored) throw new ApiError(401, "No stored session");
  return apiFetch<SyncResponse>("/api/sync", {
    method: "POST",
    token: stored.token,
    body,
  });
}

/**
 * Keeps the local data in sync while signed in and in the foreground. Needs
 * the database, TanStack Query's provider and AuthProvider above it.
 */
export function SyncProvider({ children }: { children: ReactNode }) {
  const { state: auth, expire } = useAuth();
  const email = auth.kind === "signedIn" ? auth.email : null;
  const db = useDatabase();
  const queryClient = useQueryClient();
  const [scheduler, setScheduler] = useState<Scheduler | null>(null);

  // Each sign-in gets a scheduler of its own.
  useEffect(() => {
    if (email === null) return;
    let signedOut = false;

    const run = async (onSlow: () => void) => {
      const result = await syncOnce(db, { email, send, onSlow });
      if (result === "synced") {
        // Waits for the screens' queries, so none shows the old data under
        // "synced".
        await queryClient.invalidateQueries({ queryKey: [APPLICATIONS] });
      }
      // A 401 that comes after a sign-out is about the old token, and
      // expire() would erase the session of a new sign-in.
      if (result === "signedOut" && !signedOut) await expire();
      return result;
    };

    const open = async () => {
      // Without it, the sync bar only says "not synced yet".
      const lastSyncAt = await getMeta(db, "lastSyncAt").catch(() => null);
      if (!signedOut) setScheduler(createScheduler(run, lastSyncAt));
    };
    void open();

    return () => {
      signedOut = true;
      setScheduler(null);
    };
  }, [email, db, queryClient, expire]);

  useEffect(() => {
    if (!scheduler) return;
    const inForeground = () => AppState.currentState !== "background";
    if (inForeground()) scheduler.start();

    const appState = AppState.addEventListener("change", (status) => {
      if (status === "active") scheduler.start();
      else scheduler.stop();
    });

    // Android sends an event at every change of the connection, its signal
    // included, but none while there's no network. So it counts as
    // unreachable until the first event: opened offline, that one is the
    // network coming back.
    let reachable = false;
    const network = Network.addNetworkStateListener((state) => {
      const wasReachable = reachable;
      reachable = state.isInternetReachable ?? false;
      if (reachable && !wasReachable && inForeground()) {
        void scheduler.request();
      }
    });

    return () => {
      scheduler.stop();
      appState.remove();
      network.remove();
    };
  }, [scheduler]);

  const state = useSyncExternalStore(
    scheduler?.subscribe ?? subscribeToNothing,
    scheduler?.getState ?? getIdle,
  );
  const syncNow = useCallback(async () => {
    await scheduler?.request();
  }, [scheduler]);

  const sync = useMemo(() => ({ state, syncNow }), [state, syncNow]);
  return <SyncContext value={sync}>{children}</SyncContext>;
}

function subscribeToNothing() {
  return () => {};
}

function getIdle(): SyncState {
  return IDLE;
}

export function useSync(): Sync {
  const sync = useContext(SyncContext);
  if (!sync) throw new Error("useSync must be used inside SyncProvider");
  return sync;
}
