/* eslint-env jest */
/* eslint-disable @typescript-eslint/no-require-imports -- a new run of JS loads the modules anew */
/**
 * Android needs longer than its limit to write a delivery down (#973): JS gets it without knowing
 * whether it is kept. When STOP or a pause has come in between, JS does not record it, and the ride is
 * incomplete only until it is proven that nothing is missing. A real loss stays noted for good. The GPS
 * code is real, the queue of Android is modelled, and all places are made up.
 */
import { KILLED, resetWorld, world } from './support/gpsWorld';
import { come, comeLate, queue, resetQueue } from './support/waitingQueue';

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
let now = 1_700_000_000_000;
/** When the phone was switched on. */
let bootAt = 0;
let m: typeof import('../../src/services/GpsSyncManager');
let ride: InstanceType<typeof m.GpsSyncManager>;

// The mock of `expo` and this file have to see the same queue after `resetModules`.
jest.mock('./support/waitingQueue', () => {
  const g = globalThis as unknown as { __waitingQueue?: unknown };
  g.__waitingQueue ??= jest.requireActual('./support/waitingQueue');
  return g.__waitingQueue;
});

function startJs(owner = 1): void {
  m?.stopGpsBackgroundSync();
  jest.resetModules();
  world().taskHandler = null;
  m = require('../../src/services/GpsSyncManager');
  m.setActiveGpsOwner(owner);
  ride = new m.GpsSyncManager('dev', owner);
}

const place = (metres: number, timestamp: number) => ({
  coords: { latitude: 52 + (metres / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100, speed: 5, accuracy: 5 },
  timestamp,
});
/** 5 s later the phone is at place `i`, 25 m after the one before. */
async function go(i: number, dead = false): Promise<void> {
  now += 5_000;
  await come([place(i * 25, now)], dead);
}
/** The same, but Android is slow to write it down. */
function goLate(i: number) {
  now += 5_000;
  return comeLate([place(i * 25, now)]);
}
async function goDead(from: number, to: number): Promise<void> {
  for (let i = from; i <= to; i += 1) await go(i, true);
}
const stored = (key: string) => JSON.parse(world().mem.get(key) ?? 'null');
type Point = { lat: number };
/** Every place of the ride, also those that are put away for sending. */
const recorded = () =>
  [...((stored('gps_outbox') ?? []) as { points: Point[] }[]).flatMap((e) => e.points), ...((stored('gps_buffer') ?? []) as Point[])].map(
    (p) => Math.round(((p.lat - 52) * Math.PI * 6371e3) / 180 / 25) || 0,
  );
const upTo = (last: number) => Array.from({ length: last + 1 }, (_, i) => i);
const ends = () => ((stored('pending_finalizations') ?? []) as { end_time: string }[]).map((e) => Date.parse(e.end_time));
const gap = () => ((stored('ride_gaps') ?? []) as { activityId: number; incomplete?: boolean }[]).find((g) => g.activityId === RIDE);
const incomplete = () => Boolean(gap()?.incomplete);
/** `work` in the first break of JS. */
const inFirstBreak = (work: () => Promise<void> | void) => {
  let done = false;
  Object.defineProperty(world(), 'hasStartedGate', {
    configurable: true,
    get: () => {
      if (done) return null;
      done = true;
      return work() ?? null;
    },
    set: () => undefined,
  });
};
/** The end of the ride is recorded (`atEnd`), and then the store refuses the state of the ride once. */
const refusesAfterEnd = (atEnd?: () => void) => {
  const seen = { ended: false, refused: false };
  world().onWrite = (key) => {
    if (key === 'pending_finalizations' && !seen.ended) {
      seen.ended = true;
      atEnd?.();
    } else if (key === 'tracking_state' && seen.ended && !seen.refused) {
      seen.refused = true;
      throw new Error('full');
    }
  };
  return seen;
};
const noBreaks = () => Object.defineProperty(world(), 'hasStartedGate', { configurable: true, writable: true, value: null });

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
  await ride.startTracking(RIDE);
  m.stopGpsBackgroundSync();
  await go(0);
  await go(1);
  await goDead(2, 21);
  startJs();
});
afterEach(() => {
  noBreaks();
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
});

