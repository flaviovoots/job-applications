import type { SyncResult } from "./engine";
import { createScheduler } from "./scheduler";

const NOW = "2026-12-15T11:00:00.000Z";
const YESTERDAY = "2026-12-14T09:00:00.000Z";
const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

let run: jest.Mock<Promise<SyncResult>, [onSlow: () => void]>;

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(NOW) });
  run = jest.fn();
});

afterEach(() => {
  jest.useRealTimers();
});

function advance(ms: number): Promise<void> {
  return jest.advanceTimersByTimeAsync(ms);
}

// The next sync runs until the test ends it.
function holdRun(): (result: SyncResult) => Promise<void> {
  let end!: (result: SyncResult) => void;
  run.mockReturnValueOnce(
    new Promise((resolve) => {
      end = resolve;
    }),
  );
  return async (result) => {
    end(result);
    await advance(0);
  };
}

// Checks that the next sync starts after `ms`, not before.
async function expectNextSyncAfter(ms: number): Promise<void> {
  const calls = run.mock.calls.length;
  await advance(ms - 1);
  expect(run).toHaveBeenCalledTimes(calls);
  await advance(1);
  expect(run).toHaveBeenCalledTimes(calls + 1);
}

describe("start", () => {
  it("syncs at once, then 5 minutes after each sync ends", async () => {
    const end = holdRun();
    run.mockResolvedValue("synced");
    const scheduler = createScheduler(run, null);

    scheduler.start();
    expect(run).toHaveBeenCalledTimes(1);

    // A slow one: the 5 minutes count from its end.
    await advance(MINUTE);
    await end("synced");
    await expectNextSyncAfter(5 * MINUTE);
    await expectNextSyncAfter(5 * MINUTE);
  });

  it.each<SyncResult>(["offline", "failed"])(
    "waits longer after each sync that ends %s, up to 15 minutes",
    async (result) => {
      run.mockResolvedValue(result);

      createScheduler(run, null).start();
      await advance(0);

      await expectNextSyncAfter(30 * SECOND);
      await expectNextSyncAfter(1 * MINUTE);
      await expectNextSyncAfter(2 * MINUTE);
      await expectNextSyncAfter(4 * MINUTE);
      await expectNextSyncAfter(8 * MINUTE);
      await expectNextSyncAfter(15 * MINUTE);
      await expectNextSyncAfter(15 * MINUTE);
    },
  );

  it("starts the waits over after a sync that worked", async () => {
    run
      .mockResolvedValueOnce("offline")
      .mockResolvedValueOnce("failed")
      .mockResolvedValueOnce("synced")
      .mockResolvedValue("offline");

    createScheduler(run, null).start();
    await advance(0);

    await expectNextSyncAfter(30 * SECOND);
    await expectNextSyncAfter(1 * MINUTE);
    await expectNextSyncAfter(5 * MINUTE);
    await expectNextSyncAfter(30 * SECOND);
  });

  // The app came back to the foreground, perhaps hours later.
  it("starts the waits over when started again", async () => {
    run.mockResolvedValue("offline");
    const scheduler = createScheduler(run, null);
    scheduler.start();
    await advance(0);
    await expectNextSyncAfter(30 * SECOND);
    await expectNextSyncAfter(1 * MINUTE);
    scheduler.stop();

    scheduler.start();
    await advance(0);

    await expectNextSyncAfter(30 * SECOND);
  });
});

