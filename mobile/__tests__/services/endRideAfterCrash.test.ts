/* eslint-env jest */
/**
 * "End and save the ride" after a crash (#560): the main screens are gone, possibly nobody
 * is signed in. The end must be on the phone before anything else happens, for the account
 * that started the ride, whatever stops the app meanwhile. The GPS code is real.
 */
import { KILLED, resetWorld, withoutGaps, world } from './support/gpsWorld';

jest.mock('../../src/services/gpsBackgroundProofLogging', () => ({
  isGpsBackgroundProofEnabled: () => false,
  logGpsBackgroundProof: () => undefined,
}));
jest.mock('@react-native-community/netinfo', () => require('./support/gpsWorld').factories.netInfo());
jest.mock('expo-location', () => require('./support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('./support/gpsWorld').factories.taskManager());
jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn(), setAnalyticsEvent: jest.fn() }));
jest.mock('../../src/services/gpsLocalExport', () => ({ saveLocalRideSnapshot: async () => null }));
jest.mock('../../src/services/gpsWsIngest', () => ({
  WS_INGEST_ENABLED: false,
  postTelemetryBatchViaWs: async () => null,
}));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'http://telemetry.test' }));
jest.mock('../../src/services/gpsEncryptedStorage', () => require('./support/gpsWorld').factories.encryptedStorage());
jest.mock('../../src/services/gpsFinalization', () => require('./support/gpsWorld').factories.finalization());
jest.mock('../../src/services/apiClient', () => require('./support/gpsWorld').factories.apiClient());
jest.mock('axios', () => require('./support/gpsWorld').factories.axios());

jest.setTimeout(120_000);

const RIDE = 901;
const OWNER = 1;
const OTHER = 2;
const START = Date.UTC(2026, 5, 1, 12);
const MINUTE = 60_000;

let m: typeof import('../../src/services/GpsSyncManager');
let now = START;

/** The process starts; after a crash at the start nobody is signed in yet. */
function launch(owner: number | null = null): void {
  m?.stopGpsBackgroundSync();
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  m = require('../../src/services/GpsSyncManager');
  if (owner !== null) m.setActiveGpsOwner(owner);
}
const settle = async () => {
  for (let i = 0; i < 10; i += 1) await new Promise((resolve) => setImmediate(resolve));
};
async function position(metres: number, timestamp = now): Promise<void> {
  const coords = { latitude: 52 + metres / 111_195, longitude: 21, altitude: 100, speed: 5, accuracy: 5 };
  await world().taskHandler!({ data: { locations: [{ coords, timestamp }] } });
}
async function ride(points: number): Promise<void> {
  for (let i = 0; i < points; i += 1) {
    now += 5000;
    await position(i * 25);
  }
}

type Disk = Map<string, string>;
const stored = <T>(key: string, disk: Disk = world().mem): T | null => JSON.parse(disk.get(key) ?? 'null') as T | null;
const recordedEnd = (disk: Disk = world().mem) =>
  stored<{ activity_id: number; end_time: string; owner_user_id: number }[]>('pending_finalizations', disk)?.find(
    (e) => e.activity_id === RIDE,
  );
const waitingPoints = () => stored<{ seq: number; user_id: number }[]>('gps_buffer') ?? [];

/** What lies on the phone before the first write and after every one of them. */
function keepEveryWrite(): Disk[] {
  const mem = world().mem;
  const disks = [new Map(mem)];
  const set = mem.set.bind(mem);
  const remove = mem.delete.bind(mem);
  mem.set = (key, value) => {
    set(key, value);
    disks.push(new Map(mem));
    return mem;
  };
  mem.delete = (key) => {
    const was = remove(key);
    disks.push(new Map(mem));
    return was;
  };
  return disks;
}

