import { act, render, screen } from "@testing-library/react-native";
import { fireEvent, renderRouter } from "expo-router/testing-library";
import { Text } from "react-native";

import { type QueueCounts, useQueueCounts } from "../store/queries";
import type { SyncState } from "./scheduler";
import { SyncBar } from "./SyncBar";
import { useSync } from "./SyncProvider";

// Factories, since the real files load native modules, which throw on import
// outside a build that has them.
jest.mock("./SyncProvider", () => ({ useSync: jest.fn() }));
jest.mock("../store/queries", () => ({ useQueueCounts: jest.fn() }));

// Noon, so the day before is the same one in every time zone.
const NOW = Date.parse("2026-12-15T12:00:00.000Z");
const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  setCounts({ waiting: 0, problems: 0 });
});

afterEach(() => {
  jest.useRealTimers();
});

function setSync(state: Partial<SyncState>): void {
  jest.mocked(useSync).mockReturnValue({
    state: {
      running: false,
      slow: false,
      lastResult: null,
      lastSyncAt: null,
      ...state,
    },
    syncNow: jest.fn(),
    syncSoon: jest.fn(),
  });
}

// What the phone's database holds; undefined until it's read.
function setCounts(counts: QueueCounts | undefined): void {
  jest
    .mocked(useQueueCounts)
    .mockReturnValue({ data: counts } as ReturnType<typeof useQueueCounts>);
}

function ago(ms: number): string {
  return new Date(NOW - ms).toISOString();
}

function expectText(text: string): void {
  expect(screen.getByText(text)).toBeOnTheScreen();
}

const SYNCED: Partial<SyncState> = {
  lastResult: "synced",
  lastSyncAt: ago(5 * MINUTE),
};

it.each<[string, string, Partial<SyncState>]>([
  ["Syncing…", "the first sync runs", { running: true }],
  ["Syncing…", "the first sync is about to start", {}],
  ["Waking server…", "the first sync is slow", { running: true, slow: true }],
  [
    "Waking server…",
    "a later sync is slow",
    { ...SYNCED, running: true, slow: true },
  ],
  [
    "All changes synced · 5 min ago",
    "a later sync runs",
    { ...SYNCED, running: true },
  ],
  [
    "Offline · synced 5 min ago",
    "the last sync was offline",
    { ...SYNCED, lastResult: "offline" },
  ],
  [
    "Sync failed · synced 5 min ago",
    "the last sync failed",
    { ...SYNCED, lastResult: "failed" },
  ],
  [
    "Offline · not synced yet",
    "the only syncs were offline",
    { lastResult: "offline" },
  ],
  [
    "Sync failed · not synced yet",
    "the only syncs failed",
    { lastResult: "failed" },
  ],
])("says %s when %s", async (text, _when, state) => {
  setSync(state);

  await render(<SyncBar />);

  expectText(text);
});

it.each([
  ["just now", 0],
  ["just now", MINUTE - 1],
  ["1 min ago", MINUTE],
  ["59 min ago", HOUR - 1],
  ["1 h ago", HOUR],
  ["2 h ago", 2 * HOUR + 30 * MINUTE],
  ["23 h ago", 24 * HOUR - 1],
  ["Dec 14, 2026", 24 * HOUR],
  // The phone's clock was set back after the sync.
  ["just now", -HOUR],
])("says %s for a sync %d ms ago", async (text, ms) => {
  setSync({ lastResult: "synced", lastSyncAt: ago(ms) });

  await render(<SyncBar />);

  expectText(`All changes synced · ${text}`);
});

describe("with changes waiting", () => {
  it.each<[string, string, number, Partial<SyncState>]>([
    ["1 change waiting", "a sync is about to send it", 1, SYNCED],
    ["3 changes waiting", "there are more", 3, SYNCED],
    ["3 changes waiting", "the first sync runs", 3, { running: true }],
    [
      "3 changes waiting · offline",
      "the last sync was offline",
      3,
      { ...SYNCED, lastResult: "offline" },
    ],
    [
      "3 changes waiting · sync failed",
      "the last sync failed",
      3,
      { ...SYNCED, lastResult: "failed" },
    ],
    [
      "Waking server…",
      "the server is waking up to take them",
      3,
      { ...SYNCED, running: true, slow: true },
    ],
  ])("says %s when %s", async (text, _when, waiting, state) => {
    setCounts({ waiting, problems: 0 });
    setSync(state);

    await render(<SyncBar />);

    expectText(text);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("says how the last sync went until they're counted", async () => {
    setCounts(undefined);
    setSync(SYNCED);

    await render(<SyncBar />);

    expectText("All changes synced · 5 min ago");
  });
});

describe("with Sync problems", () => {
  it.each([
    ["All changes synced · 5 min ago", 0],
    ["3 changes waiting", 3],
  ])("links to them beside %s", async (text, waiting) => {
    setCounts({ waiting, problems: 2 });
    setSync(SYNCED);
    await renderRouter(
      {
        index: SyncBar,
        "sync-problems": () => <Text>The problems screen</Text>,
      },
      { initialUrl: "/" },
    );
    expectText(text);

    await act(async () => {
      fireEvent.press(screen.getByRole("link", { name: "Sync problems (2)" }));
    });

    expectText("The problems screen");
  });
});

describe("as time passes", () => {
  function advance(ms: number): Promise<void> {
    return act(() => jest.advanceTimersByTimeAsync(ms));
  }

  it("moves on at each full minute since the sync", async () => {
    setSync({ lastResult: "synced", lastSyncAt: ago(30 * SECOND) });
    await render(<SyncBar />);

    await advance(30 * SECOND - 1);
    expectText("All changes synced · just now");
    await advance(1);
    expectText("All changes synced · 1 min ago");

    await advance(MINUTE - 1);
    expectText("All changes synced · 1 min ago");
    await advance(1);
    expectText("All changes synced · 2 min ago");
  });

  it("starts over at the next sync", async () => {
    setSync({ lastResult: "synced", lastSyncAt: ago(0) });
    const { rerender } = await render(<SyncBar />);
    // Minute by minute, since the bar renders only once act ends.
    for (let i = 0; i < 5; i++) await advance(MINUTE);
    await advance(20 * SECOND);
    expectText("All changes synced · 5 min ago");

    setSync({
      lastResult: "synced",
      lastSyncAt: new Date(Date.now()).toISOString(),
    });
    await rerender(<SyncBar />);
    expectText("All changes synced · just now");

    await advance(MINUTE);
    expectText("All changes synced · 1 min ago");
  });

  it("leaves no timer behind", async () => {
    setSync({ lastResult: "synced", lastSyncAt: ago(0) });
    const { unmount } = await render(<SyncBar />);
    // The second lets React's own short timers run out, here and below.
    await advance(SECOND);
    expect(jest.getTimerCount()).toBe(1);

    await unmount();
    await advance(SECOND);

    expect(jest.getTimerCount()).toBe(0);
  });
});
