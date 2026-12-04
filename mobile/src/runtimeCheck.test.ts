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
      { name: "toSorted", pass: true, detail: "1,2,3 (original 3,1,2)" },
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
    // An engine without toSorted.
    const toSorted = jest
      .spyOn(Array.prototype, "toSorted")
      .mockImplementation(() => {
        throw new TypeError("toSorted is not a function");
      });
    const results = runRuntimeChecks();
    toSorted.mockRestore();

    expect(results.map((result) => result.pass)).toEqual([
      true,
      true,
      true,
      false,
      true,
    ]);
    expect(results[3]).toEqual({
      name: "toSorted",
      pass: false,
      detail: "toSorted is not a function",
    });
  });
});
