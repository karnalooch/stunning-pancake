/* eslint-env jest */
/**
 * The phone loses power during a ride and comes back with an OLDER state of its
 * store: writes survive a killed app, but nothing forces them to the disk (#542).
 * The server may hold points the phone no longer remembers. The GPS code is real;
 * the server follows telemetry/durable_routes.py and route_reconciliation.py.
 */
import { resetWorld, SEQ_BLOCK as mockBlock, world } from './support/gpsWorld';
import { come, resetQueue } from './support/waitingQueue';

type Packet = { seq: number; timestamp: number; lat: number; lon: number };
type Server = {
  /** time + number -> place, like the unique index of gps_points. */
  rows: Map<string, Packet>;
  receipts: Map<string, { first: number; last: number; content: string }>;
  refusals: string[];
  answerLost: boolean;
};
const mockServer = (): Server => (globalThis as unknown as { __server: Server }).__server;

const mockHttpError = (status: number, code: string) => {
  mockServer().refusals.push(code);
  return Object.assign(new Error(code), { response: { status, data: { code } } });
};

function mockIngest(body: { packets: Packet[]; client_batch_id: string }) {
  if (!world().online) throw new Error('offline');
  const { rows, receipts } = mockServer();
  const seqs = body.packets.map((p) => p.seq);
  const first = Math.min(...seqs);
  const last = Math.max(...seqs);
  if (last - first + 1 !== seqs.length) throw mockHttpError(422, 'not_contiguous');
  for (const p of body.packets) {
    const known = rows.get(`${p.timestamp}:${p.seq}`);
    if (known && (known.lat !== p.lat || known.lon !== p.lon)) throw mockHttpError(409, 'other_content');
  }
  for (const p of body.packets) if (!rows.has(`${p.timestamp}:${p.seq}`)) rows.set(`${p.timestamp}:${p.seq}`, p);
  receipts.set(body.client_batch_id, { first, last, content: JSON.stringify(body.packets) });
  if (mockServer().answerLost) throw new Error('timeout');
  return { data: { client_batch_id: body.client_batch_id, acked: true, inserted: seqs.length } };
}

function mockFinalize(id: number) {
  if (!world().online) throw new Error('offline');
  // Every block of numbers is covered from its first one, like in route_reconciliation.py.
  let covered = 0;
  const contents = new Map<string, string>();
  for (const r of [...mockServer().receipts.values()].sort((a, b) => a.first - b.first || a.last - b.last)) {
    covered = Math.max(covered, Math.floor(r.first / mockBlock) * mockBlock);
    if (r.first > covered + 1) throw mockHttpError(409, 'sequence_range_incomplete');
    const range = `${r.first}-${r.last}`;
    if ((contents.get(range) ?? r.content) !== r.content) throw mockHttpError(409, 'receipt_content_conflict');
    contents.set(range, r.content);
    covered = Math.max(covered, r.last);
  }
  const seqs = [...mockServer().rows.values()].map((p) => p.seq);
  if (new Set(seqs).size !== seqs.length) throw mockHttpError(409, 'sequence_duplicate');
  const receipts = [...mockServer().receipts.values()];
  const proven = (seq: number) => receipts.some((r) => r.first <= seq && seq <= r.last);
  const stored = (r: { first: number; last: number }) => seqs.filter((s) => r.first <= s && s <= r.last).length;
  if (!seqs.every(proven) || receipts.some((r) => stored(r) !== r.last - r.first + 1)) {
    throw mockHttpError(409, 'persisted_point_count_mismatch');
  }
  world().finalized.set(id, { distance: 0 });
  return { data: { id } };
}

