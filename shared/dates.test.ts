import { afterEach, describe, expect, it, vi } from "vitest";
import {
  displayDay,
  formatDay,
  formatTime,
  localDay,
  parseDay,
  todayLocal,
} from "./dates.js";
import { MESSAGES } from "./fields.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("todayLocal", () => {
  // 23:30 in New York on 2026-11-14 is already 2026-11-15 in UTC.
  it("gives the local calendar date, not the UTC one", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-14T23:30:00-05:00"));
    expect(todayLocal()).toBe("2026-11-14");
  });
});

describe("displayDay", () => {
  // Local midnight in New York would still be the 13th.
  it("shows the calendar date without shifting the day", () => {
    expect(displayDay("2026-11-14")).toBe("Nov 14, 2026");
  });
});

describe("formatTime", () => {
  // 04:30 UTC on the 15th is 23:30 on the 14th in New York.
  it("shows an ISO instant in the local zone", () => {
    expect(formatTime("2026-11-15T04:30:00.000Z")).toBe(
      "Nov 14, 2026, 11:30 PM",
    );
  });
});

describe("localDay", () => {
  // 04:30 UTC on the 15th is 23:30 on the 14th in New York.
  it("shows the local calendar date of an ISO instant", () => {
    expect(localDay("2026-11-15T04:30:00.000Z")).toBe("Nov 14, 2026");
  });
});

// 23:30 in New York on 2026-11-14 is already 2026-11-15 in UTC.
const lateEvening = new Date("2026-11-14T23:30:00-05:00");

describe("parseDay", () => {
  it("gives UTC midnight for a valid date", () => {
    expect(parseDay("2026-11-14", lateEvening)).toEqual(
      new Date(Date.UTC(2026, 10, 14)),
    );
  });

  it("refuses impossible dates and other formats", () => {
    expect(parseDay("2026-02-30", lateEvening)).toBe(MESSAGES.badDate);
    expect(parseDay("2026-2-3", lateEvening)).toBe(MESSAGES.badDate);
    expect(parseDay("", lateEvening)).toBe(MESSAGES.badDate);
  });

  // Using the local date instead of UTC would refuse 2026-11-16 here.
  it("accepts tomorrow in UTC and refuses the day after", () => {
    expect(parseDay("2026-11-16", lateEvening)).toEqual(
      new Date(Date.UTC(2026, 10, 16)),
    );
    expect(parseDay("2026-11-17", lateEvening)).toBe(MESSAGES.futureDate);
  });
});

describe("formatDay", () => {
  it("formats in UTC, not in the local zone", () => {
    // Local midnight in New York is still the 13th.
    expect(formatDay(new Date(Date.UTC(2026, 10, 14)))).toBe("2026-11-14");
  });
});
