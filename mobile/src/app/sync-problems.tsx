import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  FIELD_LABELS,
  WRITABLE_FIELDS,
  type WritableField,
} from "../../../shared/fields.js";
import type { Op } from "../../../shared/sync.js";
import { Button } from "../components/Button";
import { ErrorText } from "../components/ErrorText";
import { useDatabase } from "../db/DatabaseProvider";
import { displayValue } from "../store/displayValue";
import { dismissProblem, type SyncProblem } from "../store/problems";
import { refreshLocalData, useSyncProblems } from "../store/queries";
import { NOT_SAVED } from "../sync/useSave";
import { BACKGROUND, BORDER, SPACING, TEXT_COLORS } from "../theme";

/**
 * The changes the server refused, the newest first, each with the text that
 * was typed until it's dismissed.
 */
export default function SyncProblems() {
  const { data: problems, isError } = useSyncProblems();
  // The page runs under the system's navigation bar.
  const { bottom } = useSafeAreaInsets();

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.page,
        { paddingBottom: SPACING.medium + bottom },
      ]}
    >
      {problems?.map((problem) => (
        <Problem key={problem.id} problem={problem} />
      ))}
      {problems?.length === 0 && (
        <Text style={styles.muted}>No sync problems.</Text>
      )}
      {isError && !problems && (
        <Text style={styles.muted}>{"Couldn't read the sync problems."}</Text>
      )}
    </ScrollView>
  );
}

function Problem({ problem }: { problem: SyncProblem }) {
  const db = useDatabase();
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const { tried, values } = describeOp(problem.op);

  async function dismiss() {
    setMessage(null);
    try {
      await dismissProblem(db, problem.id);
      await refreshLocalData(queryClient);
    } catch {
      setMessage(NOT_SAVED);
    }
  }

  return (
    <View testID="sync-problem" style={styles.problem}>
      <Text accessibilityRole="header" style={styles.application}>
        {problem.application}
      </Text>
      <Text style={styles.text}>{tried}</Text>
      <Text style={styles.reason}>{problem.message}</Text>
      {values.map(({ label, text }) => (
        <View key={label ?? ""}>
          {label === null ? null : <Text style={styles.label}>{label}</Text>}
          <Text selectable style={styles.text}>
            {text}
          </Text>
        </View>
      ))}
      <ErrorText message={message} />
      <Button title="Dismiss" onPress={() => void dismiss()} />
    </View>
  );
}

type Tried = {
  tried: string;
  /** What was typed or chosen; labeled when there can be several. */
  values: { label: string | null; text: string }[];
};

// What the refused change tried to do, in the app's own words.
function describeOp(op: Op): Tried {
  switch (op.type) {
    case "create":
      return {
        tried: "Add application",
        values: WRITABLE_FIELDS.flatMap((field) => {
          const text = displayValue(field, op.fields[field]);
          return text === null ? [] : [{ label: FIELD_LABELS[field], text }];
        }),
      };
    case "set":
      return op.to === null
        ? { tried: `Clear ${inSentence(op.field)}`, values: [] }
        : changed(op.field, op.to);
    case "status":
      return changed("status", op.to);
    case "trash":
      return { tried: "Move to Trash", values: [] };
    case "dismissConflict":
      return { tried: "Dismiss a notice", values: [] };
    case "noteAdd":
      return { tried: "Add note", values: [{ label: null, text: op.body }] };
    case "noteEdit":
      return { tried: "Edit note", values: [{ label: null, text: op.to }] };
    case "noteDelete":
      return { tried: "Delete note", values: [] };
  }
}

function changed(field: WritableField, to: string): Tried {
  return {
    tried: `Change ${inSentence(field)}`,
    values: [{ label: null, text: displayValue(field, to) ?? "" }],
  };
}

// "Job URL" as "job URL".
function inSentence(field: WritableField): string {
  const label = FIELD_LABELS[field];
  return label[0].toLowerCase() + label.slice(1);
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },
  page: {
    padding: SPACING.medium,
    gap: SPACING.medium,
  },
  problem: {
    gap: SPACING.small,
    padding: SPACING.medium,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 6,
  },
  application: {
    fontSize: 18,
    fontWeight: "600",
    color: TEXT_COLORS.normal,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: TEXT_COLORS.normal,
  },
  text: {
    fontSize: 16,
    color: TEXT_COLORS.normal,
  },
  reason: {
    fontSize: 16,
    color: TEXT_COLORS.error,
  },
  muted: {
    fontSize: 16,
    color: TEXT_COLORS.muted,
  },
});
