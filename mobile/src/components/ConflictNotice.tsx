import { StyleSheet, Text, View } from "react-native";

import { FIELD_LABELS } from "../../../shared/fields.js";
import type { SyncApplication } from "../../../shared/sync.js";
import { displayValue } from "../store/displayValue";
import {
  dismissNotice,
  type FieldConflict,
  takeOtherValue,
} from "../store/edits";
import { useSave } from "../sync/useSave";
import { NOTICE_COLORS, SPACING, TEXT_COLORS } from "../theme";
import { Button } from "./Button";
import { ErrorText } from "./ErrorText";

// Too long for a sentence or a button, so the text shows on its own.
const LONG_FIELDS: ReadonlySet<FieldConflict["field"]> = new Set([
  "nextStep",
  "jobDescription",
  "coverLetter",
]);

/**
 * A field changed both on this phone and elsewhere: it names the value that
 * was replaced, to take it back or not. Both answers remove the notice.
 */
export function ConflictNotice({
  application,
  conflict,
}: {
  application: SyncApplication;
  conflict: FieldConflict;
}) {
  const { saving, message, save } = useSave();
  const { field } = conflict;
  const label = FIELD_LABELS[field];
  const other = displayValue(field, conflict.other);
  const long = LONG_FIELDS.has(field);

  let text = `${label} was also cleared elsewhere.`;
  let use = "Clear it";
  if (other !== null) {
    text = `${label} was also changed elsewhere to${long ? ":" : ` ${other}.`}`;
    use = long ? "Use that text" : `Use ${other}`;
  }

  return (
    <View style={styles.notice}>
      <Text style={styles.text}>{text}</Text>
      {long && other !== null ? (
        <Text selectable style={styles.text}>
          {other}
        </Text>
      ) : null}
      <ErrorText message={message} />
      <View style={styles.buttons}>
        <Button
          title={use}
          disabled={saving}
          onPress={() =>
            void save(takeOtherValue(application, conflict, new Date()))
          }
        />
        <Button
          title="Dismiss"
          disabled={saving}
          onPress={() =>
            void save(dismissNotice(application, conflict, new Date()))
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    gap: SPACING.small,
    padding: SPACING.medium,
    borderWidth: 1,
    borderRadius: 6,
    ...NOTICE_COLORS,
  },
  text: {
    fontSize: 16,
    color: TEXT_COLORS.normal,
  },
  buttons: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.small,
  },
});
