import mongoose from "mongoose";
import {
  LIMITS,
  MESSAGES,
  STATUSES,
  WORK_MODES,
} from "../../../shared/fields.js";
import { formatDay } from "../lib/dates.js";

// Trimmed text up to its limit; null when empty (normalizeInput does that).
function optionalText(limit: number) {
  return {
    type: String,
    default: null,
    trim: true,
    maxlength: [limit, MESSAGES.tooLong(limit)] as [number, string],
  };
}

function requiredText(limit: number) {
  return {
    type: String,
    required: [true, MESSAGES.required] as [boolean, string],
    trim: true,
    maxlength: [limit, MESSAGES.tooLong(limit)] as [number, string],
  };
}

// Server-only and always copied from a status that has just passed
// validation, so it carries no enum of its own (an invalid status would
// otherwise also be reported as "statusHistory.0.status").
const statusHistorySchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    changedAt: { type: Date, required: true },
  },
  { _id: false },
);

// Written only through the note routes, which check the body first, so body
// keeps only required. A deleted note keeps its body and gets deletedAt.
const noteSchema = new mongoose.Schema(
  {
    body: { type: String, required: true },
    editedAt: { type: Date },
    deletedAt: { type: Date },
  },
  { timestamps: true },
);

interface StoredNote {
  _id: mongoose.Types.ObjectId;
  body: string;
  createdAt: Date;
  editedAt?: Date;
  deletedAt?: Date;
}

// The API's Note list: no deleted notes, newest first, and editedAt only once
// it is set.
function toNotes(notes: StoredNote[]) {
  return notes
    .filter((note) => !note.deletedAt)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .map(({ _id, body, createdAt, editedAt }) => ({
      id: String(_id),
      body,
      createdAt,
      ...(editedAt ? { editedAt } : {}),
    }));
}

export type NoteJson = ReturnType<typeof toNotes>[number];

const applicationSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    company: requiredText(LIMITS.company),
    role: requiredText(LIMITS.role),
    status: {
      type: String,
      required: [true, MESSAGES.required],
      enum: { values: STATUSES, message: MESSAGES.badOption },
      default: "saved",
    },
    appliedDate: { type: Date, default: null },
    jobUrl: {
      ...optionalText(LIMITS.jobUrl),
      validate: {
        validator: (v: string | null) => v === null || /^https?:\/\//i.test(v),
        message: MESSAGES.badUrl,
      },
    },
    location: optionalText(LIMITS.location),
    salaryRange: optionalText(LIMITS.salaryRange),
    workMode: {
      type: String,
      default: null,
      enum: { values: [...WORK_MODES, null], message: MESSAGES.badOption },
    },
    nextStep: optionalText(LIMITS.nextStep),
    jobDescription: optionalText(LIMITS.jobDescription),
    coverLetter: optionalText(LIMITS.coverLetter),
    statusHistory: { type: [statusHistorySchema], required: true },
    notes: [noteSchema],
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.userId;
        ret.appliedDate =
          ret.appliedDate instanceof Date ? formatDay(ret.appliedDate) : null;
        // A list row's and a trashed detail's projections leave notes out.
        if (Array.isArray(ret.notes)) {
          ret.notes = toNotes(ret.notes as StoredNote[]);
        }
        return ret;
      },
    },
  },
);

applicationSchema.index({ userId: 1, deletedAt: 1, appliedDate: -1 });

export const Application = mongoose.model("Application", applicationSchema);
