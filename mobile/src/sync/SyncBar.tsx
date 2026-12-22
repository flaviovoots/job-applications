import { type Href, Link } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { localDay } from "../../../shared/dates.js";
import { type QueueCounts, useQueueCounts } from "../store/queries";
import { SPACING, TEXT_COLORS } from "../theme";
import type { SyncResult } from "./engine";
import type { SyncState } from "./scheduler";
import { useSync } from "./SyncProvider";

const MINUTE = 60 * 1_000;

/**
 * One line under the header: the changes waiting, or how the last sync went
 * and when one worked. Refused changes add a link to their screen.
 */
export function SyncBar() {
  const { state } = useSync();
  const { waiting, problems } = useQueueCounts().data ?? NONE;
  const now = useMinutesSince(state.lastSyncAt);

  return (
    <View style={styles.bar}>
      <Text numberOfLines={1} style={styles.text}>
        {barText(state, waiting, now)}
      </Text>
      {problems > 0 ? (
        // The cast goes when the screen's route file is added.
        <Link href={"/sync-problems" as Href} style={styles.link}>
          {`Sync problems (${problems})`}
        </Link>
      ) : null}
    </View>
  );
}

// Until the counts are read, or when they can't be.
const NONE: QueueCounts = { waiting: 0, problems: 0 };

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
  waiting: number,
  now: number,
): string {
  if (slow) return "Waking server…";
  if (waiting > 0) {
    const text = `${waiting} ${waiting === 1 ? "change" : "changes"} waiting`;
    if (lastResult === "offline") return `${text} · offline`;
    if (lastResult === "failed") return `${text} · sync failed`;
    return text;
  }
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
    flexDirection: "row",
    gap: SPACING.small,
    paddingHorizontal: SPACING.medium,
    backgroundColor: "#f3f4f6",
  },
  // Takes the width the link leaves, and is cut short rather than it.
  text: {
    flex: 1,
    paddingVertical: 6,
    fontSize: 14,
    color: TEXT_COLORS.muted,
  },
  link: {
    paddingVertical: 6,
    fontSize: 14,
    color: TEXT_COLORS.link,
  },
});
