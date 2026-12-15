import { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";

import { localDay } from "../../../shared/dates.js";
import type { SyncResult } from "./engine";
import type { SyncState } from "./scheduler";
import { useSync } from "./SyncProvider";

const MINUTE = 60 * 1_000;

/** One line under the header: how the last sync went, and when one worked. */
export function SyncBar() {
  const { state } = useSync();
  const now = useMinutesSince(state.lastSyncAt);

  return (
    <Text numberOfLines={1} style={styles.bar}>
      {barText(state, now)}
    </Text>
  );
}

// The time, renewed at each full minute since `at`, when the text changes.
function useMinutesSince(at: string | null): number {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (at === null) return;
    const age = Date.now() - Date.parse(at);
    const timer = setTimeout(() => setNow(Date.now()), MINUTE - (age % MINUTE));
    return () => clearTimeout(timer);
  }, [at, now]);

  return now;
}

// "All changes synced" already says what the time is about.
const RESULTS: Record<Exclude<SyncResult, "synced">, string> = {
  offline: "Offline",
  failed: "Sync failed",
  // For a moment, until the sign-in screen shows.
  signedOut: "Signed out",
};

function barText(
  { slow, lastResult, lastSyncAt }: SyncState,
  now: number,
): string {
  if (slow) return "Waking server…";
  // Later syncs keep the last one's text while they run.
  if (lastResult === null) return "Syncing…";

  const when = lastSyncAt === null ? null : timeAgo(lastSyncAt, now);
  if (lastResult === "synced") return `All changes synced · ${when}`;
  return `${RESULTS[lastResult]} · ${when ? `synced ${when}` : "not synced yet"}`;
}

// `now` can be before `at`: a sync just ended, or the phone's clock was set
// back. Both say "just now".
function timeAgo(at: string, now: number): string {
  const minutes = Math.floor((now - Date.parse(at)) / MINUTE);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours} h ago` : localDay(at);
}

const styles = StyleSheet.create({
  bar: {
    paddingVertical: 6,
    paddingHorizontal: 16,
    fontSize: 14,
    color: "#4b5563",
    backgroundColor: "#f3f4f6",
  },
});
