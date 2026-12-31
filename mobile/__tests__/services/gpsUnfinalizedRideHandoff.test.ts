/* eslint-env jest */
/**
 * Unfinalized ride must survive the start of the next ride.
 *
 * Runs the REAL GpsSyncManager / gpsSyncStorage / gpsSyncUpload / gpsFinalization
 * logic against an in-memory MMKV-like store and a tiny fake server. Only the
 * native edges (Location, TaskManager, NetInfo, axios, api client) are faked.
 */

import type { GpsPoint } from '../../src/services/gpsSyncStorage';

type Batch = {
  activityId: number | null;
  pointActivityIds: (number | null)[];
  seqs: number[];
  clientBatchId: string;
};

const mockMem = new Map<string, string>();
/** Simulates the OS killing the process in the middle of an operation. */
const mockCrash = { key: null as string | null, skip: 0 };
function mockMaybeCrash(k: string): void {
  if (mockCrash.key !== k) return;
  if (mockCrash.skip > 0) {
    mockCrash.skip -= 1;
    return;
  }
  mockCrash.key = null;
  throw new Error('PROCESS_KILLED');
}
const mockStorage = {
  getString: (k: string) => mockMem.get(k) ?? undefined,
  set: (k: string, v: string) => {
    mockMaybeCrash(k);
    mockMem.set(k, v);
  },
  delete: (k: string) => {
    mockMaybeCrash(k);
    mockMem.delete(k);
  },
};

const mockNet = { online: true, sessionCreateFails: false, nextSessionId: 502, killOnPatch: false };
const mockServer = {
  batches: [] as Batch[],
  finalized: new Map<number, { distance: number; endTime?: string }>(),
  finalizeCalls: [] as number[],
  patches: [] as { activityId: number; coords: [number, number][] }[],
  /** Real order of everything that reached the server. */
  events: [] as string[],
};
let mockTaskHandler: ((arg: { data?: unknown; error?: unknown }) => Promise<void>) | null = null;

