import type { SyncResult } from "./engine";

/** What the sync bar shows. */
export type SyncState = {
  running: boolean;
  /** The running sync waits for a server that is waking up. */
  slow: boolean;
  /** How the last sync ended, or null before the first one ends. */
  lastResult: SyncResult | null;
  /** The phone's time at the last sync that worked, or null without one. */
  lastSyncAt: string | null;
};

export type Scheduler = {
  /** Syncs at once, then keeps syncing until stopped. */
  start: () => void;
  /** Plans no more syncs. One that is running still ends. */
  stop: () => void;
  /** Syncs now, or joins the sync that is running, and gives its result. */
  request: () => Promise<SyncResult>;
  /**
   * Syncs 2 seconds after its last call, unless a sync starts before then.
   * Does nothing while stopped: the next start syncs at once.
   */
  requestSoon: () => void;
  /** The same object until something changes. */
  getState: () => SyncState;
  /** Calls the listener on every change; gives the function that ends it. */
  subscribe: (listener: () => void) => () => void;
};

const SECOND = 1_000;
const MINUTE = 60 * SECOND;

const SOON = 2 * SECOND;
const SYNC_EVERY = 5 * MINUTE;
// The waits after one failed sync, two in a row, and so on; the last one
// repeats.
const RETRY_AFTER = [
  30 * SECOND,
  1 * MINUTE,
  2 * MINUTE,
  4 * MINUTE,
  8 * MINUTE,
  15 * MINUTE,
];

/**
 * Decides when the syncs run, one at a time. `run` does one sync and never
 * rejects, as syncOnce; `lastSyncAt` is the stored one.
 */
export function createScheduler(
  run: (onSlow: () => void) => Promise<SyncResult>,
  lastSyncAt: string | null,
): Scheduler {
  let state: SyncState = {
    running: false,
    slow: false,
    lastResult: null,
    lastSyncAt,
  };
  const listeners = new Set<() => void>();
  let started = false;
  let failuresInARow = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Apart from `timer`, which a running sync sets again when it ends: a
  // change made during that sync still gets its own.
  let soonTimer: ReturnType<typeof setTimeout> | undefined;
  let current: Promise<SyncResult> | null = null;

  function setState(change: Partial<SyncState>): void {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  }

  function start(): void {
    started = true;
    failuresInARow = 0;
    void request();
  }

  function stop(): void {
    started = false;
    clearTimers();
  }

  function clearTimers(): void {
    clearTimeout(timer);
    clearTimeout(soonTimer);
  }

  function requestSoon(): void {
    if (!started) return;
    clearTimeout(soonTimer);
    soonTimer = setTimeout(request, SOON);
  }

  function request(): Promise<SyncResult> {
    current ??= sync();
    return current;
  }

  async function sync(): Promise<SyncResult> {
    clearTimers();
    setState({ running: true });
    const result = await run(() => setState({ slow: true }));
    current = null;

    if (result === "signedOut") stop();
    failuresInARow = result === "synced" ? 0 : failuresInARow + 1;
    if (started) timer = setTimeout(request, nextWait());

    setState({
      running: false,
      slow: false,
      lastResult: result,
      ...(result === "synced" && { lastSyncAt: new Date().toISOString() }),
    });
    return result;
  }

  function nextWait(): number {
    if (failuresInARow === 0) return SYNC_EVERY;
    return RETRY_AFTER[Math.min(failuresInARow, RETRY_AFTER.length) - 1];
  }

  return {
    start,
    stop,
    request,
    requestSoon,
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
