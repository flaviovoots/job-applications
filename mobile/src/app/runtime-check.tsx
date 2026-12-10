import { ScrollView, StyleSheet, Text, View } from "react-native";
import { runRuntimeChecks } from "../runtimeCheck";

// Runs the runtime checks on the phone's engine and shows each result, with
// the value the engine gave or, for a failure, what went wrong.
export default function RuntimeCheck() {
  const results = runRuntimeChecks();

  return (
    <ScrollView contentContainerStyle={styles.list}>
      {results.map((result) => (
        <View key={result.name} style={styles.row}>
          <View style={styles.heading}>
            <Text style={styles.name}>{result.name}</Text>
            <Text style={result.pass ? styles.pass : styles.fail}>
              {result.pass ? "Pass" : "Fail"}
            </Text>
          </View>
          <Text style={styles.detail}>{result.detail}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: {
    padding: 16,
  },
  row: {
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#d1d5db",
  },
  heading: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  name: {
    fontSize: 16,
    fontWeight: "600",
  },
  pass: {
    fontSize: 16,
    fontWeight: "600",
    color: "#15803d",
  },
  fail: {
    fontSize: 16,
    fontWeight: "600",
    color: "#b91c1c",
  },
  detail: {
    marginTop: 4,
    fontFamily: "monospace",
    color: "#4b5563",
  },
});
