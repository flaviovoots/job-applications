import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { SPACING, TEXT_COLORS } from "../theme";

/** A form's field: its label, the control, and the field's message under it. */
export function FormField({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: SPACING.small,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: TEXT_COLORS.normal,
  },
  error: {
    fontSize: 14,
    color: TEXT_COLORS.error,
  },
});