describe("request", () => {
  it("gives the running sync's promise instead of starting another", async () => {
    const end = holdRun();
    run.mockResolvedValue("synced");
    const scheduler = createScheduler(run, null);
    scheduler.start();

    const first = scheduler.request();
    const second = scheduler.request();
    expect(second).toBe(first);
    expect(run).toHaveBeenCalledTimes(1);

    await end("offline");
    await expect(first).resolves.toBe("offline");

    await expect(scheduler.request()).resolves.toBe("synced");
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("takes the place of the sync that was waiting", async () => {
    run.mockResolvedValue("synced");
    const scheduler = createScheduler(run, null);
    scheduler.start();
    await advance(3 * MINUTE);

    await scheduler.request();
    expect(run).toHaveBeenCalledTimes(2);

    await expectNextSyncAfter(5 * MINUTE);
  });

  it("syncs once, without a next one, when the scheduler isn't started", async () => {
    run.mockResolvedValue("offline");

    await expect(createScheduler(run, null).request()).resolves.toBe("offline");
    await advance(HOUR);

    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe("requestSoon", () => {
  // Several changes made in a row go out together.
  it("syncs 2 seconds after its last call", async () => {
    run.mockResolvedValue("synced");
    const scheduler = createScheduler(run, null);
    scheduler.start();
    await advance(MINUTE);

    scheduler.requestSoon();
    await advance(1 * SECOND);
    scheduler.requestSoon();
    await expectNextSyncAfter(2 * SECOND);

    await expectNextSyncAfter(5 * MINUTE);
  });

  it("gives way to a sync that starts meanwhile", async () => {
    run.mockResolvedValue("synced");
    const scheduler = createScheduler(run, null);
    scheduler.start();
    await advance(MINUTE);

    scheduler.requestSoon();
    await advance(1 * SECOND);
    await scheduler.request();

    await expectNextSyncAfter(5 * MINUTE);
  });

  // The change may have missed the running sync, and the next one can be 15
  // minutes away.
  it.each<SyncResult>(["synced", "offline"])(
    "still syncs when a sync already running ends %s first",
    async (result) => {
      const end = holdRun();
      run.mockResolvedValue("synced");
      const scheduler = createScheduler(run, null);
      scheduler.start();

      scheduler.requestSoon();
      await advance(1 * SECOND);
      await end(result);

      await expectNextSyncAfter(1 * SECOND);
    },
  );

  it("is cancelled by stop", async () => {
    run.mockResolvedValue("synced");
    const scheduler = createScheduler(run, null);
    scheduler.start();
    await advance(MINUTE);

    scheduler.requestSoon();
    scheduler.stop();
    await advance(HOUR);

    expect(run).toHaveBeenCalledTimes(1);
  });

  // A change saved as the app leaves the foreground goes out when it's back.
  it("does nothing while stopped", async () => {
    run.mockResolvedValue("synced");
    const scheduler = createScheduler(run, null);

    scheduler.requestSoon();
    await advance(HOUR);

    expect(run).not.toHaveBeenCalled();
  });
});

describe("stop", () => {
  it.each<SyncResult>(["synced", "offline"])(
    "cancels the sync that waits after %s",
    async (result) => {
      run.mockResolvedValue(result);
      const scheduler = createScheduler(run, null);
      scheduler.start();
      await advance(0);

      scheduler.stop();
      await advance(HOUR);

      expect(run).toHaveBeenCalledTimes(1);
    },
  );

  it("lets a running sync end, with no next one", async () => {
    const end = holdRun();
    const scheduler = createScheduler(run, null);
    scheduler.start();

    scheduler.stop();
    await end("synced");
    await advance(HOUR);

    expect(run).toHaveBeenCalledTimes(1);
    expect(scheduler.getState()).toMatchObject({
      running: false,
      lastResult: "synced",
    });
  });

  // The server no longer accepts the token, so no later sync would work.
  it("happens by itself after a signedOut result", async () => {
    run.mockResolvedValue("signedOut");
    const scheduler = createScheduler(run, null);

    scheduler.start();
    await advance(HOUR);

    expect(run).toHaveBeenCalledTimes(1);
    expect(scheduler.getState().lastResult).toBe("signedOut");
  });
});

describe("the state", () => {
  it("says whether a sync runs and is slow, then how and when it ended", async () => {
    const end = holdRun();
    const scheduler = createScheduler(run, null);
    expect(scheduler.getState()).toEqual({
      running: false,
      slow: false,
      lastResult: null,
      lastSyncAt: null,
    });

    scheduler.start();
    expect(scheduler.getState()).toMatchObject({ running: true, slow: false });

    await advance(5 * SECOND);
    const onSlow = run.mock.calls[0][0];
    onSlow();
    expect(scheduler.getState()).toMatchObject({ running: true, slow: true });

    await advance(5 * SECOND);
    await end("synced");
    expect(scheduler.getState()).toEqual({
      running: false,
      slow: false,
      lastResult: "synced",
      lastSyncAt: "2026-12-15T11:00:10.000Z",
    });
  });

  // Opened offline, the app says when it last synced, even days ago.
  it.each<SyncResult>(["offline", "failed", "signedOut"])(
    "keeps the stored lastSyncAt when a sync ends %s",
    async (result) => {
      run.mockResolvedValue(result);
      const scheduler = createScheduler(run, YESTERDAY);
      expect(scheduler.getState().lastSyncAt).toBe(YESTERDAY);

      await scheduler.request();

      expect(scheduler.getState()).toEqual({
        running: false,
        slow: false,
        lastResult: result,
        lastSyncAt: YESTERDAY,
      });
    },
  );

  it("keeps the last result while the next sync runs", async () => {
    run.mockResolvedValueOnce("offline");
    const scheduler = createScheduler(run, null);
    await scheduler.request();
    holdRun();

    void scheduler.request();

    expect(scheduler.getState()).toMatchObject({
      running: true,
      lastResult: "offline",
    });
  });
});

// useSyncExternalStore reads the state after each call, and renders again
// only when it's another object.
describe("subscribe", () => {
  it("calls the listener on every change, until it unsubscribes", async () => {
    const end = holdRun();
    run.mockResolvedValue("synced");
    const scheduler = createScheduler(run, null);
    const listener = jest.fn();
    const unsubscribe = scheduler.subscribe(listener);

    const before = scheduler.getState();
    expect(scheduler.getState()).toBe(before);

    void scheduler.request();
    expect(listener).toHaveBeenCalledTimes(1);
    const during = scheduler.getState();
    expect(during).not.toBe(before);

    await end("synced");
    expect(listener).toHaveBeenCalledTimes(2);
    expect(scheduler.getState()).not.toBe(during);

    unsubscribe();
    await scheduler.request();
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
