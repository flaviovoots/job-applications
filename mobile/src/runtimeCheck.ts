import { cleanBullets } from "../../shared/bullets.js";

export type CheckResult = { name: string; pass: boolean; detail: string };

type Check = { name: string; expected: string; run: () => string };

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
    name: "toSorted",
    expected: "1,2,3 (original 3,1,2)",
    run: () => {
      const original = [3, 1, 2];
      const sorted = original.toSorted((a, b) => a - b);
      return `${sorted.join(",")} (original ${original.join(",")})`;
    },
  },
  {
    name: "cleanBullets lookbehind",
    expected: "Duties:\n•one\n•two",
    run: () => cleanBullets("Duties: •one •two"),
  },
];

// Runs every check, even after one fails. A pass shows what the engine gave;
// a fail shows both values, or the error's message if the check threw.
export function runRuntimeChecks(): CheckResult[] {
  return checks.map(({ name, expected, run }) => {
    try {
      const actual = run();
      if (actual === expected) {
        return { name, pass: true, detail: actual };
      }
      return {
        name,
        pass: false,
        detail: `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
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
