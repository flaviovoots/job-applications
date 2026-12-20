// The only module that calls the Application model. Every function takes
// userId first and filters with active() or trashed(), so a route sees only
// the applications its router acts on; exportAll, changedSince, allIds and
// the sync's functions, which cover both, filter on userId alone.
import mongoose from "mongoose";
import type { Status, WritableField } from "../../../shared/fields.js";
import type { NormalizedInput } from "./input.js";
import { Application, type NoteJson } from "./model.js";

export function active(userId: string) {
  return { userId, deletedAt: null };
}

export function trashed(userId: string) {
  return { userId, deletedAt: { $ne: null } };
}

// The ApplicationSummary fields (_id comes with any projection).
const SUMMARY =
  "company role status appliedDate location workMode salaryRange nextStep createdAt";

export function listActive(userId: string) {
  return Application.find(active(userId), SUMMARY);
}

// The TrashSummary rows, last trashed first.
export function listTrashed(userId: string) {
  return Application.find(trashed(userId), `${SUMMARY} deletedAt`).sort({
    deletedAt: -1,
  });
}

// A malformed id throws a CastError, which the error handler turns into 404.
export function getActive(userId: string, id: string) {
  return Application.findOne({ ...active(userId), _id: id });
}

// Every application, active and trashed, newest created first; toJSON leaves
// out deleted notes.
export function exportAll(userId: string) {
  return Application.find({ userId }).sort({ createdAt: -1 });
}

// A phone's pull: every application, active and trashed, with its notes, or
// only those updated at from or later.
export function changedSince(userId: string, from: Date | null) {
  return Application.find(
    from === null ? { userId } : { userId, updatedAt: { $gte: from } },
  );
}

// Every application id of the user, active and trashed: a phone drops any copy
// whose id is missing.
export async function allIds(userId: string): Promise<string[]> {
  const ids: unknown[] = await Application.distinct("_id", { userId });
  return ids.map(String);
}

// Without its notes: Trash shows only enough to choose between Restore and
// Delete forever. A malformed id throws a CastError (404), as in getActive.
export function getTrashed(userId: string, id: string) {
  return Application.findOne({ ...trashed(userId), _id: id }, "-notes");
}

// A new status and its history entry are one atomic update, filtered on the
// status being different, so a repeat (even from two tabs at once) adds no
// entry. When that matches nothing, only the other fields change; with none,
// the document is read as it is, so updatedAt stays.
export async function updateActive(
  userId: string,
  id: string,
  fields: NormalizedInput,
  nextStatus?: Status,
) {
  const filter = { ...active(userId), _id: id };
  const options = { returnDocument: "after", runValidators: true } as const;
  if (nextStatus !== undefined) {
    const doc = await Application.findOneAndUpdate(
      { ...filter, status: { $ne: nextStatus } },
      {
        $set: { ...fields, status: nextStatus },
        $push: { statusHistory: { status: nextStatus, changedAt: new Date() } },
      },
      options,
    );
    if (doc !== null) return doc;
  }
  if (Object.keys(fields).length === 0) return Application.findOne(filter);
  return Application.findOneAndUpdate(filter, { $set: fields }, options);
}

// Soft delete: the document keeps its fields, notes and history until
// Delete forever (purge). A matchedCount of 0 means not found (or already in
// Trash). A phone's trash (sync/apply.ts) brings its own time.
export function trash(userId: string, id: string, at = new Date()) {
  return Application.updateOne(
    { ...active(userId), _id: id },
    { $set: { deletedAt: at } },
  );
}

// Notes and history live in the document, so they come back as they were.
// A matchedCount of 0 means not found (or not in Trash).
export function restore(userId: string, id: string) {
  return Application.updateOne(
    { ...trashed(userId), _id: id },
    { $set: { deletedAt: null } },
  );
}

// Delete forever: the notes and history go with the document. Gives the
// deleted document, or null when no trashed application matched.
export function purge(userId: string, id: string) {
  return Application.findOneAndDelete({ ...trashed(userId), _id: id });
}

// A phone's create (sync/apply.ts) brings the id and the time it was made
// with. An id already taken throws MongoDB's duplicate key error.
export function create(
  userId: string,
  input: NormalizedInput,
  phone?: { id: string; at: Date },
) {
  const doc = new Application({
    ...input,
    userId,
    ...(phone && { _id: phone.id, createdAt: phone.at }),
  });
  // doc.status already holds the schema default when input has none.
  doc.statusHistory.push({
    status: doc.status,
    changedAt: phone?.at ?? new Date(),
  });
  return doc.save();
}