/** Another account sees and sends nothing; then the owner signs in and the whole ride goes out. */
async function othersThenOwner(points: number, endTime: string): Promise<void> {
  const w = world();
  w.online = true;
  launch(OTHER);
  expect(await m.restoreRideTrackingAfterRelaunch()).toBeNull();
  const seen = await m.recoverGpsDataOnLaunch();
  await settle();
  expect([seen.pendingBuffer, seen.outboxCount, seen.pendingFinalization]).toEqual([0, 0, false]);
  expect(m.hasRideWaitingToBeSent(OTHER)).toBe(false);
  expect(w.events.filter((e) => !e.startsWith('gps:'))).toEqual([]);

  launch(OWNER);
  expect(await m.restoreRideTrackingAfterRelaunch()).toBeNull();
  await m.recoverGpsDataOnLaunch();
  expect(w.finalized.get(RIDE)?.endTime).toBe(endTime);
  const seqs = w.batches.flatMap((b) => b.seqs).sort((a, b) => a - b);
  expect(seqs).toHaveLength(points);
  expect(withoutGaps(seqs)).toBe(true);
  expect(recordedEnd()).toBeUndefined();
  expect(waitingPoints()).toEqual([]);
}

beforeEach(() => {
  resetWorld();
  world().online = false;
  world().serverOwners.set(RIDE, OWNER);
  now = START;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.spyOn(performance, 'now').mockImplementation(() => now - START + 5000);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
});

/** Returns when the recording ceased, or null when it goes on. */
type Prepared = { points: number; ceasedAt: number | null };
const start = async () => {
  launch(OWNER);
  await new m.GpsSyncManager('dev', OWNER).startTracking(RIDE);
};
const RIDES: [string, () => Promise<Prepared>][] = [
  ['being recorded', async () => {
    await start();
    await ride(4);
    return { points: 4, ceasedAt: null };
  }],
  ['with a first position that still waits for a decision', async () => {
    await start();
    now += 1000;
    await position(0, START - MINUTE);
    expect(stored<{ heldPosition?: object }>('tracking_state')?.heldPosition).toBeDefined();
    return { points: 1, ceasedAt: null };
  }],
  ['paused', async () => {
    await start();
    await ride(4);
    await new m.GpsSyncManager('dev', OWNER).pauseTracking();
    return { points: 4, ceasedAt: now };
  }],
  ['left open by a sign-out', async () => {
    await start();
    await ride(4);
    m.setActiveGpsOwner(null);
    await settle();
    return { points: 4, ceasedAt: now };
  }],
];

describe.each(RIDES)('a ride %s', (_name, prepare) => {
  /** The ride, then the app that crashes at its start, some minutes later. */
  async function crashed(): Promise<Prepared> {
    const prepared = await prepare();
    now += 10 * MINUTE;
    launch();
    // Android may have kept the task alive, whatever the state of the ride is.
    world().taskRegistered = true;
    return prepared;
  }
  const iso = (ms: number) => new Date(ms).toISOString();

  test('is ended on the phone, GPS goes off, its owner sends it later', async () => {
    const { points, ceasedAt } = await crashed();
    expect(m.getOpenRideState()).not.toBeNull();
    const end = iso(ceasedAt ?? now);
    const disks = keepEveryWrite();
    let savedWhenGpsWentOff = false;
    world().nativeStopGate = {
      then: (resolve: () => void) => {
        savedWhenGpsWentOff = recordedEnd() !== undefined;
        resolve();
      },
    } as unknown as Promise<void>;
    await m.endOpenRideOnPhone();
    await settle();
    expect(savedWhenGpsWentOff).toBe(true);
    expect(m.getOpenRideState()).toBeNull();
    expect(world().taskRegistered).toBe(false);
    expect(recordedEnd()).toMatchObject({ end_time: end, owner_user_id: OWNER });
    expect(waitingPoints().every((p) => p.user_id === OWNER)).toBe(true);
    // No write leaves an ended ride without its recorded end.
    const open = disks.map((d) => stored<{ isTracking: boolean; isPaused: boolean }>('tracking_state', d)!);
    disks.forEach((d, i) => expect(open[i]!.isTracking || open[i]!.isPaused || recordedEnd(d) !== undefined).toBe(true));
    world().mem = new Map(world().mem);
    await othersThenOwner(points, end);
  });

  test('the app is killed or the phone loses power after any write', async () => {
    const { points, ceasedAt } = await crashed();
    const end = iso(ceasedAt ?? now);
    const disks = keepEveryWrite();
    await m.endOpenRideOnPhone();
    await settle();
    expect(disks.length).toBeGreaterThan(2);
    const later = now + 30 * MINUTE;
    for (const disk of disks) {
      now = later;
      const w = world();
      w.mem = new Map(disk);
      w.online = false;
      w.taskRegistered = true;
      w.batches = [];
      w.finalized = new Map();
      w.events = [];
      launch();
      const wasEnded = recordedEnd() !== undefined;
      expect(m.getOpenRideState() === null).toBe(wasEnded);
      // The button is there only for an open ride. Otherwise the next position puts GPS off.
      if (wasEnded) await position(500);
      else await m.endOpenRideOnPhone();
      expect(m.getOpenRideState()).toBeNull();
      expect(w.taskRegistered).toBe(false);
      await othersThenOwner(points, wasEnded ? end : iso(ceasedAt ?? now));
    }
  });

  test('any write fails: the ride is either open as before or ended, never lost', async () => {
    const { points, ceasedAt } = await crashed();
    const before = new Map(world().mem);
    const disks = keepEveryWrite();
    await m.endOpenRideOnPhone();
    await settle();
    const end = iso(ceasedAt ?? now);
    let refused = 0;
    for (let k = 1; k < disks.length; k += 1) {
      const w = world();
      w.mem = new Map(before);
      w.online = false;
      w.taskRegistered = true;
      w.batches = [];
      w.finalized = new Map();
      w.events = [];
      launch();
      w.crashAtOp = w.ops + k;
      const error = await m.endOpenRideOnPhone().then(() => null, (e: Error) => e.message);
      if (error !== null) {
        refused += 1;
        expect(error).toBe(KILLED);
        expect(m.getOpenRideState()).not.toBeNull();
        expect(w.taskRegistered).toBe(true);
        await m.endOpenRideOnPhone();
      }
      expect(m.getOpenRideState()).toBeNull();
      expect(w.taskRegistered).toBe(false);
      await othersThenOwner(points, end);
    }
    expect(refused).toBeGreaterThan(0);
  });
});