jest.mock('../../src/services/gpsBackgroundProofLogging', () => ({
  isGpsBackgroundProofEnabled: () => false,
  logGpsBackgroundProof: () => undefined,
}));
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: () => () => undefined, fetch: async () => ({ isConnected: true }) },
}));
jest.mock('expo-location', () => ({
  Accuracy: { BestForNavigation: 6, High: 4, Balanced: 3 },
  requestForegroundPermissionsAsync: async () => ({ status: 'granted' }),
  requestBackgroundPermissionsAsync: async () => ({ status: 'granted' }),
  startLocationUpdatesAsync: async () => undefined,
  stopLocationUpdatesAsync: async () => undefined,
  hasStartedLocationUpdatesAsync: async () => true,
}));
jest.mock('expo-task-manager', () => ({
  defineTask: (_name: string, fn: (arg: { data?: unknown; error?: unknown }) => Promise<void>) => {
    mockTaskHandler = fn;
  },
}));
jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn() }));
jest.mock('../../src/services/gpsLocalExport', () => ({
  saveLocalRideSnapshot: async () => null,
}));
jest.mock('../../src/services/gpsWsIngest', () => ({
  WS_INGEST_ENABLED: false,
  postTelemetryBatchViaWs: async () => null,
}));
jest.mock('../../src/services/gpsTelemetryUrl', () => ({ TELEMETRY_URL: 'http://telemetry.test' }));
jest.mock('../../src/services/gpsEncryptedStorage', () => ({
  initializeGpsStorage: async () => mockStorage,
  getGpsStorage: () => mockStorage,
  __setGpsStorageForTests: () => undefined,
}));
jest.mock('../../src/services/gpsFinalization', () => {
  const actual = jest.requireActual('../../src/services/gpsFinalization');
  return {
    finalizeActivityWithRetry: (
      id: number,
      dist: number,
      max: number,
      deps: Record<string, unknown>,
    ) => actual.finalizeActivityWithRetry(id, dist, max, { ...deps, sleep: async () => undefined }),
  };
});
jest.mock('../../src/services/apiClient', () => ({
  getTelemetryIngestToken: async (activityId: number) =>
    mockNet.online ? { token: `t${activityId}`, expires_at: '', audience: 'telemetry', activity_id: activityId } : null,
  api: {
    patch: async (path: string, body: { route_path: [number, number][] }) => {
      if (mockNet.killOnPatch) {
        mockNet.killOnPatch = false;
        throw new Error('PROCESS_KILLED');
      }
      const m = /sessions\/(\d+)\/sync_path/.exec(path) ?? /sessions\/(\d+)\//.exec(path);
      mockServer.patches.push({ activityId: Number(m?.[1]), coords: body.route_path });
      return { data: {} };
    },
    post: async (path: string, body: { distance?: number; end_time?: string }) => {
      if (/\/api\/activities\/sessions\/?$/.test(path)) {
        if (!mockNet.online || mockNet.sessionCreateFails) throw new Error('session create failed');
        return { data: { id: mockNet.nextSessionId } };
      }
      const m = /sessions\/(\d+)\/finalize-durable/.exec(path);
      if (!m) throw new Error(`unexpected post ${path}`);
      if (!mockNet.online) throw new Error('offline');
      const id = Number(m[1]);
      mockServer.finalizeCalls.push(id);
      mockServer.events.push(`finalize:${id}`);
      const seqs = mockServer.batches
        .filter((b) => b.activityId === id)
        .flatMap((b) => b.seqs)
        .sort((a, b) => a - b);
      if (seqs.length === 0 || seqs.some((s, i) => s !== i + 1)) {
        const err = new Error('409') as Error & { response?: unknown };
        err.response = { status: 409 };
        throw err;
      }
      if (!mockServer.finalized.has(id)) {
        mockServer.finalized.set(id, { distance: body.distance ?? 0, endTime: body.end_time });
      }
      return { data: { id } };
    },
  },
}));
jest.mock('axios', () => ({
  __esModule: true,
  default: {
    isAxiosError: () => false,
    post: async (
      _url: string,
      body: { packets: GpsPoint[]; client_batch_id: string; activity_id: number | null },
    ) => {
      mockServer.events.push(`ingest:${body.activity_id}`);
      mockServer.batches.push({
        activityId: body.activity_id,
        pointActivityIds: body.packets.map((p) => p.activity_id),
        seqs: body.packets.map((p) => p.seq as number),
        clientBatchId: body.client_batch_id,
      });
      return {
        status: 202,
        data: { client_batch_id: body.client_batch_id, acked: true, inserted: body.packets.length },
      };
    },
  },
}));

type Mgr = typeof import('../../src/services/GpsSyncManager');

function load(): Mgr {
  jest.resetModules();
  mockTaskHandler = null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('../../src/services/GpsSyncManager') as Mgr;
  setOwner(mod, 1); // the rider (account 1) is logged in unless a test says otherwise
  return mod;
}

/** Active signed-in account (null = nobody). No-op on code without account isolation. */
function setOwner(mod: Mgr, userId: number | null): void {
  (mod as unknown as { setActiveGpsOwner?: (id: number | null) => void }).setActiveGpsOwner?.(userId);
}

const STEP_LAT = 0.0003; // ~33 m
function locations(n: number, startTs: number, lat0: number) {
  return Array.from({ length: n }, (_, i) => ({
    coords: {
      latitude: lat0 + i * STEP_LAT,
      longitude: 21.0,
      altitude: 100,
      speed: 3,
      accuracy: 5,
    },
    timestamp: startTs + i * 10_000,
  }));
}

async function record(n: number, startTs = 1_900_000_000_000, lat0 = 52.0) {
  await mockTaskHandler!({ data: { locations: locations(n, startTs, lat0) } });
}

