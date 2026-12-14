import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import type { Note } from "../../../shared/api.js";
import { LIMITS } from "../../../shared/fields.js";
import { ApiError, apiFetch } from "../api";
import { formatTime } from "../../../shared/dates.js";
import CharCounter from "./CharCounter";

const textareaClass = "rounded border border-gray-300 px-2 py-1";

// After any note change: the list and this application's detail.
function invalidate(queryClient: QueryClient, applicationId: string) {
  void queryClient.invalidateQueries({ queryKey: ["applications"] });
  void queryClient.invalidateQueries({
    queryKey: ["application", applicationId],
  });
}

// A 400's body message goes under the textarea; any other error goes next
// to the button.
function errorParts(error: Error | null) {
  const fields = error instanceof ApiError ? error.fields : undefined;
  return {
    bodyMessage: fields?.body,
    otherError: error && !fields ? error.message : null,
  };
}

// One note: its text, or the inline editor in its place.
function NoteItem({
  applicationId,
  note,
}: {
  applicationId: string;
  note: Note;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note.body);
  const queryClient = useQueryClient();

  // A failed save keeps the editor open with the text; the user saves again.
  const save = useMutation({
    mutationFn: (body: string) =>
      apiFetch<Note>(`/api/applications/${applicationId}/notes/${note.id}`, {
        method: "PATCH",
        body: { body },
      }),
    onSuccess: () => {
      setEditing(false);
      invalidate(queryClient, applicationId);
    },
  });
  const { bodyMessage, otherError } = errorParts(save.error);
  const editorId = `edit-note-${note.id}`;

  // The note stays in the database with deletedAt set, but the app can't
  // bring it back, so Delete asks first.
  const remove = useMutation({
    mutationFn: () =>
      apiFetch<void>(`/api/applications/${applicationId}/notes/${note.id}`, {
        method: "DELETE",
      }),
    onSuccess: () => invalidate(queryClient, applicationId),
  });

  function onDelete() {
    if (window.confirm("Delete this note? It disappears from the app.")) {
      remove.mutate();
    }
  }

  // Starts from the stored body, with no message left from an earlier try.
  function openEditor() {
    setText(note.body);
    save.reset();
    setEditing(true);
  }

  // The server trims, so text that trims to the stored body changes nothing.
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (save.isPending) return;
    if (text.trim() === note.body) setEditing(false);
    else save.mutate(text);
  }

  return (
    <li className="flex flex-col gap-1 rounded border border-gray-200 p-3">
      {editing ? (
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-1">
          <label htmlFor={editorId} className="font-medium">
            Edit note
          </label>
          <textarea
            id={editorId}
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-invalid={bodyMessage ? true : undefined}
            aria-describedby={bodyMessage ? `${editorId}-error` : undefined}
            className={textareaClass}
          />
          <CharCounter n={text.length} limit={LIMITS.note} />
          {bodyMessage && (
            <p id={`${editorId}-error`} className="text-sm text-red-700">
              {bodyMessage}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="submit"
              disabled={save.isPending}
              className="rounded bg-gray-900 px-4 py-1 text-white disabled:opacity-50"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="underline"
            >
              Cancel
            </button>
            {otherError && (
              <p role="alert" className="text-red-700">
                {otherError}
              </p>
            )}
          </div>
        </form>
      ) : (
        <p className="whitespace-pre-wrap wrap-anywhere">{note.body}</p>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <time dateTime={note.createdAt} className="text-gray-600">
          {formatTime(note.createdAt)}
        </time>
        {note.editedAt && <span className="text-gray-600">edited</span>}
        {!editing && (
          <>
            <button type="button" onClick={openEditor} className="underline">
              Edit
            </button>
            <button
              type="button"
              onClick={onDelete}
              disabled={remove.isPending}
              className="underline disabled:opacity-50"
            >
              Delete
            </button>
            {remove.error && (
              <p role="alert" className="text-red-700">
                {remove.error.message}
              </p>
            )}
          </>
        )}
      </div>
    </li>
  );
}

// An application's notes, in the order the server sends them (newest first),
// under a form that adds one. The detail page gives it its section and
// heading.
export default function NotesPanel({
  applicationId,
  notes,
}: {
  applicationId: string;
  notes: Note[];
}) {
  const [draft, setDraft] = useState("");
  const queryClient = useQueryClient();

  // A failed add keeps the draft; the user adds again.
  const add = useMutation({
    mutationFn: (body: string) =>
      apiFetch<Note>(`/api/applications/${applicationId}/notes`, {
        method: "POST",
        body: { body },
      }),
    onSuccess: () => {
      setDraft("");
      invalidate(queryClient, applicationId);
    },
  });
  const { bodyMessage, otherError } = errorParts(add.error);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!add.isPending) add.mutate(draft);
  }

  return (
    <div className="flex flex-col gap-4">
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-1">
        <label htmlFor="new-note" className="font-medium">
          New note
        </label>
        <textarea
          id="new-note"
          rows={3}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          aria-invalid={bodyMessage ? true : undefined}
          aria-describedby={bodyMessage ? "new-note-error" : undefined}
          className={textareaClass}
        />
        <CharCounter n={draft.length} limit={LIMITS.note} />
        {bodyMessage && (
          <p id="new-note-error" className="text-sm text-red-700">
            {bodyMessage}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="submit"
            disabled={add.isPending}
            className="rounded bg-gray-900 px-4 py-1 text-white disabled:opacity-50"
          >
            Add note
          </button>
          {otherError && (
            <p role="alert" className="text-red-700">
              {otherError}
            </p>
          )}
        </div>
      </form>
      {notes.length === 0 ? (
        <p className="text-gray-600">No notes yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {notes.map((note) => (
            <NoteItem key={note.id} applicationId={applicationId} note={note} />
          ))}
        </ul>
      )}
    </div>
  );
}