describe.each(PATHS)('a late delivery meets %s', (_name, stop) => {
  test('it came after the press: nothing of the ride is missing', async () => {
    const pressedAt = now;
    inFirstBreak(async () => {
      const late = goLate(22);
      await late.tell();
      // Until it is proven, the ride counts as incomplete.
      expect(incomplete()).toBe(true);
      late.write();
    });
    await stop();
    expect(ends()).toEqual([pressedAt]);
    expect(recorded()).toEqual(upTo(21));
    expect(incomplete()).toBe(false);
    // A ride without a gap takes no place.
    expect(gap()).toBeUndefined();
  });

  test('it came after the press and was never written: the ride is complete all the same', async () => {
    inFirstBreak(async () => {
      const late = goLate(22);
      await late.tell();
      late.refuse();
    });
    await stop();
    expect(recorded()).toEqual(upTo(21));
    expect(incomplete()).toBe(false);
  });

  test.each([
    ['before JS hears of it', true],
    ['after JS has heard of it', false],
  ])('it came before the press and is written %s: it is in the ride', async (_when, isFirst) => {
    const late = goLate(22);
    inFirstBreak(async () => {
      if (isFirst) late.write();
      await late.tell();
      if (!isFirst) late.write();
    });
    await stop();
    expect(recorded()).toEqual(upTo(22));
    expect(incomplete()).toBe(false);
  });

  test('STOP has taken it, and only then JS hears of it: it is in the ride', async () => {
    const late = goLate(22);
    late.write();
    let isTold = false;
    Object.defineProperty(world(), 'hasStartedGate', {
      configurable: true,
      get: () => {
        if (isTold || !recorded().includes(22)) return null;
        isTold = true;
        return late.tell();
      },
      set: () => undefined,
    });
    await goDead(23, 27);
    await stop();
    expect(isTold).toBe(true);
    expect(recorded()).toEqual(upTo(27));
    expect(incomplete()).toBe(false);
  });

  test.each<[string, (late: ReturnType<typeof goLate>) => void]>([
    ['is not accepted', (late) => late.refuse()],
    ['leaves nothing at all', () => undefined],
  ])('it came before the press and %s: the loss is noted for good', async (_how, fate) => {
    const late = goLate(22);
    inFirstBreak(async () => {
      await late.tell();
      fate(late);
    });
    await stop();
    expect(recorded()).toEqual(upTo(21));
    expect(incomplete()).toBe(true);
    startJs();
    await m.recoverGpsDataOnLaunch();
    expect(incomplete()).toBe(true);
  });

  test('it came before the press, and JS hears of it only when the end is recorded: the loss is noted', async () => {
    const late = goLate(22);
    await stop();
    await late.tell();
    expect(recorded()).toEqual(upTo(21));
    expect(incomplete()).toBe(true);
  });

  test('it came after the press, and JS hears of it only when the end is recorded: nothing is missing', async () => {
    let late!: ReturnType<typeof goLate>;
    inFirstBreak(() => {
      late = goLate(22);
    });
    await stop();
    await late.tell();
    expect(incomplete()).toBe(false);
  });

  test('it came before the press and is written when the ride has been counted: the loss is noted', async () => {
    const late = goLate(22);
    world().onWrite = (key) => {
      if (key !== 'pending_finalizations' || queue.kept.some((k) => k.number === late.number)) return;
      late.write();
    };
    await stop();
    world().onWrite = null;
    expect(recorded()).toEqual(upTo(21));
    expect(incomplete()).toBe(true);
    // It stays with Android, encrypted.
    expect(queue.saved).not.toContain(late.number);
  });

  test('JS dies at any write after it has heard of it: the next one proves the same', async () => {
    const mem = new Map(world().mem);
    const phone = JSON.stringify(queue);
    const from = now;
    const wrong: string[] = [];
    let kills = 0;
    for (let at = 1; ; at += 1) {
      Object.assign(world(), { mem: new Map(mem), taskRegistered: true, onWrite: null, onRead: null });
      Object.assign(queue, JSON.parse(phone));
      now = from;
      startJs();
      const before = goLate(22);
      before.write();
      let writes = 0;
      let left: { mem: Map<string, string>; phone: string; taskRegistered: boolean } | null = null;
      inFirstBreak(async () => {
        await before.tell();
        now += 1_000;
        const after = goLate(23);
        after.write();
        await after.tell();
        world().onWrite = () => {
          writes += 1;
          if (writes < at) return;
          left ??= { mem: new Map(world().mem), phone: JSON.stringify(queue), taskRegistered: world().taskRegistered };
          world().onRead = () => {
            throw new Error(KILLED);
          };
          throw new Error(KILLED);
        };
      });
      const pressedAt = now;
      await stop().catch(() => undefined);
      noBreaks();
      Object.assign(world(), { onWrite: null, onRead: null });
      if (!left) break;
      kills += 1;
      m.stopGpsBackgroundSync();
      const { phone: queueThen, ...rest } = left as { mem: Map<string, string>; phone: string; taskRegistered: boolean };
      Object.assign(world(), rest);
      Object.assign(queue, JSON.parse(queueThen));
      startJs();
      await m.recoverGpsDataOnLaunch();
      if (ends().length === 0) await go(24);
      for (let i = 0; i < 50; i += 1) await new Promise((r) => setImmediate(r));
      // The filter notes a point before the point is stored, so the one being written may be missing.
      const missing = upTo(22).filter((p) => !recorded().includes(p));
      const isRight = ends()[0] === pressedAt && missing.length <= 1 && Math.max(...recorded()) <= 22 && !incomplete();
      if (!isRight) wrong.push(`${at}: end ${ends()[0]! - pressedAt}, missing ${missing.join()}, ${JSON.stringify(gap())}`);
    }
    expect(wrong).toEqual([]);
    expect(kills).toBeGreaterThan(10);
  });

  test('the end is recorded, then the store refuses: one from after the press is not missing, and Android may forget it', async () => {
    const pressedAt = now;
    let late!: ReturnType<typeof goLate>;
    let seen!: ReturnType<typeof refusesAfterEnd>;
    inFirstBreak(async () => {
      late = goLate(22);
      await late.tell();
      late.write();
      expect(incomplete()).toBe(true);
      seen = refusesAfterEnd();
    });
    // STOP says that something failed; the end from the crash screen only tidies up later.
    await stop().catch(() => undefined);
    world().onWrite = null;
    expect(seen).toEqual({ ended: true, refused: true });
    expect(ends()).toEqual([pressedAt]);
    expect(recorded()).toEqual(upTo(21));
    expect(incomplete()).toBe(false);
    expect(queue.saved).toContain(late.number);
    expect(world().taskRegistered).toBe(false);
  });

  test('the end is recorded, then the store refuses: one from before the press that was not counted is noted', async () => {
    const late = goLate(22);
    const seen = refusesAfterEnd(() => late.write());
    await stop().catch(() => undefined);
    world().onWrite = null;
    expect(seen).toEqual({ ended: true, refused: true });
    expect(recorded()).toEqual(upTo(21));
    expect(incomplete()).toBe(true);
    // It stays with Android, encrypted.
    expect(queue.saved).not.toContain(late.number);
  });

  test('that STOP fails: the ride goes on, and the delivery is in it', async () => {
    let late!: ReturnType<typeof goLate>;
    inFirstBreak(async () => {
      late = goLate(22);
      await late.tell();
      world().onWrite = (key) => {
        if (key === 'pending_finalizations') throw new Error('full');
      };
    });
    await expect(stop()).rejects.toThrow('full');
    world().onWrite = null;
    m.stopGpsBackgroundSync();
    expect(stored('gps_pressed_stop')).toBeNull();
    expect(ends()).toEqual([]);
    expect(incomplete()).toBe(true);
    late.write();
    await go(23);
    expect(recorded()).toEqual(upTo(23));
    expect(incomplete()).toBe(false);
  });
});