describe('a ride being recorded', () => {
  beforeEach(async () => {
    await start();
    await ride(3);
  });

  test('held twice at once, and once more later: one end, the first time', async () => {
    launch();
    const end = new Date(now).toISOString();
    await Promise.all([m.endOpenRideOnPhone(), m.endOpenRideOnPhone()]);
    now += MINUTE;
    await m.endOpenRideOnPhone();
    expect(stored<unknown[]>('pending_finalizations')).toHaveLength(1);
    expect(recordedEnd()?.end_time).toBe(end);
    await othersThenOwner(3, end);
  });

  test('nothing is recorded into the ended ride', async () => {
    await m.endOpenRideOnPhone();
    now += 5000;
    await position(500);
    expect(waitingPoints()).toHaveLength(3);
  });

  test('another account is signed in: the end is for the owner', async () => {
    launch(OTHER);
    world().online = true;
    await m.endOpenRideOnPhone();
    await settle();
    expect(recordedEnd()).toMatchObject({ owner_user_id: OWNER });
    await othersThenOwner(3, new Date(now).toISOString());
  });

  test('the owner is signed in: sent without a restart of the app', async () => {
    world().online = true;
    await m.endOpenRideOnPhone();
    expect(m.getOpenRideState()).toBeNull();
    for (let i = 0; i < 200 && !world().finalized.has(RIDE); i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(world().finalized.get(RIDE)?.endTime).toBe(new Date(now).toISOString());
  });

  test('sent, and then the phone forgets that the ride was ended: it is ended and sent again', async () => {
    const disk = new Map(world().mem);
    const end = new Date(now).toISOString();
    launch();
    await m.endOpenRideOnPhone();
    await othersThenOwner(3, end);
    now += MINUTE;
    world().mem = disk;
    launch();
    expect(m.getOpenRideState()).toBe('active');
    await m.endOpenRideOnPhone();
    launch(OWNER);
    await m.recoverGpsDataOnLaunch();
    expect(world().finalized.get(RIDE)?.endTime).toBe(end);
    expect(recordedEnd()).toBeUndefined();
    expect(new Set(world().batches.flatMap((b) => b.seqs)).size).toBe(3);
  });
});

test('no ride: nothing is recorded', async () => {
  launch();
  await m.endOpenRideOnPhone();
  expect([...world().mem.keys()]).toEqual([]);
});
