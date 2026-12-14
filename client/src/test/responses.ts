import type {
  ApplicationDetail,
  Note,
  TrashedDetail,
  TrashSummary,
} from "../../../shared/api.js";
import { buildSummary } from "../../../shared/testData.js";

// shared/'s tests use it too, so it lives there.
export { buildSummary };

// A JSON answer with the Content-Type the server sends, for tests that mock
// fetch.
export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

// An application as GET /api/applications/:id sends it: a list row's fields,
// a one-entry history, no notes or conflicts, and every optional field null
// unless overrides say otherwise.
export function buildDetail(
  overrides: Partial<ApplicationDetail> = {},
): ApplicationDetail {
  return {
    ...buildSummary(),
    jobUrl: null,
    jobDescription: null,
    coverLetter: null,
    statusHistory: [{ status: "saved", changedAt: "2026-11-01T12:00:00.000Z" }],
    notes: [],
    conflicts: [],
    deletedAt: null,
    updatedAt: "2026-11-01T12:00:00.000Z",
    ...overrides,
  };
}

const DELETED_AT = "2026-11-02T12:00:00.000Z";

// A Trash row as GET /api/trash sends it: buildSummary()'s fields plus
// deletedAt.
export function buildTrashSummary(
  overrides: Partial<TrashSummary> = {},
): TrashSummary {
  return { ...buildSummary(), deletedAt: DELETED_AT, ...overrides };
}

// A trashed application as GET /api/trash/:id sends it: buildDetail()'s
// fields without notes, plus deletedAt.
export function buildTrashedDetail(
  overrides: Partial<TrashedDetail> = {},
): TrashedDetail {
  const { notes: _notes, ...detail } = buildDetail();
  return { ...detail, deletedAt: DELETED_AT, ...overrides };
}

// A note as the API sends it, never edited unless overrides say otherwise.
export function buildNote(overrides: Partial<Note> = {}): Note {
  return {
    id: "note-1",
    body: "Called the recruiter",
    createdAt: "2026-11-01T12:00:00.000Z",
    ...overrides,
  };
}

// What requireAuth answers on /api/* without a session.
export function notSignedIn(): Response {
  return jsonResponse(401, { error: "Not signed in", requestId: "req-1" });
}
