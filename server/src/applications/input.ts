import { MESSAGES, type WritableField } from "../../../shared/fields.js";
import { normalizeFields } from "../../../shared/input.js";
import { HttpError } from "../http/errors.js";

// The fields ready for Mongoose. Lengths, URL and option values are the
// schema's checks; status keeps its schema default when absent.
export type NormalizedInput = Partial<
  Record<WritableField, string | Date | null>
>;

export function normalizeInput(
  body: unknown,
  { partial }: { partial: boolean },
): NormalizedInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new HttpError(400, "Invalid request body");
  }

  const { values, errors } = normalizeFields(body, {
    partial,
    now: new Date(),
  });
  if (Object.keys(errors).length > 0) {
    throw new HttpError(400, MESSAGES.checkFields, errors);
  }
  // new Date reads YYYY-MM-DD as UTC midnight, as parseDay gives it.
  return values.appliedDate
    ? { ...values, appliedDate: new Date(values.appliedDate) }
    : values;
}