jest.mock('../../src/services/gpsBackgroundProofLogging', () => ({
  isGpsBackgroundProofEnabled: () => false,
  logGpsBackgroundProof: () => undefined,
}));
jest.mock('expo', () => require('./support/waitingQueue').expoWithQueue());
// One queue for this file and for every new process.
jest.mock('./support/waitingQueue', () => {
  const g = globalThis as unknown as { __waitingQueue?: unknown };
  g.__waitingQueue ??= jest.requireActual('./support/waitingQueue');
  return g.__waitingQueue;
});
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
jest.mock('../../src/services/apiClient', () => {
  const real = require('./support/gpsWorld').factories.apiClient();
  return {
    ...real,
    api: {
      ...real.api,
      post: async (path: string, body: unknown) => {
        const ride = /sessions\/(\d+)\/finalize-durable/.exec(path);
        return ride ? mockFinalize(Number(ride[1])) : real.api.post(path, body);
      },
    },
  };
});
jest.mock('axios', () => ({
  __esModule: true,
  default: {
    isAxiosError: (e: { response?: unknown }) => e.response != null,
    post: async (_url: string, body: { packets: Packet[]; client_batch_id: string }) => mockIngest(body),
  },
}));

jest.setTimeout(30_000);

let m: typeof import('../../src/services/GpsSyncManager');
let taken: number[] = [];

/** The process starts with whatever is in the store. */
function start(): void {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  m = require('../../src/services/GpsSyncManager');
  m.setActiveGpsOwner(1);
}

/** `kept`: by a build whose Android keeps the deliveries (#973). */
async function ride(points: number, kept = false): Promise<void> {
  for (let i = 0; i < points; i += 1) {
    const n = taken.length + 1;
    const timestamp = START + n * 10_000;
    taken.push(timestamp / 1000);
    const locations = [
      { coords: { latitude: 52 + n * 0.0003, longitude: 21, altitude: 100, speed: 3, accuracy: 5 }, timestamp },
    ];
    if (kept) await come(locations);
    else await world().taskHandler!({ data: { locations } });
  }
}

/** One pass of the background sending; `true`: the server's answer does not arrive. */
async function send(answerLost = false): Promise<void> {
  mockServer().answerLost = answerLost;
  // Attempt 5 of 5: no waiting between attempts.
  await m.processGpsOutbox(5);
  await m.uploadBufferSnapshot(5);
  mockServer().answerLost = false;
}

const diskNow = () => new Map(world().mem);

async function losePower(disk: Map<string, string>): Promise<void> {
  m.stopGpsBackgroundSync();
  world().mem = new Map(disk);
  world().taskRegistered = false;
  start();
}

async function openApp(): Promise<void> {
  await m.recoverGpsDataOnLaunch();
  expect(await m.restoreRideTrackingAfterRelaunch()).toBe('active');
}

/**
 * What must be true at the end: the ride is finished and has every point once. `copies`: a point the
 * server had already may be there under two numbers, and counts once (`_without_copies` there).
 */
async function endRide(copies = false): Promise<void> {
  await new m.GpsSyncManager('dev', 1).stopTracking();
  let rows = [...mockServer().rows.values()];
  if (copies) {
    rows.sort((a, b) => a.seq - b.seq);
    rows = rows.filter((p, i) => rows.findIndex((q) => q.timestamp === p.timestamp && q.lat === p.lat) === i);
  }
  expect({
    refusals: [...new Set(mockServer().refusals)],
    finished: world().finalized.has(901),
    times: rows.map((p) => p.timestamp).sort(),
  }).toEqual({ refusals: [], finished: true, times: taken });
  // The order of the numbers is the order of the ride.
  const byNumber = [...rows].sort((a, b) => a.seq - b.seq);
  expect(byNumber.map((p) => p.timestamp)).toEqual(taken);
}

const START = Date.UTC(2026, 5, 1, 12);

beforeEach(async () => {
  resetWorld();
  resetQueue();
  (globalThis as unknown as { __server: Server }).__server = {
    rows: new Map(),
    receipts: new Map(),
    refusals: [],
    answerLost: false,
  };
  world().serverOwners.set(901, 1);
  taken = [];
  jest.spyOn(Date, 'now').mockImplementation(() => START + (taken.length + 1) * 10_000);
  start();
  await new m.GpsSyncManager('dev', 1).startTracking(901);
  m.stopGpsBackgroundSync();
});
afterEach(() => {
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
});

