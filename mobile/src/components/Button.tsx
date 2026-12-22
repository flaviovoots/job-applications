import { Pressable, StyleSheet, Text } from "react-native";

import { BACKGROUND, TEXT_COLORS } from "../theme";

/** A button as wide as its title: filled when it's a screen's main one. */
export function Button({
  title,
  onPress,
  disabled = false,
  main = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  main?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        main && styles.main,
        (disabled || pressed) && styles.dimmed,
      ]}
    >
      <Text style={[styles.text, main && styles.mainText]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: "flex-start",
    // In a row too, a long title wraps.
    maxWidth: "100%",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: TEXT_COLORS.link,
  },
  main: {
    backgroundColor: TEXT_COLORS.link,
  },
  dimmed: {
    opacity: 0.6,
  },
  text: {
    fontSize: 16,
    fontWeight: "600",
    color: TEXT_COLORS.link,
  },
  mainText: {
    color: BACKGROUND,
  },
});