function batchesFor(id: number) {
  return mockServer.batches.filter((b) => b.activityId === id);
}

describe('unfinalized ride survives the start of the next ride', () => {
  let m: Mgr;

  beforeEach(() => {
    mockMem.clear();
    mockServer.batches = [];
    mockServer.finalized.clear();
    mockServer.finalizeCalls = [];
    mockServer.patches = [];
    mockServer.events = [];
    mockNet.online = true;
    m = load();
  });

  afterEach(() => {
    m.stopGpsBackgroundSync();
  });

  test('ride 1 stopped offline, ride 2 started online before ride 1 drained', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);

    await mgr.startTracking(101);
    await record(6);
    const ride1Dist = JSON.parse(mockMem.get('current_stats')!).distanceM as number;
    expect(ride1Dist).toBeGreaterThan(100);

    mockNet.online = false;
    const stop1 = await mgr.stopTracking();
    expect(stop1.finalized).toBe(false);
    expect(stop1.pendingUpload).toBe(6);

    mockNet.online = true;
    await mgr.startTracking(102);
    await record(4, 1_900_100_000_000, 53.0);
    const stop2 = await mgr.stopTracking();
    expect(stop2.finalized).toBe(true);

    // Drain whatever is still pending (launch recovery / background sync).
    await m.recoverGpsDataOnLaunch();
    await m.runManualGpsRecovery();

    // ride 1 points arrive under their own activity id with their own sequence
    expect(batchesFor(101).flatMap((b) => b.seqs).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(batchesFor(101).every((b) => b.pointActivityIds.every((id) => id === 101))).toBe(true);
    expect(batchesFor(102).flatMap((b) => b.seqs).sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
    expect(batchesFor(102).every((b) => b.pointActivityIds.every((id) => id === 102))).toBe(true);

    // ride 1 is closed on the server with its own distance (not lost, not ride 2's)
    expect(mockServer.finalized.get(101)?.distance).toBeCloseTo(ride1Dist, 3);
    expect(mockServer.finalized.has(102)).toBe(true);
    expect(mockServer.finalized.get(102)?.distance).not.toBeCloseTo(ride1Dist, 0);
  });

  test('app killed between rides: ride 1 still closed after relaunch', async () => {
    let mgr = new m.GpsSyncManager('dev', 1);
    await mgr.startTracking(111);
    await record(5);
    const ride1Dist = JSON.parse(mockMem.get('current_stats')!).distanceM as number;
    mockNet.online = false;
    await mgr.stopTracking();

    // process death; storage persists
    m.stopGpsBackgroundSync();
    m = load();
    mockNet.online = true;
    mgr = new m.GpsSyncManager('dev', 1);
    await mgr.startTracking(112);
    await record(3, 1_900_100_000_000, 53.0);

    // second process death mid ride 2, then relaunch recovery
    m.stopGpsBackgroundSync();
    m = load();
    await m.recoverGpsDataOnLaunch();

    expect(mockServer.finalized.get(111)?.distance).toBeCloseTo(ride1Dist, 3);
    expect(batchesFor(111).flatMap((b) => b.seqs).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
  });

  test('two unfinalized rides in a row are both closed with their own distance', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    mockNet.online = false;

    await mgr.startTracking(121);
    await record(5);
    const d1 = JSON.parse(mockMem.get('current_stats')!).distanceM as number;
    await mgr.stopTracking();

    await mgr.startTracking(122);
    await record(8, 1_900_100_000_000, 53.0);
    const d2 = JSON.parse(mockMem.get('current_stats')!).distanceM as number;
    await mgr.stopTracking();
    expect(d1).not.toBeCloseTo(d2, 0);

    mockNet.online = true;
    await m.recoverGpsDataOnLaunch();
    await m.runManualGpsRecovery();

    expect(mockServer.finalized.get(121)?.distance).toBeCloseTo(d1, 3);
    expect(mockServer.finalized.get(122)?.distance).toBeCloseTo(d2, 3);
    expect(m.isTrackingRecoveryPending()).toBe(false);
  });

  test('a batch never mixes points of two rides', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    mockNet.online = false;
    await mgr.startTracking(131);
    await record(700);
    await mgr.stopTracking(); // one batch (500) moves to outbox, remainder stays in buffer

    mockNet.online = true;
    await mgr.startTracking(132);
    await record(3, 1_900_900_000_000, 53.0);
    await mgr.stopTracking();
    await m.recoverGpsDataOnLaunch();
    await m.runManualGpsRecovery();

    for (const b of mockServer.batches) {
      expect(new Set(b.pointActivityIds)).toEqual(new Set([b.activityId]));
    }
    expect(batchesFor(131).flatMap((b) => b.seqs).length).toBe(700);
    expect(batchesFor(132).flatMap((b) => b.seqs).sort((a, b) => a - b)).toEqual([1, 2, 3]);
    expect(mockServer.finalized.has(131)).toBe(true);
    expect(mockServer.finalized.has(132)).toBe(true);
  });

  test('legacy single pending_finalization entry is migrated and honoured', async () => {
    mockMem.set('pending_finalization', JSON.stringify({ activity_id: 141, distance_m: 1234, attempts: 2 }));
    // older versions kept the stopped ride's id and owner in the tracking state
    mockMem.set('tracking_state', JSON.stringify({ isTracking: false, activityId: 141, userId: 1, deviceId: 'dev', lastCoord: null, lastAltitude: null }));
    mockServer.batches.push({
      activityId: 141,
      pointActivityIds: [141, 141],
      seqs: [1, 2],
      clientBatchId: 'seed',
    });
    await m.recoverGpsDataOnLaunch();
    expect(mockServer.finalized.get(141)?.distance).toBe(1234);
    expect(mockMem.get('pending_finalization')).toBeUndefined();
  });

  test('a ride the server rejects (409) stays queued and never blocks starting or finalizing another', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    await mgr.startTracking(151);
    await mgr.stopTracking(); // zero points: server answers 409, entry must stay
    expect(mockServer.finalized.has(151)).toBe(false);

    await mgr.startTracking(152);
    await record(4, 1_900_100_000_000, 53.0);
    const stop = await mgr.stopTracking();
    expect(stop.finalized).toBe(true);
    expect(mockServer.finalized.has(152)).toBe(true);
    expect(mockServer.finalized.has(151)).toBe(false);
    expect(m.isTrackingRecoveryPending()).toBe(true); // 151 still queued, visible, not deleted
  });
});