test('the same points are sent again in another batch (#538)', async () => {
  await ride(5);
  const disk = diskNow();
  await send();
  await losePower(disk);
  await openApp();
  await ride(3);
  await endRide();
});

test('the server did not get anything the phone forgot: no number is skipped', async () => {
  await ride(3);
  await send();
  await losePower(diskNow());
  await openApp();
  await ride(3);
  await endRide();
});

describe('the server has points the phone has forgotten', () => {
  let disk: Map<string, string>;
  beforeEach(async () => {
    await ride(3);
    await send();
    disk = diskNow();
    await ride(4);
    await send();
    await losePower(disk);
  });

  test('online after the restart', async () => {
    await openApp();
    await ride(3);
    await send();
    await endRide();
  });

  test('offline after the restart, online before the end', async () => {
    world().online = false;
    await openApp();
    await ride(3);
    await send();
    world().online = true;
    await ride(2);
    await endRide();
  });

  test('positions arrive before the app is opened', async () => {
    await ride(2);
    await openApp();
    await ride(2);
    await endRide();
  });

  test('the power is lost twice', async () => {
    await openApp();
    await ride(2);
    const second = diskNow();
    await ride(2);
    await send();
    await losePower(second);
    await openApp();
    await ride(2);
    await endRide();
  });

  test('the power is lost twice and the phone forgets the first time', async () => {
    await openApp();
    await ride(2);
    await send();
    await losePower(disk);
    await openApp();
    await ride(2);
    await endRide();
  });

  test('offline through both losses', async () => {
    world().online = false;
    await openApp();
    await ride(3);
    await losePower(diskNow());
    await openApp();
    await ride(2);
    world().online = true;
    await endRide();
  });

  test('the ride is ended without another point', async () => {
    await openApp();
    await endRide();
  });
});

test('part of what the server has is still in the phone', async () => {
  await ride(3);
  const disk = diskNow();
  await ride(4);
  await send();
  await losePower(disk);
  await openApp();
  await ride(3);
  await endRide();
});

test('the last batch arrived, but its answer did not', async () => {
  await ride(3);
  await send();
  const disk = diskNow();
  await ride(4);
  await send(true);
  await losePower(disk);
  await openApp();
  await ride(3);
  await endRide();
});

test('ended from the crash screen and sent, then the phone forgets the end: ended and sent again', async () => {
  await ride(5);
  const disk = diskNow();
  await m.endOpenRideOnPhone();
  await m.recoverGpsDataOnLaunch();
  expect(world().finalized.has(901)).toBe(true);
  await losePower(disk);
  expect(m.getOpenRideState()).toBe('active');
  await m.endOpenRideOnPhone();
  await m.recoverGpsDataOnLaunch();
  expect(m.getOpenRideState()).toBeNull();
  expect(m.hasRideWaitingToBeSent(1)).toBe(false);
  await endRide();
});

test('points from before and after the loss never share a batch', async () => {
  world().online = false;
  await ride(3);
  await losePower(diskNow());
  await openApp();
  await ride(3);
  world().online = true;
  await send();
  const blocks = [...mockServer().receipts.values()].map((r) => [r.first % mockBlock, r.last % mockBlock]);
  expect(blocks).toEqual([
    [1, 3],
    [1, 3],
  ]);
  await endRide();
});

