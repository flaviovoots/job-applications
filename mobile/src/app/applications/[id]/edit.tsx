import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import type { SyncApplication } from "../../../../../shared/sync.js";
import { ApplicationForm } from "../../../components/ApplicationForm";
import { editApplication, toFormValues } from "../../../store/edits";
import { useApplication } from "../../../store/queries";
import { SyncBar } from "../../../sync/SyncBar";
import { BACKGROUND, SPACING, TEXT_COLORS } from "../../../theme";

/** The form for an application the phone has. */
export default function Edit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: application, isError } = useApplication(id);
  const router = useRouter();

  // The application as the form opened it. A sync that changes or removes it
  // meanwhile leaves the form alone, and each changed field is sent with the
  // value it had here.
  const [opened, setOpened] = useState<SyncApplication | null>(null);
  if (opened === null && application) setOpened(application);

  if (opened) {
    return (
      <ApplicationForm
        initial={toFormValues(opened)}
        toEdit={(values, now) => editApplication(opened, values, now)}
        onSaved={() => router.dismissTo(`/applications/${id}`)}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <SyncBar />
      {application === null && (
        <Text style={styles.muted}>Application not found.</Text>
      )}
      {isError && (
        <Text style={styles.muted}>{"Couldn't read the application."}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },
  muted: {
    padding: SPACING.medium,
    fontSize: 16,
    color: TEXT_COLORS.muted,
  },
});
