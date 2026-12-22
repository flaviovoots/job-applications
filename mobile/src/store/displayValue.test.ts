import type { WritableField } from "../../../shared/fields.js";
import { displayValue } from "./displayValue";

it.each<[WritableField, string | null, string | null]>([
  ["status", "no_response", "No response"],
  ["appliedDate", "2026-11-10", "Nov 10, 2026"],
  ["workMode", "onsite", "On-site"],
  ["nextStep", "Call on\nTuesday", "Call on\nTuesday"],
  ["workMode", null, null],
  ["appliedDate", null, null],
])("shows %s %p as %p", (field, value, shown) => {
  expect(displayValue(field, value)).toBe(shown);
});