describe('a position from before the start is held (#561) and the power is lost at any write', () => {
  const give = (location: unknown) => world().taskHandler!({ data: { locations: [location] } });

  // The phone clock is right (the old position is left out) or fast (both are recorded).
  test.each([
    [0, 102, 'ride on'],
    [3600, 0, 'ride on'],
    [0, 102, 'STOP'],
    [3600, 0, 'STOP'],
    [0, 102, 'pause and resume'],
    [3600, 0, 'pause and resume'],
    [0, 102, 'a ride of another account'],
    [3600, 0, 'a ride of another account'],
  ])('clock ahead by %i s, the position is %i s old, then %s', async (ahead, age, then) => {
    const ends = then === 'STOP' || then === 'a ride of another account';
    let now = START;
    let born = START; // the clock nobody can set begins anew with the process
    jest.spyOn(Date, 'now').mockImplementation(() => now + ahead * 1000);
    jest.spyOn(performance, 'now').mockImplementation(() => now - born);
    const tick = (n: number, old = 0) => ({
      coords: { latitude: 52 + n * 0.0003, longitude: 21, altitude: 100, speed: 3, accuracy: 5 },
      timestamp: now - old * 1000,
    });
    const disks: Map<string, string>[] = [];

    const play = async (disk: Map<string, string> | null) => {
      const server = mockServer();
      server.rows.clear();
      server.receipts.clear();
      server.refusals = [];
      resetWorld();
      world().serverOwners.set(901, 1);
      now = START;
      born = now;
      start();
      await new m.GpsSyncManager('dev', 1).startTracking(901);
      m.stopGpsBackgroundSync();
      if (!disk) {
        const { mem } = world();
        const set = mem.set.bind(mem);
        mem.set = (key, value) => {
          set(key, value);
          disks.push(new Map(mem));
          return mem;
        };
      }
      now += 1000;
      await give(tick(age ? -40 : 0, age));
      // Past the first 5 s, in which a phone with a fast clock waits (#701).
      now += 5000;
      if (then === 'STOP') {
        await new m.GpsSyncManager('dev', 1).stopTracking();
      } else if (then === 'a ride of another account') {
        world().serverOwners.set(902, 2);
        await new m.GpsSyncManager('dev', 1).pauseTracking();
        m.setActiveGpsOwner(2);
        await new m.GpsSyncManager('dev', 2).startTracking(902);
        m.stopGpsBackgroundSync();
        m.setActiveGpsOwner(1);
        await m.recoverGpsDataOnLaunch();
        expect(server.rows.size).toBe(1);
      } else {
        if (then === 'pause and resume') {
          const mgr = new m.GpsSyncManager('dev', 1);
          await mgr.pauseTracking();
          now += 30_000;
          await mgr.resumeTracking();
          m.stopGpsBackgroundSync();
          now += 1000;
        }
        await give(tick(0.3));
        now += 10_000;
        await give(tick(1));
        await send();
        expect(server.rows.size).toBe(age && then === 'ride on' ? 2 : 3);
      }
      if (!disk) return;

      now += 60_000;
      born = now;
      await losePower(disk);
      await m.recoverGpsDataOnLaunch();
      const restored = await m.restoreRideTrackingAfterRelaunch();
      expect(restored !== null || ends).toBe(true);
      if (restored === 'paused') await new m.GpsSyncManager('dev', 1).resumeTracking();
      now += 5000;
      const last = now / 1000;
      if (!ends) await give(tick(6));
      await new m.GpsSyncManager('dev', 1).stopTracking();
      const rows = [...server.rows.values()].sort((a, b) => a.seq - b.seq);
      const times = rows.map((p) => p.timestamp);
      expect({ refusals: server.refusals, finished: world().finalized.has(901) }).toEqual({
        refusals: [], finished: true,
      });
      // Each point once, in the order of the ride, and the last one is there.
      expect(times).toEqual([...new Set(times)].sort((a, b) => a - b));
      if (ends) expect(times).toEqual([START / 1000 + 1 - age]);
      else expect(times.at(-1)).toBe(last);
    };

    await play(null);
    expect(disks.length).toBeGreaterThan(5);
    for (const disk of disks) await play(disk);
  });
});

