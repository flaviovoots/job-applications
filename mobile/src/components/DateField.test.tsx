import {
  type AndroidNativeProps,
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { fireEvent, render, screen } from "@testing-library/react-native";

import { DateField } from "./DateField";

// Android's dialog; the package's own code needs its native module.
jest.mock("@react-native-community/datetimepicker", () => ({
  DateTimePickerAndroid: { open: jest.fn() },
}));

// Late in the evening on the phone's own clock, whatever its time zone: west
// of UTC, it's already the next day there.
const TONIGHT = new Date(2026, 11, 22, 23, 30);

beforeEach(() => {
  jest.useFakeTimers({ now: TONIGHT });
  jest.mocked(DateTimePickerAndroid.open).mockClear();
});

afterEach(() => {
  jest.useRealTimers();
});

async function renderField(value: string, onChange = jest.fn()) {
  await render(
    <DateField label="Applied date" value={value} onChange={onChange} />,
  );
  return onChange;
}

// Taps the field, and gives what Android's dialog was opened with.
async function openDialog(): Promise<AndroidNativeProps> {
  await fireEvent.press(screen.getByRole("button"));
  expect(DateTimePickerAndroid.open).toHaveBeenCalledTimes(1);
  return jest.mocked(DateTimePickerAndroid.open).mock.calls[0][0];
}

it.each([
  ["2026-11-10", "Nov 10, 2026"],
  ["", "Not set"],
])("shows its label and the day: %p as %s", async (value, text) => {
  await renderField(value);

  expect(screen.getByText("Applied date")).toBeOnTheScreen();
  expect(screen.getByText(text)).toBeOnTheScreen();
  // What TalkBack reads, since the label isn't part of the button.
  expect(
    screen.getByRole("button", { name: `Applied date: ${text}` }),
  ).toBeOnTheScreen();
});

it.each([
  ["its day", "2026-11-10", "2026-11-10T00:00:00.000Z"],
  ["today when it has none", "", "2026-12-22T00:00:00.000Z"],
])("opens the dialog on %s, in UTC, up to today", async (_day, value, day) => {
  await renderField(value);

  const dialog = await openDialog();

  expect(dialog.value.toISOString()).toBe(day);
  expect(dialog.maximumDate?.toISOString()).toBe("2026-12-22T00:00:00.000Z");
  expect(dialog.timeZoneName).toBe("UTC");
  expect(dialog.mode).toBe("date");
});

it("gives the day picked", async () => {
  const onChange = await renderField("2026-11-10");
  const dialog = await openDialog();

  const picked = new Date("2026-12-01T00:00:00.000Z");
  dialog.onValueChange?.(
    { nativeEvent: { timestamp: picked.getTime(), utcOffset: 0 } },
    picked,
  );

  expect(onChange.mock.calls).toEqual([["2026-12-01"]]);
});

it('gives "" on Clear', async () => {
  const onChange = await renderField("2026-11-10");
  const dialog = await openDialog();

  expect(dialog.neutralButton?.label).toBe("Clear");
  dialog.onNeutralButtonPress?.();

  expect(onChange.mock.calls).toEqual([[""]]);
});

it("shows a field's message under the day", async () => {
  await render(
    <DateField
      label="Applied date"
      value=""
      onChange={jest.fn()}
      error="Can't be in the future"
    />,
  );

  expect(screen.getByText("Can't be in the future")).toBeOnTheScreen();
});
