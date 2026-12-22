import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Pressable, StyleSheet, Text } from "react-native";

import { displayDay, formatDay, todayLocal } from "../../../shared/dates.js";
import { BORDER, SPACING, TEXT_COLORS } from "../theme";
import { FormField } from "./FormField";

/**
 * A calendar day (YYYY-MM-DD, or "" when empty), which Android's own dialog
 * changes or clears. No day after today can be picked.
 */
export function DateField({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const text = value === "" ? "Not set" : displayDay(value);

  // The dialog runs in UTC, where a day alone is midnight, so no time zone
  // moves it. Today is still the phone's own.
  function openDialog() {
    const today = todayLocal();
    DateTimePickerAndroid.open({
      mode: "date",
      value: new Date(value === "" ? today : value),
      maximumDate: new Date(today),
      timeZoneName: "UTC",
      neutralButton: { label: "Clear" },
      onValueChange: (_event, date) => onChange(formatDay(date)),
      onNeutralButtonPress: () => onChange(""),
    });
  }

  return (
    <FormField label={label} error={error}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${text}`}
        onPress={openDialog}
        style={styles.button}
      >
        <Text style={value === "" ? styles.empty : styles.day}>{text}</Text>
      </Pressable>
    </FormField>
  );
}

const styles = StyleSheet.create({
  button: {
    padding: SPACING.small + 4,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 6,
  },
  day: {
    fontSize: 16,
    color: TEXT_COLORS.normal,
  },
  empty: {
    fontSize: 16,
    color: TEXT_COLORS.muted,
  },
});
