import { Link } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useAuth } from "../auth/AuthProvider";
import { Button } from "../components/Button";
import { ErrorText } from "../components/ErrorText";
import { useQueueCounts } from "../store/queries";
import { SPACING, TEXT_COLORS } from "../theme";
import { useMarkInteractive } from "../useMarkInteractive";

// The web app's messages.
const MESSAGES = {
  refused: "This Google account is not allowed to use this app.",
  failed: "Sign-in failed. Try again.",
};

export default function SignIn() {
  const { state, signIn } = useAuth();
  // Only a sync's 401 signs out with changes waiting: Sign out erases them.
  const waiting = useQueueCounts().data?.waiting ?? 0;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // The layout opens this screen under the splash screen while the session
  // is checked.
  useMarkInteractive(state.kind !== "loading");

  async function handlePress() {
    setBusy(true);
    setMessage(null);
    try {
      const result = await signIn();
      // Signed in, the layout's guard leaves this screen; closing the
      // sheet needs no message.
      if (result.kind === "refused" || result.kind === "failed") {
        setMessage(MESSAGES[result.kind]);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        Job Applications Tracker
      </Text>
      {waiting > 0 ? (
        <Text style={styles.waiting}>
          {waiting === 1
            ? "Signed out. 1 change is waiting; sign in to send it."
            : `Signed out. ${waiting} changes are waiting; sign in to send them.`}
        </Text>
      ) : null}
      <Button
        main
        title="Sign in with Google"
        disabled={busy}
        onPress={() => void handlePress()}
      />
      <ErrorText message={message} />
      <Link href="/runtime-check" style={styles.link}>
        Runtime check
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: SPACING.medium,
    gap: SPACING.medium,
  },
  title: {
    fontSize: 24,
    fontWeight: "600",
  },
  waiting: {
    fontSize: 16,
    color: TEXT_COLORS.normal,
  },
  link: {
    alignSelf: "flex-start",
    paddingVertical: SPACING.small,
    fontSize: 16,
    color: TEXT_COLORS.link,
  },
});
