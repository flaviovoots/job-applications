// Test data shared by the tests in shared/, the web client's and the Android
// app's. Only tests import this file.
import type { ApplicationSummary } from "./api.js";
import type { SyncApplication } from "./sync.js";

// A list row as GET /api/applications sends it, with only company and role
// filled unless overrides say otherwise.
export function buildSummary(
  overrides: Partial<ApplicationSummary> = {},
): ApplicationSummary {
  return {
    id: "app-1",
    company: "Acme",
    role: "Engineer",
    status: "saved",
    appliedDate: null,
    location: null,
    workMode: null,
    salaryRange: null,
    nextStep: null,
    createdAt: "2026-11-01T12:00:00.000Z",
    ...overrides,
  };
}

// An application as POST /api/sync sends it: a list row's fields, a one-entry
// history, no notes or conflicts, not in Trash, and every optional field null
// unless overrides say otherwise.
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
