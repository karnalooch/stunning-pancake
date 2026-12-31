/* eslint-env jest */
/* eslint-disable @typescript-eslint/no-require-imports -- a new run of JS loads the modules anew */
/**
 * STOP was pressed and JS died before the end of the ride was recorded (#973): the next JS ends the
 * ride at the moment of the press. As in waitingDeliveries.test.ts the GPS code is real, the queue of
 * Android is modelled, and all places are made up.
 */
import { KILLED, resetWorld, world } from './support/gpsWorld';
import { come, queue, resetQueue } from './support/waitingQueue';

jest.mock('expo', () => require('./support/waitingQueue').expoWithQueue());
jest.mock('@react-native-community/netinfo', () => require('./support/gpsWorld').factories.netInfo());
jest.mock('expo-location', () => require('./support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('./support/gpsWorld').factories.taskManager());
jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn(), setAnalyticsEvent: jest.fn() }));
jest.mock('../../src/services/gpsLocalExport', () => ({ saveLocalRideSnapshot: async () => null }));
jest.mock('../../src/services/gpsWsIngest', () => ({ WS_INGEST_ENABLED: false, postTelemetryBatchViaWs: async () => null }));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'http://telemetry.test' }));
jest.mock('../../src/services/gpsEncryptedStorage', () => require('./support/gpsWorld').factories.encryptedStorage());
jest.mock('../../src/services/gpsFinalization', () => require('./support/gpsWorld').factories.finalization());
jest.mock('../../src/services/apiClient', () => require('./support/gpsWorld').factories.apiClient());
jest.mock('axios', () => require('./support/gpsWorld').factories.axios());

jest.setTimeout(60_000);

const RIDE = 901;
const NOTE = 'gps_pressed_stop';
let now = 1_700_000_000_000;
/** When the phone was switched on. */
let bootAt = 0;
let startedAt = 0;
let m: typeof import('../../src/services/GpsSyncManager');
let ride: InstanceType<typeof m.GpsSyncManager>;

// The mock of `expo` and this file have to see the same queue after `resetModules`.
jest.mock('./support/waitingQueue', () => {
  const g = globalThis as unknown as { __waitingQueue?: unknown };
  g.__waitingQueue ??= jest.requireActual('./support/waitingQueue');
  return g.__waitingQueue;
});

function startJs(owner: number | null = 1): void {
  m?.stopGpsBackgroundSync();
  jest.resetModules();
  world().taskHandler = null;
  m = require('../../src/services/GpsSyncManager');
  if (owner) m.setActiveGpsOwner(owner);
  ride = new m.GpsSyncManager('dev', owner ?? 1);
}

