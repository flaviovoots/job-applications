import { Link } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { ApplicationSummary } from "../../../shared/api.js";
import { useAuth } from "../auth/AuthProvider";
import { StatusBadge } from "../components/StatusBadge";
import { useApplicationList } from "../store/queries";
import { SyncBar } from "../sync/SyncBar";
import { useSync } from "../sync/SyncProvider";
import { usePullToRefresh } from "../sync/usePullToRefresh";
import { BACKGROUND, BORDER, SPACING, TEXT_COLORS } from "../theme";
import { useMarkInteractive } from "../useMarkInteractive";

/**
 * The active applications from the phone's database. The layout opens it
 * only when signed in.
 */
export default function Index() {
  const { data: applications, isError } = useApplicationList();
  const { state } = useSync();
  const pullToRefresh = usePullToRefresh();
  // The list runs under the system's navigation bar.
  const { bottom } = useSafeAreaInsets();
  useMarkInteractive(applications !== undefined);

  // Before the first sync ends, the server may have applications that the
  // phone doesn't know of. `lastSyncAt` is from a sync that worked, in this
  // run of the app or an earlier one.
  const synced = state.lastResult !== null || state.lastSyncAt !== null;
  let emptyText = "Loading applications…";
  if (isError) emptyText = "Couldn't read the applications.";
  else if (applications && synced) emptyText = "No applications yet.";

  return (
    <View style={styles.screen}>
      <SyncBar />
      <FlatList
        testID="applications"
        data={applications}
        keyExtractor={(application) => application.id}
        renderItem={({ item }) => <Row application={item} />}
        ListEmptyComponent={<Text style={styles.empty}>{emptyText}</Text>}
        ListFooterComponent={<Account />}
        {...pullToRefresh}
        contentContainerStyle={{ paddingBottom: bottom }}
      />
    </View>
  );
}

function Row({ application }: { application: ApplicationSummary }) {
  return (
    <Link href={`/applications/${application.id}`} asChild>
      <Pressable android_ripple={{ color: BORDER }} style={styles.row}>
        <View style={styles.rowText}>
          <Text style={styles.company}>{application.company}</Text>
          <Text style={styles.role}>{application.role}</Text>
        </View>
        <StatusBadge status={application.status} />
      </Pressable>
    </Link>
  );
}

// Below the rows until Stage M5's menu takes Sign out.
function Account() {
  const { state, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const email = state.kind === "signedIn" ? state.email : "";

  // Waits for the server, up to Render's cold start.
  async function handleSignOut() {
    setBusy(true);
    try {
      await signOut();
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.account}>
      <Text style={styles.email}>{`Signed in as ${email}`}</Text>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => void handleSignOut()}
        style={({ pressed }) => [
          styles.button,
          (busy || pressed) && styles.buttonDimmed,
        ]}
      >
        <Text style={styles.buttonText}>Sign out</Text>
      </Pressable>
      <Link href="/runtime-check" style={styles.link}>
        Runtime check
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },
  row: {
    flexDirection: "row",
    gap: SPACING.medium,
    padding: SPACING.medium,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
  },
  // Takes the width the badge leaves, so a long name wraps.
  rowText: {
    flex: 1,
  },
  company: {
    fontSize: 16,
    fontWeight: "600",
    color: TEXT_COLORS.normal,
  },
  role: {
    fontSize: 14,
    color: TEXT_COLORS.muted,
  },
  empty: {
    padding: SPACING.medium,
    fontSize: 16,
    color: TEXT_COLORS.muted,
  },
  account: {
    padding: SPACING.medium,
    gap: SPACING.medium,
  },
  email: {
    fontSize: 16,
    color: TEXT_COLORS.normal,
  },
  button: {
    alignSelf: "flex-start",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: TEXT_COLORS.link,
  },
  buttonDimmed: {
    opacity: 0.6,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "600",
    color: TEXT_COLORS.link,
  },
  link: {
    alignSelf: "flex-start",
    paddingVertical: SPACING.small,
    fontSize: 16,
    color: TEXT_COLORS.link,
  },
});
