import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { nextAppliedDate } from "../../../shared/appliedDateRule.js";
import { todayLocal } from "../../../shared/dates.js";
import { FIELD_LABELS, type Status } from "../../../shared/fields.js";
import type { SyncApplication } from "../../../shared/sync.js";
import { editApplication, toFormValues } from "../store/edits";
import { useSave } from "../sync/useSave";
import { SPACING, TEXT_COLORS } from "../theme";
import { Button } from "./Button";
import { StatusChoices } from "./Choices";
import { DateField } from "./DateField";
import { ErrorText } from "./ErrorText";

/**
 * The detail page's status and applied date, saved on their own. The page
 * keys it on the two stored values, so a change to them starts it again, and
 * any other change leaves a choice not yet saved alone.
 */
export function QuickStatus({ application }: { application: SyncApplication }) {
  const stored = toFormValues(application);
  const [status, setStatus] = useState(stored.status);
  const [appliedDate, setAppliedDate] = useState(stored.appliedDate);
  const [refused, setRefused] = useState<string | null>(null);
  const { saving, message, save } = useSave();
  const changed =
    status !== stored.status || appliedDate !== stored.appliedDate;

  // The applied date rule, as in the form.
  function chooseStatus(next: string) {
    const today = todayLocal();
    setStatus(next);
    setAppliedDate((current) =>
      nextAppliedDate(next as Status, current, today),
    );
  }

  async function handleSave() {
    const edit = editApplication(
      application,
      { ...stored, status, appliedDate },
      new Date(),
    );
    // Neither control gives a value the checks refuse, but a phone whose
    // clock was set back since the date was picked does.
    setRefused(edit.ok ? null : Object.values(edit.errors).join("\n"));
    if (edit.ok) await save(edit.ops);
  }

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        Change status
      </Text>
      <StatusChoices value={status} onChange={chooseStatus} />
      <DateField
        label={FIELD_LABELS.appliedDate}
        value={appliedDate}
        onChange={setAppliedDate}
      />
      <ErrorText message={refused ?? message} />
      <Button
        main
        title="Save status"
        disabled={!changed || saving}
        onPress={() => void handleSave()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: SPACING.medium,
  },
  heading: {
    fontSize: 18,
    fontWeight: "600",
    color: TEXT_COLORS.normal,
  },
});