const place = (metres: number, timestamp: number) => ({
  coords: { latitude: 52 + (metres / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100, speed: 5, accuracy: 5 },
  timestamp,
});
/** 5 s later the phone is `metres` north of the start. */
async function go(metres: number, dead = false): Promise<void> {
  now += 5_000;
  await come([place(metres, now)], dead);
}
/** The places number `from` to `to`, 25 m apart, while JS is dead. */
async function goDead(from: number, to: number): Promise<void> {
  for (let i = from; i <= to; i += 1) await go(i * 25, true);
}
const stored = (key: string) => JSON.parse(world().mem.get(key) ?? 'null');
type Point = { lat: number; activity_id: number };
/** Every place of the ride, also those that are put away for sending. */
const recorded = (activityId = RIDE) =>
  [...((stored('gps_outbox') ?? []) as { points: Point[] }[]).flatMap((e) => e.points), ...((stored('gps_buffer') ?? []) as Point[])]
    .filter((p) => p.activity_id === activityId)
    .map((p) => Math.round(((p.lat - 52) * Math.PI * 6371e3) / 180) || 0);
const upTo = (last: number) => Array.from({ length: last + 1 }, (_, i) => i * 25);
const ends = () =>
  ((stored('pending_finalizations') ?? []) as { activity_id: number; end_time: string; owner_user_id: number }[]).map((e) => [
    e.activity_id,
    e.owner_user_id,
    Date.parse(e.end_time),
  ]);
const incomplete = () =>
  ((stored('ride_gaps') ?? []) as { activityId: number; incomplete?: boolean }[]).some((g) => g.activityId === RIDE && g.incomplete);
const isGpsOn = () => [queue.watched !== null, world().taskRegistered];
/** Runs in each break of JS; it may take its time. */
const inBreaks = (work: () => Promise<void> | void) =>
  Object.defineProperty(world(), 'hasStartedGate', { configurable: true, get: () => work() ?? null, set: () => undefined });
const noBreaks = () => Object.defineProperty(world(), 'hasStartedGate', { configurable: true, writable: true, value: null });

/**
 * JS runs `work` and dies for good when `kill` is called: nothing it does later reaches the phone.
 * False: it lived to the end.
 */
async function dies(work: () => Promise<unknown>, arm: (kill: () => void) => void): Promise<boolean> {
  let left: (() => void) | null = null;
  arm(() => {
    if (left) return;
    const mem = new Map(world().mem);
    const { taskRegistered } = world();
    const phone = JSON.stringify(queue);
    left = () => {
      Object.assign(world(), { mem, taskRegistered });
      Object.assign(queue, JSON.parse(phone));
    };
    world().onRead = world().onWrite = () => {
      throw new Error(KILLED);
    };
  });
  await work().catch(() => undefined);
  noBreaks();
  Object.assign(world(), { onRead: null, onWrite: null });
  if (!left) return false;
  m.stopGpsBackgroundSync();
  (left as () => void)();
  return true;
}
/** STOP is pressed and JS dies in its first break. */
async function diesInStop(stop: () => Promise<unknown>, activityId = RIDE): Promise<number> {
  const pressedAt = now;
  expect(await dies(stop, (kill) => inBreaks(kill))).toBe(true);
  // Something was taken, not all, and the end is not recorded.
  expect(recorded(activityId).length).toBeGreaterThan(2);
  expect(ends()).toEqual([]);
  expect(isGpsOn()).toEqual([true, true]);
  return pressedAt;
}
/** Nobody waits for the last of its work in the background. */
const settled = async () => {
  for (let i = 0; i < 50; i += 1) await new Promise((r) => setImmediate(r));
};

const PATHS: [string, () => Promise<unknown>][] = [
  ['STOP', () => ride.stopTracking()],
  ['the end from the crash screen', () => m.endOpenRideOnPhone()],
];

beforeAll(() => startJs(), 120_000); // the first load of the app code is slow
beforeEach(async () => {
  resetWorld();
  resetQueue();
  world().online = false;
  world().serverOwners.set(RIDE, 1);
  bootAt = now - 3_600_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.spyOn(performance, 'now').mockImplementation(() => now - bootAt);
  for (const how of ['error', 'warn', 'info'] as const) jest.spyOn(console, how).mockImplementation(() => undefined);
  startJs();
  startedAt = now;
  await ride.startTracking(RIDE);
  m.stopGpsBackgroundSync();
  await go(0);
  await go(25);
});
afterEach(() => {
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
});

describe.each(PATHS)('JS dies while %s takes what waited', (_name, stop) => {
  test.each<[string, number | null, () => Promise<unknown>]>([
    ['a position', 1, () => go(32 * 25)],
    ['a position, nobody signed in', null, () => go(32 * 25)],
    ['a position, another account signed in', 2, () => go(32 * 25)],
    ['the opening of the app', 1, () => m.recoverGpsDataOnLaunch()],
    ['the screen of the ride', 1, async () => expect(await m.restoreRideTrackingAfterRelaunch(1)).toBeNull()],
    ['the return to a ride after a relaunch', 1, async () => expect(await m.resumeTrackingAfterRelaunch(1)).toBe(false)],
    ['the question about an open ride', 1, async () => expect(await m.hasUnfinishedRideOf(1)).toBe(false)],
    ['STOP again', 1, () => ride.stopTracking()],
    ['the end from the crash screen', 1, () => m.endOpenRideOnPhone()],
  ])('%s starts the next JS: the ride ended at the press', async (_who, owner, wake) => {
    await goDead(2, 21);
    startJs();
    const pressedAt = await diesInStop(stop);
    // Android goes on giving positions.
    await goDead(22, 31);
    startJs(owner);
    await wake();
    await settled();
    expect(isGpsOn()).toEqual([false, false]);
    // Android may forget those from after STOP too: nobody will ask for them.
    expect(queue.saved.slice(-1)).toEqual([queue.kept.at(-1)!.number]);
    await go(33 * 25).catch(() => undefined);
    expect(ends()).toEqual([[RIDE, 1, pressedAt]]);
    expect(recorded()).toEqual(upTo(21));
    expect(isGpsOn()).toEqual([false, false]);
    expect(incomplete()).toBe(false);
    expect(world().mem.has(NOTE)).toBe(false);
  });

  test('at any write: once the press is noted, the ride ends at it, with every place before it once', async () => {
    await goDead(2, 9);
    const mem = new Map(world().mem);
    const phone = JSON.stringify(queue);
    const from = now;
    const wrong: string[] = [];
    let kills = 0;
    let goesOn = 0;
    for (let at = 1; ; at += 1) {
      Object.assign(world(), { mem: new Map(mem), taskRegistered: true });
      Object.assign(queue, JSON.parse(phone));
      now = from;
      startJs();
      const killed = await dies(stop, (kill) => {
        let n = 0;
        world().onWrite = () => {
          n += 1;
          if (n < at) return;
          kill();
          throw new Error(KILLED);
        };
      });
      if (!killed) break;
      kills += 1;
      const noted = world().mem.has(NOTE) || ends().length > 0;
      const on = queue.watched !== null;
      await goDead(10, 11);
      startJs();
      if (on) await go(12 * 25);
      else await m.recoverGpsDataOnLaunch();
      await settled();
      if (!noted) {
        goesOn += 1;
        if (ends().length || recorded().length !== 13) wrong.push(`${at}: not noted, ${recorded().join(' ')}`);
        continue;
      }
      const places = recorded();
      // The filter notes a point before the point is stored, so the one being written may be missing.
      const missing = upTo(9).filter((p) => !places.includes(p));
      const isEnd = JSON.stringify(ends()) === JSON.stringify([[RIDE, 1, from]]);
      const isTwice = new Set(places).size !== places.length;
      if (!isEnd || isTwice || missing.length > 1 || Math.max(...places) > 225 || isGpsOn().includes(true)) {
        wrong.push(`${at}: ${JSON.stringify(ends())} gps ${isGpsOn().join()} ${places.join(' ')}`);
      }
    }
    expect(wrong).toEqual([]);
    expect(kills).toBeGreaterThan(10);
    // The note is the very first thing STOP stores.
    expect(goesOn).toBe(1);
  });

  test('the phone restarts too: what is known to be from before STOP is in the ride, the rest is not deleted', async () => {
    // One delivery of an earlier run of the phone, whose clocks tell nothing about this press.
    await goDead(2, 16);
    queue.kept.at(-1)!.cameMs += 900_000;
    await goDead(17, 21);
    const unknown = queue.kept.at(-6)!.number;
    startJs();
    const pressedAt = await diesInStop(stop);
    await goDead(22, 24);
    now += 60_000;
    bootAt = now - 20_000;
    startJs();
    await go(40 * 25);
    await settled();
    expect(ends()).toEqual([[RIDE, 1, pressedAt]]);
    expect(recorded()).toEqual(upTo(21).filter((p) => p !== 16 * 25));
    expect(isGpsOn()).toEqual([false, false]);
    expect(queue.saved).not.toContain(unknown);
    expect(incomplete()).toBe(true);
    expect((console.info as jest.Mock).mock.calls.flat()).toContain(`[GPS] waiting delivery ${unknown} refused: unknown_time`);
  });

  test('the phone restarts right after STOP: a position of its new run is not in the ride and not deleted', async () => {
    await goDead(2, 21);
    startJs();
    const pressedAt = await diesInStop(stop);
    now += 60_000;
    bootAt = now - 20_000;
    startJs();
    await go(40 * 25);
    await settled();
    expect(ends()).toEqual([[RIDE, 1, pressedAt]]);
    expect(recorded()).toEqual(upTo(21));
    expect(isGpsOn()).toEqual([false, false]);
    expect(queue.saved).not.toContain(queue.number);
  });

  test('a ride started without a network, and the phone restarts: sent later it is one ride that ends at the press', async () => {
    resetWorld();
    resetQueue();
    Object.assign(world(), { online: false, idPerStartTime: new Map() });
    startJs();
    const storage = (await require('../../src/services/gpsEncryptedStorage').initializeGpsStorage())!;
    const request = { type: 'BIKE', start_time: new Date(now).toISOString(), client_request_id: 'made-at-start' };
    const local: number = require('../../src/services/rideIds').registerLocalRide(storage, { owner: 1, ...request });
    await ride.startTracking(local);
    m.stopGpsBackgroundSync();
    await go(0);
    await goDead(1, 21);
    startJs();
    const pressedAt = await diesInStop(stop, local);
    now += 60_000;
    bootAt = now - 20_000;
    startJs();
    await m.recoverGpsDataOnLaunch();
    expect(ends()).toEqual([[local, 1, pressedAt]]);
    expect(isGpsOn()).toEqual([false, false]);
    expect(world().sessionCreates).toBe(0);

    now += 600_000;
    startJs();
    world().online = true;
    await m.recoverGpsDataOnLaunch();
    // The asking without a network and with it is the same request.
    expect(world().sessionBodies.every((b) => b.client_request_id === 'made-at-start')).toBe(true);
    const [server] = [...world().idPerStartTime!.values()];
    expect(world().idPerStartTime!.size).toBe(1);
    expect([...world().finalized.keys()]).toEqual([server]);
    expect(Date.parse(world().finalized.get(server!)!.endTime!)).toBe(pressedAt);
    expect(world().batches.every((b) => b.activityId === server)).toBe(true);
    expect(world().batches.flatMap((b) => b.lats)).toHaveLength(22);
    expect(new Set(world().batches.flatMap((b) => b.lats)).size).toBe(22);
    expect(ends()).toEqual([]);
  });

  test('the phone does not answer in a break: STOP waits a second for it, no longer', async () => {
    await goDead(2, 9);
    startJs();
    inBreaks(() => (ends().length ? undefined : new Promise<void>(() => undefined)));
    const pressedAt = now;
    await stop();
    noBreaks();
    expect(ends()).toEqual([[RIDE, 1, pressedAt]]);
    expect(recorded()).toEqual(upTo(9));
  });

  test.each([['at once', false], ['only later', true]])(
    'STOP fails and its note can be deleted %s: the ride goes on, also in the next JS',
    async (_when, isStuck) => {
      await goDead(2, 21);
      startJs();
      world().onWrite = (key) => {
        if (key === 'pending_finalizations' || (isStuck && key === NOTE && world().mem.has(NOTE))) throw new Error('full');
      };
      await expect(stop()).rejects.toThrow('full');
      expect(world().mem.has(NOTE)).toBe(isStuck);
      world().onWrite = null;
      m.stopGpsBackgroundSync();
      await go(22 * 25);
      expect(world().mem.has(NOTE)).toBe(false);
      startJs();
      await go(23 * 25);
      expect(ends()).toEqual([]);
      expect(recorded()).toEqual(upTo(23));
      expect(isGpsOn()).toEqual([true, true]);
    },
  );

  test('the store does not take the note: STOP ends the ride as it did', async () => {
    await goDead(2, 21);
    startJs();
    world().onWrite = (key) => {
      if (key === NOTE) throw new Error('full');
    };
    const pressedAt = now;
    await stop();
    expect(ends()).toEqual([[RIDE, 1, pressedAt]]);
    expect(recorded()).toEqual(upTo(21));
    expect(isGpsOn()).toEqual([false, false]);
  });

  test('the next JS cannot record the end yet: it records nothing else, and the next position ends the ride', async () => {
    await goDead(2, 21);
    startJs();
    const pressedAt = await diesInStop(stop);
    startJs();
    world().onWrite = (key) => {
      if (key === 'pending_finalizations') throw new Error('full');
    };
    await go(22 * 25).catch(() => undefined);
    expect(ends()).toEqual([]);
    expect(Math.max(...recorded())).toBeLessThanOrEqual(21 * 25);
    world().onWrite = null;
    await go(23 * 25);
    await settled();
    expect(ends()).toEqual([[RIDE, 1, pressedAt]]);
    expect(recorded()).toEqual(upTo(21));
    expect(isGpsOn()).toEqual([false, false]);
  });

  test('the next JS starts another ride: the one before ended at the press', async () => {
    await goDead(2, 21);
    startJs();
    const pressedAt = await diesInStop(stop);
    await goDead(22, 23);
    startJs();
    world().serverOwners.set(902, 1);
    now += 60_000;
    await ride.startTracking(902);
    m.stopGpsBackgroundSync();
    await go(1_000);
    expect(ends()).toEqual([[RIDE, 1, pressedAt]]);
    expect(recorded()).toEqual(upTo(21));
    expect(recorded(902)).toEqual([1_000]);
    expect(world().mem.has(NOTE)).toBe(false);
  });

  test.each<[string, object]>([
    ['another ride', { ride: '1.5' }],
    ['another activity with the same ride key', { activityId: RIDE + 1 }],
    ['the same ride of another account', { ride: '2.1700000000000' }],
    ['the stretch before a resume', { leg: 5 }],
  ])('a note of %s ends nothing', async (_what, other) => {
    await goDead(2, 21);
    startJs();
    await diesInStop(stop);
    world().mem.set(NOTE, JSON.stringify({ ...stored(NOTE), ...other }));
    startJs();
    await go(22 * 25);
    expect(ends()).toEqual([]);
    expect(recorded()).toEqual(upTo(22));
    expect(world().mem.has(NOTE)).toBe(false);
  });

  test('a sign-out in the middle of it: the end is recorded for the owner, at the press', async () => {
    await goDead(2, 21);
    startJs();
    let signedOut = false;
    inBreaks(() => {
      if (signedOut) return;
      signedOut = true;
      now += 3_000;
      m.setActiveGpsOwner(null);
    });
    const pressedAt = now;
    await stop();
    noBreaks();
    await settled();
    expect(signedOut).toBe(true);
    expect(ends()).toEqual([[RIDE, 1, pressedAt]]);
    expect(stored('pending_finalizations')[0].ride_seconds).toBe((pressedAt - startedAt) / 1000);
    expect(recorded()).toEqual(upTo(21));
    expect(isGpsOn()).toEqual([false, false]);
  });
});
