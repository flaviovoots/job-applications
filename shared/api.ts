// The API's request and response shapes. The client is checked against them
// at compile time; the server's route tests assert each response's exact keys.
import type { Status, WorkMode } from "./fields.js";

export interface StatusHistoryEntry {
  status: Status;
  changedAt: string;
}

// editedAt is there once the body has been edited.
export interface Note {
  id: string;
  body: string;
  createdAt: string;
  editedAt?: string;
}

// A field changed both on a phone and elsewhere, as the server merged it:
// kept is the value that won, other the one it replaced. noteId comes with
// field "note".
export interface Conflict {
  id: string;
  field: Exclude<keyof ApplicationInput, "status"> | "note";
  noteId?: string;
  kept: string | null;
  other: string | null;
  at: string;
}

// The eleven fields the client may write. appliedDate is YYYY-MM-DD.
export interface ApplicationInput {
  company: string;
  role: string;
  status: Status;
  appliedDate: string | null;
  jobUrl: string | null;
  location: string | null;
  salaryRange: string | null;
  workMode: WorkMode | null;
  nextStep: string | null;
  jobDescription: string | null;
  coverLetter: string | null;
}

export interface ApplicationSummary {
  id: string;
  company: string;
  role: string;
  status: Status;
  appliedDate: string | null;
  location: string | null;
  workMode: WorkMode | null;
  salaryRange: string | null;
  nextStep: string | null;
  createdAt: string;
}

// notes leaves out deleted notes and comes newest first. The web app ignores
// conflicts; the Android app shows them.
export interface ApplicationDetail extends ApplicationSummary {
  jobUrl: string | null;
  jobDescription: string | null;
  coverLetter: string | null;
  statusHistory: StatusHistoryEntry[];
  notes: Note[];
  conflicts: Conflict[];
  deletedAt: string | null;
  updatedAt: string;
}

// A Trash row: the summary plus when it went to Trash.
export interface TrashSummary extends ApplicationSummary {
  deletedAt: string;
}

// A trashed application's read-only page: no notes, since getTrashed leaves
// them out.
export interface TrashedDetail extends Omit<
  ApplicationDetail,
  "notes" | "deletedAt"
> {
  deletedAt: string;
}

// GET /api/export: every application, active and trashed, with live notes.
export interface ExportFile {
  exportedAt: string;
  applications: ApplicationDetail[];
}

export interface ApiErrorBody {
  error: string;
  fields?: Record<string, string>;
  requestId?: string;
}
