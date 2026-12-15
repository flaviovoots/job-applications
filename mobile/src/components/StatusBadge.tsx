import { StyleSheet, Text } from "react-native";

import { STATUS_LABELS, type Status } from "../../../shared/fields.js";
import { STATUS_BADGES } from "../theme";

/** A status's label in its badge colors. */
export function StatusBadge({ status }: { status: Status }) {
  return (
    <Text numberOfLines={1} style={[styles.badge, STATUS_BADGES[status]]}>
      {STATUS_LABELS[status]}
    </Text>
  );
}

const styles = StyleSheet.create({
  badge: {
    // As wide as its label, not as its container.
    alignSelf: "flex-start",
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 4,
    fontSize: 12,
    fontWeight: "500",
  },
});
