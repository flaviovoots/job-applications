import { render, screen } from "@testing-library/react-native";
import Index from "../app/index";
import { runRuntimeChecks } from "../runtimeCheck";

jest.mock("../runtimeCheck");

describe("runtime check screen", () => {
  it("shows each check's name with Pass", async () => {
    jest.mocked(runRuntimeChecks).mockReturnValue([
      { name: "normalize + \\p{M}", pass: true, detail: "Sao Paulo" },
      { name: "toSorted", pass: true, detail: "1,2,3 (original 3,1,2)" },
    ]);

    await render(<Index />);

    expect(screen.getByText("normalize + \\p{M}")).toBeOnTheScreen();
    expect(screen.getByText("toSorted")).toBeOnTheScreen();
    expect(screen.getAllByText("Pass")).toHaveLength(2);
    expect(screen.queryByText("Fail")).not.toBeOnTheScreen();
  });

  it("shows Fail and the detail for a check that fails", async () => {
    jest.mocked(runRuntimeChecks).mockReturnValue([
      { name: "normalize + \\p{M}", pass: true, detail: "Sao Paulo" },
      { name: "toSorted", pass: false, detail: "toSorted is not a function" },
    ]);

    await render(<Index />);

    expect(screen.getAllByText("Pass")).toHaveLength(1);
    expect(screen.getByText("Fail")).toBeOnTheScreen();
    expect(screen.getByText("toSorted is not a function")).toBeOnTheScreen();
  });
});
