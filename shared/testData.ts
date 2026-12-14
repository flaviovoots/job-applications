// Test data shared by the tests in shared/ and the web client's. Only tests
// import this file.
import type { ApplicationSummary } from "./api.js";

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
