import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { nextAppliedDate } from "../../../shared/appliedDateRule.js";
import { todayLocal } from "../../../shared/dates.js";
import { FIELD_LABELS, type Status } from "../../../shared/fields.js";
import type { SyncApplication } from "../../../shared/sync.js";
import { editApplication, type FormValues, toFormValues } from "../store/edits";
import { useQueueChange } from "../sync/useQueueChange";
import { NOT_SAVED } from "../sync/useSave";
import { SPACING, TEXT_COLORS } from "../theme";
import { Button } from "./Button";
import { StatusChoices } from "./Choices";
import { DateField } from "./DateField";
import { ErrorText } from "./ErrorText";

type Choice = Pick<FormValues, "status" | "appliedDate">;

function differ(a: Choice, b: Choice): boolean {
  return a.status !== b.status || a.appliedDate !== b.appliedDate;
}

/**
 * The detail page's status and applied date, saved on their own. A change to
 * the two stored values starts it again, and any other change leaves a choice
 * not yet saved alone.
 */
export function QuickStatus({ application }: { application: SyncApplication }) {
  const values = toFormValues(application);
  const stored: Choice = {
    status: values.status,
    appliedDate: values.appliedDate,
  };
  const [choice, setChoice] = useState(stored);
  const [lastStored, setLastStored] = useState(stored);
  // The choice being saved, until the page shows it as stored.
  const [sent, setSent] = useState<Choice | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const queueChange = useQueueChange();

  if (differ(stored, lastStored)) {
    setLastStored(stored);
    setSent(null);
    setMessage(null);
    // A save can wait for a sync that is writing. A choice made meanwhile is
    // newer than the save that just landed, so it stays, to be saved next.
    if (sent === null || !differ(choice, sent)) setChoice(stored);
  }

  // The applied date rule, as in the form.
  function chooseStatus(next: string) {
    const today = todayLocal();
    setChoice((current) => ({
      status: next,
      appliedDate: nextAppliedDate(next as Status, current.appliedDate, today),
    }));
  }

  async function handleSave() {
    const edit = editApplication(
      application,
      { ...values, ...choice },
      new Date(),
    );
    // Neither control gives a value the checks refuse, but a phone whose
    // clock was set back since the date was picked does.
    if (!edit.ok) {
      setMessage(Object.values(edit.errors).join("\n"));
      return;
    }
    setMessage(null);
    setSent(choice);
    try {
      await queueChange(edit.ops);
    } catch {
      setSent(null);
      setMessage(NOT_SAVED);
    }
  }

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        Change status
      </Text>
      <StatusChoices value={choice.status} onChange={chooseStatus} />
      <DateField
        label={FIELD_LABELS.appliedDate}
        value={choice.appliedDate}
        onChange={(appliedDate) =>
          setChoice((current) => ({ ...current, appliedDate }))
        }
      />
      <ErrorText message={message} />
      <Button
        main
        title="Save status"
        disabled={!differ(choice, stored) || sent !== null}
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
