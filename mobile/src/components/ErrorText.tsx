import { StyleSheet, Text } from "react-native";

import { TEXT_COLORS } from "../theme";

/** What went wrong, beside the button that was tapped; nothing when null. */
export function ErrorText({ message }: { message: string | null }) {
  if (message === null) return null;
  return (
    <Text accessibilityRole="alert" style={styles.error}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  error: {
    fontSize: 16,
    color: TEXT_COLORS.error,
  },
});
