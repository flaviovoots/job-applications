import { Pressable, StyleSheet, Text, View } from "react-native";

import {
  FIELD_LABELS,
  STATUS_LABELS,
  STATUSES,
  WORK_MODE_LABELS,
  WORK_MODES,
} from "../../../shared/fields.js";
import { BACKGROUND, BORDER, SPACING, TEXT_COLORS } from "../theme";
import { FormField } from "./FormField";

type Props = {
  /** The one checked. */
  value: string;
  onChange: (value: string) => void;
  error?: string;
};

type Option = { value: string; label: string };

const STATUS_OPTIONS: Option[] = STATUSES.map((status) => ({
  value: status,
  label: STATUS_LABELS[status],
}));

// "" is a form's empty field.
const WORK_MODE_OPTIONS: Option[] = [
  { value: "", label: "Not set" },
  ...WORK_MODES.map((mode) => ({ value: mode, label: WORK_MODE_LABELS[mode] })),
];

export function StatusChoices(props: Props) {
  return (
    <Choices label={FIELD_LABELS.status} options={STATUS_OPTIONS} {...props} />
  );
}

export function WorkModeChoices(props: Props) {
  return (
    <Choices
      label={FIELD_LABELS.workMode}
      options={WORK_MODE_OPTIONS}
      {...props}
    />
  );
}

// A label over a wrapping row of choices, one of them checked.
function Choices({
  label,
  options,
  value,
  onChange,
  error,
}: Props & { label: string; options: Option[] }) {
  return (
    <FormField label={label} error={error}>
      <View accessibilityRole="radiogroup" style={styles.row}>
        {options.map((option) => {
          const checked = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked }}
              onPress={() => onChange(option.value)}
              style={[styles.choice, checked && styles.checked]}
            >
              <Text style={[styles.text, checked && styles.checkedText]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </FormField>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.small,
  },
  choice: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 6,
    backgroundColor: BACKGROUND,
  },
  checked: {
    borderColor: TEXT_COLORS.link,
    backgroundColor: TEXT_COLORS.link,
  },
  text: {
    fontSize: 16,
    color: TEXT_COLORS.normal,
  },
  checkedText: {
    color: BACKGROUND,
  },
});
