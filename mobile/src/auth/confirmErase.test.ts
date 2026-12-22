import { Alert } from "react-native";

import { confirmErase } from "./confirmErase";

let alert: jest.SpyInstance<void, Parameters<typeof Alert.alert>>;

beforeEach(() => {
  alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

function press(label: string): void {
  const buttons = alert.mock.calls[0][2];
  buttons?.find((button) => button.text === label)?.onPress?.();
}

it.each([
  [2, 0, "2 changes are waiting and will be lost."],
  [1, 0, "1 change is waiting and will be lost."],
  [0, 1, "1 sync problem will be lost."],
  [
    3,
    2,
    "3 changes are waiting and will be lost. 2 sync problems will be lost.",
  ],
])("names the counts: %d waiting, %d refused", (waiting, problems, message) => {
  void confirmErase({ waiting, problems });

  expect(alert).toHaveBeenCalledWith(
    "Erase unsent changes?",
    message,
    expect.anything(),
    expect.anything(),
  );
});

it.each([
  ["Erase", true],
  ["Cancel", false],
])("a tap on %s gives %s", async (label, answer) => {
  const answered = confirmErase({ waiting: 1, problems: 0 });

  press(label);

  await expect(answered).resolves.toBe(answer);
});

// Android's Back, or a tap outside. The sign-in would otherwise never end.
it("gives false when it's closed without an answer", async () => {
  const answered = confirmErase({ waiting: 1, problems: 0 });

  const options = alert.mock.calls[0][3];
  expect(options?.cancelable).toBe(true);
  options?.onDismiss?.();

  await expect(answered).resolves.toBe(false);
});
