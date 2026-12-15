import type { SyncApplication } from "../../shared/sync.js";
import { buildSummary } from "../../shared/testData.js";

/**
 * An application as POST /api/sync sends it: a list row's fields, a one-entry
 * history, no notes or conflicts, not in Trash, and every optional field null
 * unless overrides say otherwise.
 */
export function buildApplication(
  overrides: Partial<SyncApplication> = {},
): SyncApplication {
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
