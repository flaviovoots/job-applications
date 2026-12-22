import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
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
  Conflict,
  Note,
  StatusHistoryEntry,
} from "../../../../../shared/api.js";
import { formatTime } from "../../../../../shared/dates.js";
import {
  FIELD_LABELS,
  type WritableField,
} from "../../../../../shared/fields.js";
import type { SyncApplication } from "../../../../../shared/sync.js";
import { Button } from "../../../components/Button";
import { ConflictNotice } from "../../../components/ConflictNotice";
import { ErrorText } from "../../../components/ErrorText";
import { QuickStatus } from "../../../components/QuickStatus";
import { StatusBadge } from "../../../components/StatusBadge";
import { displayValue } from "../../../store/displayValue";
import { type FieldConflict, moveToTrash } from "../../../store/edits";
import { useApplication } from "../../../store/queries";
import { SyncBar } from "../../../sync/SyncBar";
import { usePullToRefresh } from "../../../sync/usePullToRefresh";
import { useSave } from "../../../sync/useSave";
import { BACKGROUND, BORDER, SPACING, TEXT_COLORS } from "../../../theme";

/** One active application as the phone shows it, and what changes it. */
export default function Detail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, isError } = useApplication(id);
  // The application while it moves to Trash: the page reads that it's gone
  // before it closes, and would say "Application not found." on its way out.
  const [leaving, setLeaving] = useState<SyncApplication | null>(null);
  const application = leaving ?? data;
  const { saving, message, save } = useSave();
  const router = useRouter();
  const pullToRefresh = usePullToRefresh();
  // The page runs under the system's navigation bar.
  const { bottom } = useSafeAreaInsets();

  // Asks nothing, as on the web: Trash keeps the application.
  async function trash(moved: SyncApplication) {
    setLeaving(moved);
    if (await save(moveToTrash(moved, new Date()))) router.dismissTo("/");
    else setLeaving(null);
  }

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
        {application && (
          <>
            <Header application={application} />
            {application.conflicts.filter(isOnField).map((conflict) => (
              <ConflictNotice
                key={conflict.id}
                application={application}
                conflict={conflict}
              />
            ))}
            <Fields application={application} />
            <QuickStatus
              key={`${application.status}|${application.appliedDate}`}
              application={application}
            />
            <View style={styles.section}>
              <ErrorText message={message} />
              <View style={styles.actions}>
                <Link href={`/applications/${id}/edit`} style={styles.link}>
                  Edit
                </Link>
                <Button
                  title="Move to Trash"
                  disabled={saving}
                  onPress={() => void trash(application)}
                />
              </View>
            </View>
            <Timeline history={application.statusHistory} />
            <Notes notes={application.notes} />
          </>
        )}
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

// One on a note's text shows with the notes, from Stage M4 on.
function isOnField(conflict: Conflict): conflict is FieldConflict {
  return conflict.field !== "note";
}

function Header({ application }: { application: SyncApplication }) {
  return (
    <View>
      <Text accessibilityRole="header" style={styles.company}>
        {application.company}
      </Text>
      <Text style={styles.text}>{application.role}</Text>
    </View>
  );
}

function Fields({ application }: { application: SyncApplication }) {
  const { jobUrl } = application;

  // A field shown as its text alone.
  function textField(field: WritableField) {
    return (
      <Field label={FIELD_LABELS[field]}>
        {displayValue(field, application[field])}
      </Field>
    );
  }

  return (
    <View style={styles.section}>
      <Field label={FIELD_LABELS.status}>
        <StatusBadge status={application.status} />
      </Field>
      {textField("appliedDate")}
      <Field label={FIELD_LABELS.jobUrl}>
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
      {textField("location")}
      {textField("salaryRange")}
      {textField("workMode")}
      {textField("nextStep")}
      {textField("jobDescription")}
      {textField("coverLetter")}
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
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.large,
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