describe('the first position after a gap is held (#876) and the power is lost at any write', () => {
  const give = (location: unknown) => world().taskHandler!({ data: { locations: [location] } });
  const TRUE_PLACE = 12;
  // Far enough to be impossible also after the phone was off for a minute.
  const WRONG_PLACE = -120;

  test.each([
    ['a true one', TRUE_PLACE, 'ride on', false],
    ['a true one', TRUE_PLACE, 'ride on', true],
    ['a wrong one', WRONG_PLACE, 'ride on', false],
    ['a wrong one', WRONG_PLACE, 'ride on', true],
    ['a true one', TRUE_PLACE, 'STOP', true],
    ['a true one', TRUE_PLACE, 'pause and resume', false],
  ])('%s (%i), then %s, restarted in the gap: %s', async (_what, first, then, restarted) => {
    let now = START;
    let born = START;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    jest.spyOn(performance, 'now').mockImplementation(() => now - born);
    const go = async (n: number, seconds: number) => {
      now += seconds * 1000;
      const coords = { latitude: 52 + n * 0.0003, longitude: 21, altitude: 100, speed: 3, accuracy: 5 };
      await give({ coords, timestamp: now });
    };
    const disks: Map<string, string>[] = [];

    const play = async (disk: Map<string, string> | null) => {
      const server = mockServer();
      server.rows.clear();
      server.receipts.clear();
      server.refusals = [];
      resetWorld();
      world().serverOwners.set(901, 1);
      now = START;
      born = now;
      start();
      await new m.GpsSyncManager('dev', 1).startTracking(901);
      m.stopGpsBackgroundSync();
      await go(0, 2);
      await go(1, 10);
      await send();
      if (restarted) await losePower(diskNow());
      if (!disk) {
        const { mem } = world();
        const set = mem.set.bind(mem);
        mem.set = (key, value) => {
          set(key, value);
          disks.push(new Map(mem));
          return mem;
        };
      }
      await go(first, 321);
      if (then === 'STOP') {
        await new m.GpsSyncManager('dev', 1).stopTracking();
      } else {
        if (then === 'pause and resume') {
          const mgr = new m.GpsSyncManager('dev', 1);
          await mgr.pauseTracking();
          now += 30_000;
          await mgr.resumeTracking();
          m.stopGpsBackgroundSync();
        }
        await go(TRUE_PLACE + 1, 10);
        await go(TRUE_PLACE + 2, 10);
        await send();
        expect(server.rows.size).toBe(first === WRONG_PLACE ? 4 : 5);
      }
      if (!disk) return;

      now += 60_000;
      born = now;
      await losePower(disk);
      await m.recoverGpsDataOnLaunch();
      const restored = await m.restoreRideTrackingAfterRelaunch();
      expect(restored !== null || then === 'STOP').toBe(true);
      if (restored === 'paused') await new m.GpsSyncManager('dev', 1).resumeTracking();
      if (then !== 'STOP') {
        await go(TRUE_PLACE + 8, 5);
        await go(TRUE_PLACE + 9, 10);
      }
      const last = now / 1000;
      await new m.GpsSyncManager('dev', 1).stopTracking();
      expect({ refusals: server.refusals, finished: world().finalized.has(901) }).toEqual({ refusals: [], finished: true });
      // The server counts a point stored under two numbers once, the first time it comes (_without_copies).
      const rows = [...server.rows.values()].sort((a, b) => a.seq - b.seq);
      const times = [...new Set(rows.map((p) => p.timestamp))];
      expect(times).toEqual([...times].sort((a, b) => a - b));
      expect(new Set(rows.map((p) => `${p.timestamp}:${p.lat}`)).size).toBe(times.length);
      expect(rows.some((p) => p.lat < 52)).toBe(false);
      if (then !== 'STOP') expect(times.at(-1)).toBe(last);
      else expect(times).toHaveLength(3);
    };

    await play(null);
    expect(disks.length).toBeGreaterThan(5);
    for (const disk of disks) await play(disk);
  });
});

test.each([['nothing of it was sent', false], ['the server has a part of it', true]])(
  'Android still keeps what the store forgot: the ride is whole, %s (#973)',
  async (_name, sent) => {
    await ride(2, true);
    const disk = diskNow();
    await ride(3, true);
    if (sent) await send();
    await losePower(disk);
    await ride(2, true);
    await endRide(sent);
  },
);
