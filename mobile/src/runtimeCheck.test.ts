import { runRuntimeChecks } from "./runtimeCheck";

afterEach(() => {
  jest.restoreAllMocks();
});

describe("runRuntimeChecks", () => {
  it("gives one result per check, all passing under Node", () => {
    expect(runRuntimeChecks()).toEqual([
      { name: "normalize + \\p{M}", pass: true, detail: "Sao Paulo" },
      { name: "localeCompare base", pass: true, detail: "0" },
      { name: "Intl timeZone", pass: true, detail: "Nov 30, 2026" },
      {
        name: "cleanBullets lookbehind",
        pass: true,
        detail: "Duties:\n•one\n•two",
      },
    ]);
  });

  it("fails a check whose result differs, showing both values", () => {
    // An engine whose normalize leaves accents in place.
    const normalize = jest
      .spyOn(String.prototype, "normalize")
      .mockImplementation(() => "São Paulo");
    const results = runRuntimeChecks();
    normalize.mockRestore();

    expect(results[0]).toEqual({
      name: "normalize + \\p{M}",
      pass: false,
      detail: 'expected "Sao Paulo", got "São Paulo"',
    });
  });

  it("fails a check that throws with its message, and runs the others", () => {
    // An engine without time zone data.
    const dateTimeFormat = jest
      .spyOn(Intl, "DateTimeFormat")
      .mockImplementation(() => {
        throw new RangeError("Invalid time zone: America/New_York");
      });
    const results = runRuntimeChecks();
    dateTimeFormat.mockRestore();

    expect(results.map((result) => result.pass)).toEqual([
      true,
      true,
      false,
      true,
    ]);
    expect(results[2]).toEqual({
      name: "Intl timeZone",
      pass: false,
      detail: "Invalid time zone: America/New_York",
    });
  });
});
