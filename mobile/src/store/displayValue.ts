import { displayDay } from "../../../shared/dates.js";
import {
  STATUS_LABELS,
  type Status,
  WORK_MODE_LABELS,
  type WorkMode,
  type WritableField,
} from "../../../shared/fields.js";

/** A field's stored value as the screens show it, or null when empty. */
export function displayValue(
  field: WritableField,
  value: string | null,
): string | null {
  if (value === null) return null;
  switch (field) {
    case "status":
      return STATUS_LABELS[value as Status];
    case "appliedDate":
      return displayDay(value);
    case "workMode":
      return WORK_MODE_LABELS[value as WorkMode];
    default:
      return value;
  }
}
