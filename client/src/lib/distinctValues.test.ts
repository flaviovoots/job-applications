import { describe, expect, it } from "vitest";
import { buildSummary } from "../test/responses";
import { distinctValues } from "./distinctValues";

describe("distinctValues", () => {
  // The newest row sits in the middle, so neither the first nor the last
  // spelling in the list wins by position.
  it("keeps one value per spelling, ignoring case: the newest row's", () => {
    const list = [
      buildSummary({
        company: "Google",
        createdAt: "2026-11-01T10:00:00.000Z",
      }),
      buildSummary({
        company: "GOOGLE",
        createdAt: "2026-11-03T10:00:00.000Z",
      }),
      buildSummary({
        company: "google ",
        createdAt: "2026-11-02T10:00:00.000Z",
      }),
    ];
    expect(distinctValues(list, "company")).toEqual(["GOOGLE"]);
  });

  it("trims each value and drops blanks and null", () => {
    const list = [
      buildSummary({ location: " Lisbon " }),
      buildSummary({ location: null }),
      buildSummary({ location: "   " }),
    ];
    expect(distinctValues(list, "location")).toEqual(["Lisbon"]);
  });

  it("sorts A to Z, ignoring case and accents", () => {
    const list = ["Zeta", "Örsted", "acme"].map((company) =>
      buildSummary({ company }),
    );
    expect(distinctValues(list, "company")).toEqual(["acme", "Örsted", "Zeta"]);
  });
});