test.each([
  ['queue read', false],
  ['tracking read', true],
] as const)('a failed %s after the end preserves STOP for recovery', async (fault, restart) => {
  const pressedAt = now;
  const note = 'gps_pressed_stop';
  const pending = 'pending_finalizations';
  const otherRide = RIDE + 1;
  let after!: ReturnType<typeof goLate>;
  let otherGap: unknown;
  let faults = 0;
  inFirstBreak(async () => {
    // One delivery from before the press was queued in Android by goDead.
    // A later one remains doubtful until Android writes it.
    after = goLate(22);
    await after.tell();
    after.write();
    const [entry] = stored('ride_gaps');
    otherGap = { ...entry, activityId: otherRide, owner: 2 };
    world().mem.set('ride_gaps', JSON.stringify([entry, otherGap]));
    world().onWrite = (key) => {
      if (key !== 'tracking_state' || !world().mem.has(pending)) return;
      const refuse = () => {
        faults += 1;
        throw new Error(fault);
      };
      world().onRead = (readKey) => {
        if ((fault === 'queue read' && readKey === pending) ||
            (fault === 'tracking read' && readKey === 'tracking_state')) refuse();
      };
      world().onWrite = null;
      throw new Error('tracking flag write failed');
    };
  });
  await expect(ride.stopTracking()).rejects.toThrow('tracking flag write failed');
  expect(faults).toBeGreaterThan(0);
  expect(stored(note)).toMatchObject({ activityId: RIDE, press: { wallMs: pressedAt } });
  expect(stored(pending).find((entry: { activity_id: number }) => entry.activity_id === RIDE).end_time)
    .toBe(new Date(pressedAt).toISOString());
  expect(recorded()).toEqual(upTo(21));
  expect(incomplete()).toBe(true);

  Object.assign(world(), { onRead: null, onWrite: null });
  if (restart) startJs(2);
  await go(23);
  expect(stored(note)).toBeNull();
  expect(recorded()).toEqual(upTo(21));
  expect(incomplete()).toBe(false);
  expect(stored('ride_gaps')).toContainEqual(otherGap);
  expect(queue.saved).toContain(after.number);
  expect(world().taskRegistered).toBe(false);
  expect(stored(pending)).toContainEqual(expect.objectContaining({
    activity_id: RIDE, owner_user_id: 1, end_time: new Date(pressedAt).toISOString(),
  }));
});

