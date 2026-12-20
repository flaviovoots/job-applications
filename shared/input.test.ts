import { describe, expect, it } from "vitest";
import { LIMITS, MESSAGES } from "./fields.js";
import { checkFields, normalizeFields } from "./input.js";

// 23:30 in New York on 2026-11-14 is already 2026-11-15 in UTC.
const now = new Date("2026-11-14T23:30:00-05:00");
const create = { partial: false, now };
const update = { partial: true, now };

const valid = {
  company: "Globex",
  role: "Analyst",
  status: "applied",
  appliedDate: "2026-11-14",
  jobUrl: "https://globex.example/jobs/1",
  location: "Porto",
  salaryRange: null,
  workMode: "hybrid",
  nextStep: null,
  jobDescription: null,
  coverLetter: null,
};

describe("normalizeFields", () => {
  it("gives the trimmed values, with the applied date as text", () => {
    expect(
      normalizeFields(
        { company: " Acme ", role: "Engineer", appliedDate: "2026-11-14" },
        create,
      ),
    ).toEqual({
      values: { company: "Acme", role: "Engineer", appliedDate: "2026-11-14" },
      errors: {},
    });
  });

  // 2026-11-17 is two days after now's UTC date.
  it("gives the field messages instead of throwing, dated from now", () => {
    expect(
      normalizeFields(
        { company: "", userId: "x", location: 5, appliedDate: "2026-11-17" },
        create,
      ),
    ).toEqual({
      values: {},
      errors: {
        company: MESSAGES.required,
        role: MESSAGES.required,
        userId: MESSAGES.notAllowed,
        location: MESSAGES.notText,
        appliedDate: MESSAGES.futureDate,
      },
    });
  });
});

// The fields with a length limit, and a value one character over it.
const longFields = Object.entries(LIMITS)
  .filter(([field]) => field !== "note")
  .map(([field, limit]) => {
    const start = field === "jobUrl" ? "https://" : "";
    return [
      field,
      limit,
      start + "x".repeat(limit + 1 - start.length),
    ] as const;
  });

describe("checkFields", () => {
  it("accepts every field set to a valid value", () => {
    expect(checkFields(valid, create)).toEqual({ values: valid, errors: {} });
  });

  it("checks only the fields given on an update", () => {
    expect(checkFields({ location: "Lisbon" }, update)).toEqual({
      values: { location: "Lisbon" },
      errors: {},
    });
  });

  it.each(longFields)(
    "refuses %s over %i characters",
    (field, limit, value) => {
      expect(checkFields({ [field]: value }, update)).toEqual({
        values: {},
        errors: { [field]: MESSAGES.tooLong(limit) },
      });
      const atLimit = value.slice(0, -1);
      expect(checkFields({ [field]: atLimit }, update).errors).toEqual({});
    },
  );

  it("measures the text after trimming it", () => {
    const company = ` ${"x".repeat(LIMITS.company)} `;
    expect(checkFields({ company }, update).errors).toEqual({});
  });

  it("refuses a URL that doesn't start with http:// or https://", () => {
    for (const jobUrl of ["globex.example", "ftp://globex.example"]) {
      expect(checkFields({ jobUrl }, update).errors).toEqual({
        jobUrl: MESSAGES.badUrl,
      });
    }
    expect(checkFields({ jobUrl: "HTTP://X" }, update).errors).toEqual({});
  });

  it("refuses a status or work mode that isn't one of the options", () => {
    expect(
      checkFields({ status: "pending", workMode: "office" }, update).errors,
    ).toEqual({ status: MESSAGES.badOption, workMode: MESSAGES.badOption });
  });

  it("keeps normalizeFields' message for a field", () => {
    expect(checkFields({ company: " ", workMode: "" }, update)).toEqual({
      values: { workMode: null },
      errors: { company: MESSAGES.required },
    });
  });
});
