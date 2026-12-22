import { fireEvent, render, screen } from "@testing-library/react-native";

import { StatusChoices, WorkModeChoices } from "./Choices";

function choices() {
  return screen.getAllByRole("radio");
}

function choice(name: string) {
  return screen.getByRole("radio", { name });
}

describe("StatusChoices", () => {
  it("shows its label over the seven statuses, the current one checked", async () => {
    await render(<StatusChoices value="no_response" onChange={jest.fn()} />);

    expect(screen.getByText("Status")).toBeOnTheScreen();
    expect(choices()).toHaveLength(7);
    expect(screen.getAllByRole("radio", { checked: true })).toEqual([
      choice("No response"),
    ]);
  });

  it("gives the status tapped", async () => {
    const onChange = jest.fn();
    await render(<StatusChoices value="saved" onChange={onChange} />);

    await fireEvent.press(choice("Applied"));

    expect(onChange.mock.calls).toEqual([["applied"]]);
  });
});

describe("WorkModeChoices", () => {
  it('offers Not set first, checked for ""', async () => {
    await render(<WorkModeChoices value="" onChange={jest.fn()} />);

    expect(screen.getByText("Work mode")).toBeOnTheScreen();
    expect(choices()).toEqual(
      ["Not set", "Remote", "Hybrid", "On-site"].map(choice),
    );
    expect(choice("Not set")).toBeChecked();
    expect(choice("Remote")).not.toBeChecked();
  });

  it.each([
    ["On-site", "", "onsite"],
    ["Not set", "remote", ""],
  ])("gives the value of %s when tapped", async (name, value, given) => {
    const onChange = jest.fn();
    await render(<WorkModeChoices value={value} onChange={onChange} />);

    await fireEvent.press(choice(name));

    expect(onChange.mock.calls).toEqual([[given]]);
  });
});

it("shows a field's message under the choices", async () => {
  await render(
    <StatusChoices value="saved" onChange={jest.fn()} error="Required" />,
  );

  expect(screen.getByText("Required")).toBeOnTheScreen();
});