test('STOP-1 keeps the closed ride note until ride_gaps is durably settled, also across restart', async () => {
  const pressedAt = now;
  inFirstBreak(async () => {
    const late = goLate(22);
    await late.tell();
    late.write();
    world().onWrite = (key) => {
      if (key === 'ride_gaps' && world().mem.has('pending_finalizations')) throw new Error('gap write refused');
    };
  });
  await expect(ride.stopTracking()).rejects.toThrow('STOP cleanup could not be verified');
  expect(stored('tracking_state')).toMatchObject({ isTracking: false });
  const note = world().mem.get('gps_pressed_stop');
  const gaps = world().mem.get('ride_gaps');
  expect(note).toBeDefined();
  expect(incomplete()).toBe(true);

  startJs();
  await expect(m.restoreRideTrackingAfterRelaunch(1)).rejects.toThrow('STOP cleanup could not be verified');
  expect(world().mem.get('gps_pressed_stop')).toBe(note);
  expect(world().mem.get('ride_gaps')).toBe(gaps);
  world().onWrite = null;
  await expect(m.restoreRideTrackingAfterRelaunch(1)).resolves.toBeNull();
  expect(world().mem.has('gps_pressed_stop')).toBe(false);
  expect(ends()).toEqual([pressedAt]);
  expect(incomplete()).toBe(false);
  expect(recorded()).toEqual(upTo(21));
});

