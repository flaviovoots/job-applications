import { Link } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useAuth } from "../auth/AuthProvider";
import { useMarkInteractive } from "../useMarkInteractive";

// The signed-in screen until Stage M2's list replaces it. The layout opens
// it only when signed in.
export default function Index() {
  const { state, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const email = state.kind === "signedIn" ? state.email : "";
  useMarkInteractive(state.kind !== "loading");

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
    <View style={styles.screen}>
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
    padding: 16,
    gap: 16,
  },
  email: {
    fontSize: 16,
  },
  button: {
    alignSelf: "flex-start",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#1d4ed8",
  },
  buttonDimmed: {
    opacity: 0.6,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1d4ed8",
  },
  link: {
    alignSelf: "flex-start",
    paddingVertical: 8,
    fontSize: 16,
    color: "#1d4ed8",
  },
});