describe('review blockers', () => {
  let m: Mgr;

  beforeEach(() => {
    mockCrash.key = null;
    mockCrash.skip = 0;
    mockMem.clear();
    mockServer.batches = [];
    mockServer.finalized.clear();
    mockServer.finalizeCalls = [];
    mockServer.patches = [];
    mockServer.events = [];
    mockNet.online = true;
    m = load();
  });

  afterEach(() => {
    m.stopGpsBackgroundSync();
  });

  // Blocker 2
  test('stop PATCH of ride B carries only ride B coordinates', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    await mgr.startTracking(201);
    await record(4, 1_900_000_000_000, 52.0);
    // ingest paused (429 Retry-After) => ride A points stay in the buffer
    mockMem.set('gps_ingest_pause_until', String(Date.now() + 600_000));
    await mgr.stopTracking();
    mockMem.delete('gps_ingest_pause_until');

    await mgr.startTracking(202);
    await record(4, 1_900_100_000_000, 53.0);
    mockServer.patches = [];
    await mgr.stopTracking();

    const patchB = mockServer.patches.filter((p) => p.activityId === 202);
    expect(patchB.length).toBeGreaterThan(0);
    for (const p of patchB) {
      expect(p.coords.length).toBe(4);
      expect(p.coords.every(([, lat]) => lat >= 53.0 && lat < 53.01)).toBe(true);
    }
  });

  // Blocker 6
  test('sequence numbers are assigned only to accepted points (no gaps after a rejected fix)', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    await mgr.startTracking(301);
    const locs = locations(6, 1_900_000_000_000, 52.0);
    locs[2]!.coords.accuracy = 500; // rejected by the accuracy filter
    locs[4]!.coords.accuracy = 500;
    await mockTaskHandler!({ data: { locations: locs } });
    const stop = await mgr.stopTracking();

    const seqs = batchesFor(301).flatMap((b) => b.seqs).sort((a, b) => a - b);
    expect(seqs).toEqual([1, 2, 3, 4]);
    expect(stop.finalized).toBe(true);
    expect(mockServer.finalized.has(301)).toBe(true);
  });

  // Blocker 5a
  test('crash between marking a batch acked and removing it: restart converges, nothing resent', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    await mgr.startTracking(401);
    await record(4);
    mockNet.online = false;
    await mgr.stopTracking(); // batch waits in the outbox
    mockNet.online = true;

    // flush writes OUTBOX: syncing, acked, remove => die on the removal
    mockCrash.key = 'gps_outbox';
    mockCrash.skip = 2;
    await expect(m.recoverGpsDataOnLaunch()).rejects.toThrow('PROCESS_KILLED');
    const ingestedBeforeRestart = batchesFor(401).length;
    expect(ingestedBeforeRestart).toBe(1);

    m.stopGpsBackgroundSync();
    m = load();
    await m.recoverGpsDataOnLaunch();

    expect(batchesFor(401).length).toBe(1); // acked batch is not sent again
    expect(JSON.parse(mockMem.get('gps_outbox') ?? '[]')).toEqual([]);
    expect(mockServer.finalized.has(401)).toBe(true);
    expect(m.isTrackingRecoveryPending()).toBe(false);
  });

  // Blocker 5b
  test('crash between writing the batch to the outbox and clearing the buffer: no second batch id for the same sequences', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    await mgr.startTracking(402);
    await record(4);
    mockNet.online = false;

    mockCrash.key = 'gps_buffer';
    mockCrash.skip = 0;
    await expect(mgr.stopTracking()).rejects.toThrow('PROCESS_KILLED');
    // state at the moment of death: the same 4 points are in the outbox AND the buffer
    expect(JSON.parse(mockMem.get('gps_outbox')!)[0].points.length).toBe(4);

    m.stopGpsBackgroundSync();
    m = load();
    mockNet.online = true;
    await m.recoverGpsDataOnLaunch();
    await m.runManualGpsRecovery();

    const seqs = batchesFor(402).flatMap((b) => b.seqs).sort((a, b) => a - b);
    expect(seqs).toEqual([1, 2, 3, 4]);
    expect(new Set(batchesFor(402).map((b) => b.clientBatchId)).size).toBe(batchesFor(402).length);
  });

  // Blocker 3
  test('failed start of ride B, then session recovery: ride A leftovers keep their activity id', async () => {
    const { createSessionWithDurability } = jest.requireActual('../../src/services/sessionDurability') as typeof import('../../src/services/sessionDurability');
    const mgr = new m.GpsSyncManager('dev', 1);
    await mgr.startTracking(501);
    await record(4);
    mockMem.set('gps_ingest_pause_until', String(Date.now() + 600_000));
    await mgr.stopTracking(); // A: points stay in the buffer, finalization queued
    mockMem.delete('gps_ingest_pause_until');

    mockNet.sessionCreateFails = true;
    await expect(
      createSessionWithDurability({ type: 'BIKE', start_time: '2026-12-18T10:00:00Z' }),
    ).rejects.toThrow();
    mockNet.sessionCreateFails = false;

    m.stopGpsBackgroundSync();
    m = load();
    await m.retryPendingSessionCreate();

    const buffered = JSON.parse(mockMem.get('gps_buffer') ?? '[]') as { activity_id: number }[];
    expect(buffered.length).toBe(4);
    expect(buffered.every((p) => p.activity_id === 501)).toBe(true);
    const tracking = JSON.parse(mockMem.get('tracking_state')!);
    expect(tracking.activityId).toBe(501);

    await m.recoverGpsDataOnLaunch();
    expect(batchesFor(502).length).toBe(0);
    expect(batchesFor(501).flatMap((b) => b.seqs).sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
    expect(mockServer.finalized.has(501)).toBe(true);
  });

  test.each([0, 1])('session recovery rewrites only points of the temporary session and survives a kill mid-write (die at buffer write #%i)', async (dieAt) => {
    const mk = (seq: number, activity: number | null) => ({
      device_id: 'dev', user_id: 1, activity_id: activity, lat: 52 + seq * 0.0003, lon: 21,
      altitude_m: 0, speed_ms: 3, accuracy_m: 5, timestamp: 1_900_000_000 + seq * 10, seq,
      idempotency_key: `${activity ?? 'na'}:${1_900_000_000 + seq * 10}:${seq}`,
    });
    mockMem.set('gps_buffer_schema', '2');
    mockMem.set('gps_buffer', JSON.stringify([mk(1, 601), mk(2, 601), mk(1, null), mk(2, null), mk(3, null)]));
    mockMem.set('pending_session', JSON.stringify({ type: 'BIKE', start_time: '2026-12-18T10:00:00Z', created_at: 1, attempts: 0, owner_user_id: 1 }));
    mockNet.nextSessionId = 602;

    mockCrash.key = 'gps_buffer';
    mockCrash.skip = dieAt; // legacy code dies after clearing the buffer (#1), before rebuilding it
    await m.retryPendingSessionCreate().catch(() => undefined);
    m.stopGpsBackgroundSync();
    m = load();
    mockNet.sessionCreateFails = false;
    await m.retryPendingSessionCreate();

    const all = JSON.parse(mockMem.get('gps_buffer') ?? '[]') as { activity_id: number; seq: number }[];
    expect(all.filter((p) => p.activity_id === 601).map((p) => p.seq)).toEqual([1, 2]);
    expect(all.filter((p) => p.activity_id === 602).map((p) => p.seq).sort()).toEqual([1, 2, 3]);
    expect(all.length).toBe(5);
  });

  // Blocker 1
  test('stop intent (ride id + end time) is durable before the first await of STOP', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    await mgr.startTracking(701);
    await record(4);
    const stopping = mgr.stopTracking(); // do not await: inspect storage synchronously
    const queue = JSON.parse(mockMem.get('pending_finalizations') ?? '[]') as {
      activity_id: number;
      end_time?: string;
    }[];
    expect(queue.map((e) => e.activity_id)).toEqual([701]);
    expect(typeof queue[0]!.end_time).toBe('string');
    expect(JSON.parse(mockMem.get('tracking_state')!).isTracking).toBe(false);
    await stopping;
  });

  test.each([
    ['before the first batch is written (outbox write)', 'gps_outbox'],
    ['between the batch write and the buffer clear', 'gps_buffer'],
  ])('process killed during STOP, %s: restart finalizes with the recorded end time', async (_name, key) => {
    jest.useFakeTimers({
      now: new Date('2026-12-18T10:00:00.000Z'),
      doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance', 'hrtime'],
    });
    try {
      const mgr = new m.GpsSyncManager('dev', 1);
      await mgr.startTracking(702);
      await record(5);
      const dist = JSON.parse(mockMem.get('current_stats')!).distanceM as number;

      mockCrash.key = key;
      mockCrash.skip = 0;
      await expect(mgr.stopTracking()).rejects.toThrow('PROCESS_KILLED');

      m.stopGpsBackgroundSync();
      jest.setSystemTime(new Date('2026-12-18T11:30:00.000Z'));
      m = load();
      await m.recoverGpsDataOnLaunch();

      const fin = mockServer.finalized.get(702);
      expect(fin).toBeDefined();
      expect(fin!.endTime).toBe('2026-12-18T10:00:00.000Z');
      expect(fin!.distance).toBeCloseTo(dist, 3);
      expect(batchesFor(702).flatMap((b) => b.seqs).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
    } finally {
      jest.useRealTimers();
    }
  });

  // Blocker 4
  async function leaveRideOfAccount1Pending(id: number) {
    const mgr = new m.GpsSyncManager('dev', 1);
    mockNet.online = false;
    await mgr.startTracking(id);
    await record(4);
    const dist = JSON.parse(mockMem.get('current_stats')!).distanceM as number;
    await mgr.stopTracking();
    mockNet.online = true;
    return dist;
  }

  test('another account logging in neither sends nor deletes ride data of the first; it is delivered when they return', async () => {
    const dist = await leaveRideOfAccount1Pending(801);
    const outboxBefore = mockMem.get('gps_outbox');

    m.stopGpsBackgroundSync();
    m = load();
    setOwner(m, 2);
    await m.recoverGpsDataOnLaunch();
    await m.runManualGpsRecovery();

    expect(batchesFor(801).length).toBe(0);
    expect(mockServer.finalizeCalls).not.toContain(801);
    expect(mockMem.get('gps_outbox')).toBe(outboxBefore);
    expect(JSON.parse(mockMem.get('pending_finalizations')!).map((e: { activity_id: number }) => e.activity_id)).toEqual([801]);

    // nobody signed in: still nothing leaves the device
    setOwner(m, null);
    await m.recoverGpsDataOnLaunch();
    expect(batchesFor(801).length).toBe(0);

    // account 1 returns
    setOwner(m, 1);
    await m.recoverGpsDataOnLaunch();
    expect(batchesFor(801).flatMap((b) => b.seqs).sort((a, b) => a - b)).toEqual([1, 2, 3, 4]);
    expect(mockServer.finalized.get(801)?.distance).toBeCloseTo(dist, 3);
  });

  test('account 2 can ride and finalize while account 1 data waits', async () => {
    await leaveRideOfAccount1Pending(811);
    m.stopGpsBackgroundSync();
    m = load();
    setOwner(m, 2);

    const mgr2 = new m.GpsSyncManager('dev', 2);
    await mgr2.startTracking(812);
    await record(3, 1_900_100_000_000, 53.0);
    const stop = await mgr2.stopTracking();

    expect(stop.finalized).toBe(true);
    expect(mockServer.finalized.has(812)).toBe(true);
    expect(batchesFor(812).flatMap((b) => b.seqs)).toEqual([1, 2, 3]);
    expect(batchesFor(811).length).toBe(0);
    expect(mockServer.finalizeCalls).not.toContain(811);
    expect(JSON.parse(mockMem.get('pending_finalizations')!).map((e: { activity_id: number }) => e.activity_id)).toEqual([811]);
  });

  test('buffered points of another account do not go out in account 2 batches and do not block them', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    await mgr.startTracking(821);
    await record(4);
    mockMem.set('gps_ingest_pause_until', String(Date.now() + 600_000));
    await mgr.stopTracking(); // account 1 points stay in the buffer
    mockMem.delete('gps_ingest_pause_until');

    m.stopGpsBackgroundSync();
    m = load();
    setOwner(m, 2);
    const mgr2 = new m.GpsSyncManager('dev', 2);
    await mgr2.startTracking(822);
    await record(3, 1_900_100_000_000, 53.0);
    await mgr2.stopTracking();

    for (const b of mockServer.batches) expect(b.activityId).toBe(822);
    expect(JSON.parse(mockMem.get('gps_buffer')!).every((p: { activity_id: number }) => p.activity_id === 821)).toBe(true);
    expect(mockServer.finalized.has(822)).toBe(true);
  });

  test('legacy entries without an owner: derivable owner is honoured, underivable ones are held (never reassigned)', async () => {
    const pt = (id: number, seq: number, user: number | null) => ({
      device_id: 'dev', user_id: user, activity_id: id, lat: 52 + seq * 0.0003, lon: 21,
      altitude_m: 0, speed_ms: 3, accuracy_m: 5, timestamp: 1_900_000_000 + seq * 10, seq,
      idempotency_key: `${id}:${1_900_000_000 + seq * 10}:${seq}`,
    });
    mockMem.set('gps_buffer_schema', '2');
    mockMem.set('gps_outbox', JSON.stringify([
      { client_batch_id: 'legacy-a', points: [pt(831, 1, 1), pt(831, 2, 1)], created_at: 1, attempts: 1, state: 'pending', activity_id: 831 },
      { client_batch_id: 'legacy-x', points: [pt(832, 1, null), pt(832, 2, null)], created_at: 1, attempts: 1, state: 'pending', activity_id: 832 },
    ]));
    mockMem.set('pending_finalization', JSON.stringify({ activity_id: 831, distance_m: 70, attempts: 1 }));

    // account 2 is signed in: neither legacy ride is theirs
    setOwner(m, 2);
    await m.recoverGpsDataOnLaunch();
    expect(mockServer.batches.length).toBe(0);

    // account 1 (recorded owner of ride 831): delivered; ride 832 (no recorded owner) stays held
    setOwner(m, 1);
    await m.recoverGpsDataOnLaunch();
    expect(batchesFor(831).flatMap((b) => b.seqs)).toEqual([1, 2]);
    expect(mockServer.finalized.get(831)?.distance).toBe(70);
    expect(batchesFor(832).length).toBe(0);
    expect(JSON.parse(mockMem.get('gps_outbox')!).map((e: { client_batch_id: string }) => e.client_batch_id)).toEqual(['legacy-x']);
  });

  test('pending session of account 1 is not created by account 2, and does not block account 2 from starting', async () => {
    const { createSessionWithDurability } = jest.requireActual('../../src/services/sessionDurability') as typeof import('../../src/services/sessionDurability');
    mockNet.sessionCreateFails = true;
    await expect(
      createSessionWithDurability({ type: 'BIKE', start_time: '2026-12-18T10:00:00Z', owner_user_id: 1 } as never),
    ).rejects.toThrow();
    mockNet.sessionCreateFails = false;
    // Only an intent with something recorded for it is turned into a ride by recovery.
    mockMem.set('gps_buffer_schema', '2');
    mockMem.set('gps_buffer', JSON.stringify([{
      device_id: 'dev', user_id: 1, activity_id: null, lat: 52, lon: 21, altitude_m: 0, speed_ms: 3,
      accuracy_m: 5, timestamp: 1_900_000_000, seq: 1, idempotency_key: 'na:1900000000:1',
    }]));

    m.stopGpsBackgroundSync();
    m = load();
    setOwner(m, 2);
    mockNet.nextSessionId = 841;
    expect(await m.retryPendingSessionCreate()).toBeNull();

    // account 2 starts a different ride: not blocked by account 1's unresolved intent
    const { createSessionWithDurability: create2 } = jest.requireActual('../../src/services/sessionDurability') as typeof import('../../src/services/sessionDurability');
    await expect(
      create2({ type: 'RUN', start_time: '2026-12-18T11:00:00Z', owner_user_id: 2 } as never),
    ).resolves.toBe(841);
    expect(JSON.parse(mockMem.get('pending_sessions') ?? '[]').map((e: { owner_user_id: number }) => e.owner_user_id)).toEqual([1]);

    setOwner(m, 1);
    mockNet.nextSessionId = 842;
    expect(await m.retryPendingSessionCreate()).toBe(842);
  });
});