test.each(['corrupt A', 'corrupt B', 'corrupt legacy', 'conflicting legacy'] as const)(
  'STOP-2 preserves the exact finalization bytes with %s',
  async (damage) => {
    const pending = 'pending_finalizations';
    const legacy = 'pending_finalization';
    const note = 'gps_pressed_stop';
    let intact = '';
    world().onWrite = (key) => {
      if (key !== 'tracking_state' || !world().mem.has(pending)) return;
      world().onWrite = null;
      intact = world().mem.get(pending)!;
      const [end] = stored(pending);
      world().mem.set(legacy, JSON.stringify({ activity_id: RIDE + 2, owner_user_id: 2, distance_m: 0, attempts: 0 }));
      if (damage === 'corrupt A') world().mem.set(pending, JSON.stringify([{ ...end, attempts: 'broken' }]));
      if (damage === 'corrupt B') world().mem.set(pending, JSON.stringify([end, { activity_id: RIDE + 1, distance_m: 0 }]));
      if (damage === 'corrupt legacy') world().mem.set(legacy, '{"activity_id":');
      if (damage === 'conflicting legacy') world().mem.set(legacy, JSON.stringify({ ...end, owner_user_id: 2 }));
      throw new Error('tracking flag write failed');
    };
    await expect(ride.stopTracking()).rejects.toThrow('tracking flag write failed');
    const before = [pending, legacy, note].map((key) => world().mem.get(key));
    expect(before[2]).toBeDefined();
    startJs(2);
    // Account switching may suspend A, but recovery and START may neither end nor replace A.
    const tracking = world().mem.get('tracking_state');
    expect(m.getOpenRideState()).toBe('unknown');
    await expect(m.recoverGpsDataOnLaunch()).rejects.toThrow('STOP finalization could not be verified');
    await expect(ride.startTracking(RIDE + 3)).rejects.toThrow('STOP finalization could not be verified');
    expect([pending, legacy, note].map((key) => world().mem.get(key))).toEqual(before);
    expect(world().mem.get('tracking_state')).toBe(tracking);
    world().mem.set(pending, intact);
    world().mem.delete(legacy);
    await expect(m.restoreRideTrackingAfterRelaunch(2)).resolves.toBeNull();
    expect(world().mem.has(note)).toBe(false);
  },
);

test.each(['open', 'closed', 'other leg', 'other ride key'] as const)(
  'STOP-3 blocks recovery and START for an unrelated end on the same activity (%s slot)',
  async (slot) => {
    const pending = 'pending_finalizations';
    const note = 'gps_pressed_stop';
    let intact = '';
    world().onWrite = (key) => {
      if (key !== 'tracking_state' || !world().mem.has(pending)) return;
      world().onWrite = null;
      intact = world().mem.get(pending)!;
      const [end] = stored(pending);
      const conflicting = { ...end };
      if (slot === 'other leg') conflicting.stop_scope = { ...end.stop_scope, leg: end.stop_scope.leg + 1 };
      else if (slot === 'other ride key') conflicting.stop_scope = { ...end.stop_scope, ride: '1.5' };
      else conflicting.owner_user_id = 2;
      world().mem.set(pending, JSON.stringify([conflicting]));
      if (slot === 'closed') {
        world().mem.set('tracking_state', JSON.stringify({ ...stored('tracking_state'), isTracking: false }));
      }
      throw new Error('tracking flag write failed');
    };
    await expect(ride.stopTracking()).rejects.toThrow('tracking flag write failed');
    const savedNote = world().mem.get(note);
    expect(savedNote).toBeDefined();
    startJs(2);
    expect(world().mem.get(note)).toBe(savedNote);
    const keys = [pending, note, 'tracking_state', 'ride_wall_start_ms'];
    const before = keys.map((key) => world().mem.get(key));
    expect(m.getOpenRideState()).toBe('unknown');
    await expect(m.restoreRideTrackingAfterRelaunch(2)).rejects.toThrow('STOP finalization could not be verified');
    await expect(ride.startTracking(RIDE + 1)).rejects.toThrow('STOP finalization could not be verified');
    expect(keys.map((key) => world().mem.get(key))).toEqual(before);
    world().mem.set(pending, intact);
    await expect(m.restoreRideTrackingAfterRelaunch(2)).resolves.toBeNull();
    expect(world().mem.has(note)).toBe(false);
  },
);

