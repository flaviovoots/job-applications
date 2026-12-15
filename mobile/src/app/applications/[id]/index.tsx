import { useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import {
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type {
  ApplicationDetail,
  Note,
  StatusHistoryEntry,
} from "../../../../../shared/api.js";
import { displayDay, formatTime } from "../../../../../shared/dates.js";
import { WORK_MODE_LABELS } from "../../../../../shared/fields.js";
import { StatusBadge } from "../../../components/StatusBadge";
import { useApplication } from "../../../store/queries";
import { SyncBar } from "../../../sync/SyncBar";
import { usePullToRefresh } from "../../../sync/usePullToRefresh";
import { BACKGROUND, BORDER, SPACING, TEXT_COLORS } from "../../../theme";

/** One active application from the phone's database, read-only. */
export default function Detail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: application, isError } = useApplication(id);
  const pullToRefresh = usePullToRefresh();
  // The page runs under the system's navigation bar.
  const { bottom } = useSafeAreaInsets();

  return (
    <View style={styles.screen}>
      <SyncBar />
      <ScrollView
        testID="application"
        refreshControl={<RefreshControl {...pullToRefresh} />}
        contentContainerStyle={[
          styles.page,
          { paddingBottom: SPACING.medium + bottom },
        ]}
      >
        {application && <Application application={application} />}
        {application === null && (
          <Text style={styles.muted}>Application not found.</Text>
        )}
        {isError && !application && (
          <Text style={styles.muted}>{"Couldn't read the application."}</Text>
        )}
      </ScrollView>
    </View>
  );
}

function Application({ application }: { application: ApplicationDetail }) {
  return (
    <>
      <View>
        <Text accessibilityRole="header" style={styles.company}>
          {application.company}
        </Text>
        <Text style={styles.text}>{application.role}</Text>
      </View>
      <Fields application={application} />
      <Timeline history={application.statusHistory} />
      <Notes notes={application.notes} />
    </>
  );
}

function Fields({ application }: { application: ApplicationDetail }) {
  const { appliedDate, jobUrl, workMode } = application;

  return (
    <View style={styles.section}>
      <Field label="Status">
        <StatusBadge status={application.status} />
      </Field>
      <Field label="Applied date">
        {appliedDate && displayDay(appliedDate)}
      </Field>
      <Field label="Job URL">
        {jobUrl && (
          <Text
            accessibilityRole="link"
            onPress={() => void Linking.openURL(jobUrl)}
            style={styles.link}
          >
            {jobUrl}
          </Text>
        )}
      </Field>
      <Field label="Location">{application.location}</Field>
      <Field label="Salary range">{application.salaryRange}</Field>
      <Field label="Work mode">{workMode && WORK_MODE_LABELS[workMode]}</Field>
      <Field label="Next step">{application.nextStep}</Field>
      <Field label="Job description">{application.jobDescription}</Field>
      <Field label="Cover letter">{application.coverLetter}</Field>
    </View>
  );
}

// A label and its value: a text, an element, or null for an empty field.
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      {children === null && <Text style={styles.muted}>Not set</Text>}
      {typeof children === "string" ? (
        <Text style={styles.text}>{children}</Text>
      ) : (
        children
      )}
    </View>
  );
}

function Timeline({ history }: { history: StatusHistoryEntry[] }) {
  // The ISO times sort as text. A copy, since Hermes has no toSorted.
  const oldestFirst = [...history].sort((a, b) =>
    a.changedAt < b.changedAt ? -1 : a.changedAt > b.changedAt ? 1 : 0,
  );

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        Timeline
      </Text>
      {oldestFirst.map((entry) => (
        <View
          key={`${entry.changedAt}-${entry.status}`}
          style={styles.timelineEntry}
        >
          <StatusBadge status={entry.status} />
          <Text style={styles.time}>{formatTime(entry.changedAt)}</Text>
        </View>
      ))}
    </View>
  );
}

// In the server's order, newest first.
function Notes({ notes }: { notes: Note[] }) {
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        Notes
      </Text>
      {notes.length === 0 && <Text style={styles.muted}>No notes yet.</Text>}
      {notes.map((note) => (
        <View key={note.id} style={styles.note}>
          <Text style={styles.text}>{note.body}</Text>
          <View style={styles.noteTimes}>
            <Text style={styles.time}>{formatTime(note.createdAt)}</Text>
            {note.editedAt && <Text style={styles.time}>edited</Text>}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BACKGROUND,
  },
  page: {
    padding: SPACING.medium,
    gap: SPACING.large,
  },
  section: {
    gap: SPACING.small,
  },
  company: {
    fontSize: 24,
    fontWeight: "600",
    color: TEXT_COLORS.normal,
  },
  heading: {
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
  muted: {
    fontSize: 16,
    color: TEXT_COLORS.muted,
  },
  link: {
    fontSize: 16,
    color: TEXT_COLORS.link,
    textDecorationLine: "underline",
  },
  time: {
    fontSize: 14,
    color: TEXT_COLORS.muted,
  },
  timelineEntry: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.small,
  },
  note: {
    gap: SPACING.small,
    padding: SPACING.medium,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 6,
  },
  noteTimes: {
    flexDirection: "row",
    gap: SPACING.small,
  },
});
