import { Link } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useAuth } from "../auth/AuthProvider";
import { useMarkInteractive } from "../useMarkInteractive";

// The web app's messages.
const MESSAGES = {
  refused: "This Google account is not allowed to use this app.",
  failed: "Sign-in failed. Try again.",
};

export default function SignIn() {
  const { state, signIn } = useAuth();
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
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => void handlePress()}
        style={({ pressed }) => [
          styles.button,
          (busy || pressed) && styles.buttonDimmed,
        ]}
      >
        <Text style={styles.buttonText}>Sign in with Google</Text>
      </Pressable>
      {message !== null ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {message}
        </Text>
      ) : null}
      <Link href="/runtime-check" style={styles.link}>
        Runtime check
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 16,
    gap: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: "600",
  },
  button: {
    alignSelf: "flex-start",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 6,
    backgroundColor: "#1d4ed8",
  },
  buttonDimmed: {
    opacity: 0.6,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#ffffff",
  },
  error: {
    fontSize: 16,
    color: "#b91c1c",
  },
  link: {
    alignSelf: "flex-start",
    paddingVertical: 8,
    fontSize: 16,
    color: "#1d4ed8",
  },
});