// Whether the user holds this application, active or trashed.
export async function holds(userId: string, id: string): Promise<boolean> {
  return (await Application.exists({ userId, _id: id })) !== null;
}

// An application of the user's, active or trashed: the phone's operations
// apply to both. A malformed id throws a CastError.
export function getHeld(userId: string, id: string) {
  return Application.findOne({ userId, _id: id });
}

export interface NewConflict {
  field: string;
  kept: string | null;
  other: string | null;
  at: Date;
}

// Sets one field only while it still holds the value that was read, so a
// change made in between isn't replaced unseen; a conflict, when given, is
// recorded with it. False when the value changed or the application is gone.
export async function setField(
  userId: string,
  id: string,
  field: WritableField,
  read: string | Date | null,
  value: string | Date | null,
  conflict?: NewConflict,
): Promise<boolean> {
  const result = await Application.updateOne(
    { userId, _id: id, [field]: read },
    {
      $set: { [field]: value },
      ...(conflict && { $push: { conflicts: conflict } }),
    },
    { runValidators: true },
  );
  return result.matchedCount === 1;
}

// Filtered on the conflict being there, so dismissing it again writes
// nothing (updatedAt included). False when the conflict or the application
// is missing.
export async function dismissConflict(
  userId: string,
  id: string,
  conflictId: string,
): Promise<boolean> {
  const result = await Application.updateOne(
    { userId, _id: id, "conflicts._id": conflictId },
    { $pull: { conflicts: { _id: conflictId } } },
  );
  return result.matchedCount === 1;
}

// Puts a status entry at position only while the history still has length
// entries (it only grows), so an entry added in between can't end up out of
// order. status is the newest entry's. False when the history changed or the
// application is gone.
export async function insertStatus(
  userId: string,
  id: string,
  length: number,
  position: number,
  entry: { status: string; changedAt: Date },
  status: string,
): Promise<boolean> {
  const result = await Application.updateOne(
    { userId, _id: id, statusHistory: { $size: length } },
    {
      $set: { status },
      $push: { statusHistory: { $each: [entry], $position: position } },
    },
  );
  return result.matchedCount === 1;
}

// The note as the API sends it, picked by id from the transformed document
// (Mongoose's types don't know about the toJSON transform). The query takes
// a note id in any hex case, and note.id is lower case.
function pickNote(
  doc: InstanceType<typeof Application>,
  noteId: string | mongoose.Types.ObjectId,
): NoteJson | null {
  const { notes } = doc.toJSON() as unknown as { notes: NoteJson[] };
  const wanted = String(noteId).toLowerCase();
  return notes.find((note) => note.id === wanted) ?? null;
}

// The note's subschema timestamps fill in createdAt and updatedAt. Null when
// no active application matched.
export async function addNote(userId: string, id: string, body: string) {
  const noteId = new mongoose.Types.ObjectId();
  const doc = await Application.findOneAndUpdate(
    { ...active(userId), _id: id },
    { $push: { notes: { _id: noteId, body } } },
    { returnDocument: "after" },
  );
  return doc === null ? null : pickNote(doc, noteId);
}

// An active application holding a note that isn't deleted; in the update,
// notes.$ is that note. A malformed noteId throws a CastError (404).
function liveNote(userId: string, id: string, noteId: string) {
  return {
    ...active(userId),
    _id: id,
    notes: { $elemMatch: { _id: noteId, deletedAt: null } },
  };
}

// Null when no live note matched.
export async function editNote(
  userId: string,
  id: string,
  noteId: string,
  body: string,
) {
  const doc = await Application.findOneAndUpdate(
    liveNote(userId, id, noteId),
    { $set: { "notes.$.body": body, "notes.$.editedAt": new Date() } },
    { returnDocument: "after" },
  );
  return doc === null ? null : pickNote(doc, noteId);
}

// Soft delete: the note keeps its body and gets deletedAt, so toJSON leaves
// it out. False when no live note matched.
export async function deleteNote(userId: string, id: string, noteId: string) {
  const result = await Application.updateOne(liveNote(userId, id, noteId), {
    $set: { "notes.$.deletedAt": new Date() },
  });
  return result.matchedCount === 1;
}
