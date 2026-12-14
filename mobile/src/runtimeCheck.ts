import { cleanBullets } from "../../shared/bullets.js";
import { displayDay, formatTime } from "../../shared/dates.js";

export type CheckResult = { name: string; pass: boolean; detail: string };

/** A pattern stands in for a result that depends on the phone's zone. */
export type Check = {
  name: string;
  expected: string | RegExp;
  run: () => string;
};

// What the shared code and the web app's list rely on. Jest runs these on
// Node; the runtime check screen runs them on the phone's engine (Hermes).
const checks: Check[] = [
  {
    name: "normalize + \\p{M}",
    expected: "Sao Paulo",
    run: () => "São Paulo".normalize("NFD").replace(/\p{M}/gu, ""),
  },
  {
    name: "localeCompare base",
    expected: "0",
    run: () => String("a".localeCompare("Á", "en", { sensitivity: "base" })),
  },
  {
    // Five minutes after midnight UTC is the evening before in New York.
    name: "Intl timeZone",
    expected: "Nov 30, 2026",
    run: () =>
      new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeZone: "America/New_York",
      }).format(new Date("2026-12-01T00:05:00Z")),
  },
  {
    name: "cleanBullets lookbehind",
    expected: "Duties:\n•one\n•two",
    run: () => cleanBullets("Duties: •one •two"),
  },
  {
    name: "displayDay dateStyle",
    expected: "Nov 10, 2026",
    run: () => displayDay("2026-11-10"),
  },
  {
    // 15:00 UTC is still Nov 10 from UTC-12 to UTC+8. Engines put ", " or
    // " at " between the day and the time, and some a narrow space before
    // AM or PM.
    name: "formatTime dateStyle + timeStyle",
    expected: /^Nov 10, 2026\D+\d{1,2}:\d{2}\s?[AP]M$/u,
    run: () => formatTime("2026-11-10T15:00:00.000Z"),
  },
];

function matches(actual: string, expected: string | RegExp): boolean {
  return typeof expected === "string"
    ? actual === expected
    : expected.test(actual);
}

function describeExpected(expected: string | RegExp): string {
  return typeof expected === "string"
    ? `expected ${JSON.stringify(expected)}`
    : `expected a match for ${String(expected)}`;
}

// Runs every check, even after one fails. A pass shows what the engine gave;
// a fail shows both values, or the error's message if the check threw. The
// tests pass checks of their own.
export function runRuntimeChecks(list: Check[] = checks): CheckResult[] {
  return list.map(({ name, expected, run }) => {
    try {
      const actual = run();
      if (matches(actual, expected)) {
        return { name, pass: true, detail: actual };
      }
      return {
        name,
        pass: false,
        detail: `${describeExpected(expected)}, got ${JSON.stringify(actual)}`,
      };
    } catch (err) {
      return {
        name,
        pass: false,
        detail: err instanceof Error ? err.message : String(err),
      };
    }
  });
}
