import type { ApplicationSummary } from "../../../shared/api.js";
import { compareText } from "./listView";

// The values a field holds across the list, for the form's suggestions:
// trimmed, without blanks, one per spelling ignoring case (the spelling of
// the most recently created row), A to Z ignoring case and accents.
export function distinctValues(
  list: readonly ApplicationSummary[],
  field: "company" | "role" | "location",
): string[] {
  const newest = new Map<string, { value: string; createdAt: string }>();
  for (const row of list) {
    const value = row[field]?.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    const kept = newest.get(key);
    if (!kept || row.createdAt > kept.createdAt) {
      newest.set(key, { value, createdAt: row.createdAt });
    }
  }
  return [...newest.values()].map((kept) => kept.value).sort(compareText);
}
