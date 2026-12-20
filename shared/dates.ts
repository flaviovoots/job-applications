import { MESSAGES } from "./fields.js";

// Today's calendar date in the user's zone, as YYYY-MM-DD.
export function todayLocal(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

const dayFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "UTC",
});

// A YYYY-MM-DD calendar date for display. new Date("YYYY-MM-DD") is UTC
// midnight, so formatting in UTC keeps the same day in every zone.
export function displayDay(yyyyMmDd: string): string {
  return dayFormat.format(new Date(yyyyMmDd));
}

// No timeZone, so the browser's own zone applies.
const timeFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
});

// An ISO instant (such as a status change's changedAt) in local time.
export function formatTime(iso: string): string {
  return timeFormat.format(new Date(iso));
}

// No timeZone either, unlike dayFormat.
const localDayFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
});

// The local calendar date of an ISO instant (such as a deletedAt).
export function localDay(iso: string): string {
  return localDayFormat.format(new Date(iso));
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

// A calendar date as UTC midnight, or the message saying why it's refused.
// The cut-off is tomorrow in UTC, so a user west of UTC can still enter
// today's local date in the evening.
export function parseDay(s: string, now: Date): Date | string {
  const match = DAY.exec(s);
  if (!match) return MESSAGES.badDate;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  // Date.UTC rolls 2026-02-30 over to March 2, so the round trip differs.
  if (formatDay(date) !== s) return MESSAGES.badDate;
  const tomorrow = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
  );
  if (date.getTime() > tomorrow) return MESSAGES.futureDate;
  return date;
}

export function formatDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}
