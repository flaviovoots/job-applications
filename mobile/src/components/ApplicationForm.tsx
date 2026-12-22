import { useHeaderHeight } from "expo-router/react-navigation";
import { type ReactNode, useState } from "react";
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  TextInput,
  type TextInputProps,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { nextAppliedDate } from "../../../shared/appliedDateRule.js";
import { cleanBullets } from "../../../shared/bullets.js";
import { todayLocal } from "../../../shared/dates.js";
import {
  FIELD_LABELS,
  LIMITS,
  MESSAGES,
  type Status,
  type WritableField,
} from "../../../shared/fields.js";
import type { Edit, FormValues } from "../store/edits";
import { SyncBar } from "../sync/SyncBar";
import { useSave } from "../sync/useSave";
import { BACKGROUND, BORDER, SPACING, TEXT_COLORS } from "../theme";
import { Button } from "./Button";
import { CharCounter } from "./CharCounter";
import { StatusChoices, WorkModeChoices } from "./Choices";
import { DateField } from "./DateField";
import { ErrorText } from "./ErrorText";
import { FormField } from "./FormField";

/**
 * An application's eleven fields in the web form's order. Save queues what
 * `toEdit` makes of them; until that works, the form stays as it was typed.
 */
export function ApplicationForm({
  initial,
  toEdit,
  onSaved,
}: {
  /** Read once, when the form opens. */
  initial: FormValues;
  toEdit: (values: FormValues, now: Date) => Edit;
  /** Leaves the form. */
  onSaved: () => void;
}) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { saving, message, save } = useSave();
  const headerHeight = useHeaderHeight();
  // The form runs under the system's navigation bar.
  const { bottom } = useSafeAreaInsets();

  function setValue(field: WritableField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  // The applied date rule, as in the web form.
  function setStatus(status: string) {
    const today = todayLocal();
    setValues((current) => ({
      ...current,
      status,
      appliedDate: nextAppliedDate(
        status as Status,
        current.appliedDate,
        today,
      ),
    }));
  }

  async function handleSave() {
    const edit = toEdit(values, new Date());
    setErrors(edit.ok ? {} : edit.errors);
    if (edit.ok && (await save(edit.ops))) onSaved();
  }

  // A label, its input and, below it, the field's message.
  function textField(
    field: WritableField,
    props?: TextInputProps,
    counter?: ReactNode,
  ) {
    return (
      <FormField label={FIELD_LABELS[field]} error={errors[field]}>
        <TextInput
          accessibilityLabel={FIELD_LABELS[field]}
          value={values[field]}
          onChangeText={(text) => setValue(field, text)}
          {...props}
          style={[styles.input, props?.multiline && styles.longInput]}
        />
        {counter}
      </FormField>
    );
  }

  return (
    <View style={styles.screen}>
      <SyncBar />
      {/* The app draws under the system bars, so Android doesn't shrink the
          window for the keyboard. */}
      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={headerHeight}
        style={styles.screen}
      >
        <ScrollView
          testID="application-form"
          // A tap on a choice or on Save counts with the keyboard open too.
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.form,
            { paddingBottom: SPACING.medium + bottom },
          ]}
        >
          {textField("company")}
          {textField("role")}
          <StatusChoices
            value={values.status}
            onChange={setStatus}
            error={errors.status}
          />
          <DateField
            label={FIELD_LABELS.appliedDate}
            value={values.appliedDate}
            onChange={(day) => setValue("appliedDate", day)}
            error={errors.appliedDate}
          />
          {textField("jobUrl", {
            keyboardType: "url",
            autoCapitalize: "none",
            autoCorrect: false,
          })}
          {textField("location")}
          {textField("salaryRange")}
          <WorkModeChoices
            value={values.workMode}
            onChange={(mode) => setValue("workMode", mode)}
            error={errors.workMode}
          />
          {textField("nextStep")}
          {textField(
            "jobDescription",
            { multiline: true },
            // Saving cleans the bullets before it checks the length.
            <CharCounter
              n={cleanBullets(values.jobDescription).length}
              limit={LIMITS.jobDescription}
            />,
          )}
          {textField(
            "coverLetter",
            { multiline: true },
            <CharCounter
              n={values.coverLetter.length}
              limit={LIMITS.coverLetter}
            />,
          )}
          {/* The bad fields above can be off the screen. */}
          <ErrorText
            message={
              Object.keys(errors).length > 0 ? MESSAGES.checkFields : message
            }
          />
          <Button
            main
            title="Save"
            disabled={saving}
            onPress={() => void handleSave()}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },
  form: {
    padding: SPACING.medium,
    gap: SPACING.medium,
  },
  input: {
    padding: SPACING.small + 4,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 6,
    fontSize: 16,
    color: TEXT_COLORS.normal,
  },
  // Grows with its text from about six lines.
  longInput: {
    minHeight: 150,
    textAlignVertical: "top",
  },
});