test('STOP-3 normalizer cannot close an open ride using another owner’s end without a STOP note', async () => {
  const pending = 'pending_finalizations';
  const end = { activity_id: RIDE, owner_user_id: 2, distance_m: 0, attempts: 0 };
  world().mem.set(pending, JSON.stringify([end]));
  startJs();
  const tracking = world().mem.get('tracking_state');
  expect(world().mem.has('gps_pressed_stop')).toBe(false);
  expect(m.getOpenRideState()).toBe('unknown');
  await expect(m.restoreRideTrackingAfterRelaunch(1)).rejects.toThrow('STOP finalization could not be verified');
  expect(world().mem.get('tracking_state')).toBe(tracking);
  expect(stored('tracking_state')).toMatchObject({ activityId: RIDE, userId: 1, isTracking: true });
  expect(stored(pending)).toEqual([end]);
});

test('account switch while waiting deliveries yield, with failed pause: no further append until original owner resumes', async () => {
  let prefix: number[] = [];
  inFirstBreak(() => {
    prefix = recorded();
    world().onWrite = (key) => {
      if (key === 'tracking_state') {
        world().onWrite = null;
        throw new Error('injected suspension write failure');
      }
    };
    m.setActiveGpsOwner(2);
  });
  await go(22);
  expect(prefix.length).toBeGreaterThan(2);
  expect(prefix.length).toBeLessThan(22);
  expect(recorded()).toEqual(prefix);
  await go(23); // came after the account boundary, even though its durable pause had failed
  expect(recorded()).toEqual(prefix);
  m.setActiveGpsOwner(1);
  expect(await m.restoreRideTrackingAfterRelaunch(1)).toBe('paused');
  expect(recorded()).toEqual(prefix);
  await ride.resumeTracking();
  expect(recorded()).toEqual(upTo(22)); // all old points, none from after the account switch
});

test('a pause in the middle of it: complete once the resume has taken it', async () => {
  let paused: Promise<unknown> | undefined;
  const late = goLate(22);
  inFirstBreak(() => {
    paused = ride.pauseTracking();
  });
  await late.tell();
  await paused;
  expect(incomplete()).toBe(true);
  late.write();
  await ride.resumeTracking();
  m.stopGpsBackgroundSync();
  expect(recorded()).toEqual(upTo(22));
  expect(incomplete()).toBe(false);
});

test('a ride known to be incomplete stays so, whatever is proven about a late delivery', async () => {
  world().mem.set('ride_gaps', JSON.stringify([{ activityId: RIDE, owner: 1, metres: 0, seconds: 0, incomplete: true }]));
  inFirstBreak(async () => {
    const late = goLate(22);
    await late.tell();
    late.write();
  });
  await ride.stopTracking();
  expect(incomplete()).toBe(true);
});

test('late, but no STOP: it is recorded at once, once, also when JS dies right after it', async () => {
  const late = goLate(22);
  late.write();
  await late.tell();
  startJs();
  await go(23);
  expect(recorded()).toEqual(upTo(23));
  expect(incomplete()).toBe(false);
});
