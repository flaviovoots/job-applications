import { StyleSheet, Text } from "react-native";

import { TEXT_COLORS } from "../theme";

/**
 * "n / limit" under a long text, red once n is over the limit. Saving still
 * checks the length.
 */
export function CharCounter({ n, limit }: { n: number; limit: number }) {
  return (
    <Text style={[styles.counter, n > limit && styles.over]}>
      {`${n.toLocaleString("en-US")} / ${limit.toLocaleString("en-US")}`}
    </Text>
  );
}

const styles = StyleSheet.create({
  counter: {
    textAlign: "right",
    fontSize: 14,
    color: TEXT_COLORS.muted,
  },
  over: {
    color: TEXT_COLORS.error,
  },
});
