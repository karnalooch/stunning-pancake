/* eslint-env jest */
/**
 * Systematic durability proof for the GPS ride pipeline.
 *
 * The in-memory store "kills the process" at every single write/delete of a
 * scenario (start, GPS points, STOP, upload, ACK, finalization, recovery), the
 * app is then restarted (module state lost, store kept) and the ride is
 * completed. Invariants must hold after every one of those deaths.
 */

import { KILLED, resetWorld, SEQ_BLOCK, withoutGaps, world } from './support/gpsWorld';

jest.mock('../../src/services/gpsBackgroundProofLogging', () => ({
  isGpsBackgroundProofEnabled: () => false,
  logGpsBackgroundProof: () => undefined,
}));
jest.mock('@react-native-community/netinfo', () => require('./support/gpsWorld').factories.netInfo());
jest.mock('expo-location', () => require('./support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('./support/gpsWorld').factories.taskManager());
jest.mock('../../src/services/FirebaseService', () => ({
  firebaseCapture: jest.fn(),
  setAnalyticsEvent: jest.fn(),
}));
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

type Mgr = typeof import('../../src/services/GpsSyncManager');

function load(): Mgr {
  jest.resetModules();
  world().taskHandler = null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('../../src/services/GpsSyncManager') as Mgr;
  mod.setActiveGpsOwner(1);
  return mod;
}

function locations(n: number, startTs: number, lat0: number) {
  return Array.from({ length: n }, (_, i) => ({
    coords: { latitude: lat0 + i * 0.0003, longitude: 21.0, altitude: 100, speed: 3, accuracy: 5 },
    timestamp: startTs + i * 10_000,
  }));
}

async function record(n: number, startTs = 1_900_000_000_000, lat0 = 52.0) {
  await world().taskHandler!({ data: { locations: locations(n, startTs, lat0) } });
}

const T_STOP = '2026-12-18T10:00:00.000Z';
const T_RESTART = '2026-12-18T11:30:00.000Z';

function freezeDateAt(iso: string) {
  jest.useFakeTimers({
    now: new Date(iso),
    doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance', 'hrtime'],
  });
}

function pt(owner: number | null, activity: number, seq: number) {
  return {
    device_id: 'dev', user_id: owner, activity_id: activity, lat: 52 + seq * 0.00001, lon: 21,
    altitude_m: 0, speed_ms: 3, accuracy_m: 5, timestamp: 1_900_000_000 + seq, seq,
    idempotency_key: `${activity}:${1_900_000_000 + seq}:${seq}`,
  };
}

/** Account 2's data that must survive anything account 1 does. */
const OTHER_ENTRY = {
  client_batch_id: 'other-account-batch', points: [pt(2, 990, 1), pt(2, 990, 2)], created_at: 1,
  attempts: 0, state: 'pending', activity_id: 990, owner_user_id: 2, point_count: 2, max_seq: 2,
};
function seedOtherAccount() {
  const w = world();
  w.mem.set('gps_buffer_schema', '2');
  w.mem.set('gps_outbox', JSON.stringify([OTHER_ENTRY]));
  w.mem.set('pending_finalizations', JSON.stringify([
    { activity_id: 990, distance_m: 55, attempts: 0, end_time: '2026-12-17T09:00:00.000Z', owner_user_id: 2 },
  ]));
  w.serverOwners.set(990, 2);
}

function otherAccountUntouched() {
  const w = world();
  const outbox = JSON.parse(w.mem.get('gps_outbox') ?? '[]') as { client_batch_id: string }[];
  const mine = outbox.find((e) => e.client_batch_id === 'other-account-batch');
  expect(mine).toEqual(OTHER_ENTRY);
  const fin = JSON.parse(w.mem.get('pending_finalizations') ?? '[]') as { activity_id: number }[];
  expect(fin.some((e) => e.activity_id === 990)).toBe(true);
  expect(w.batches.some((b) => b.activityId === 990)).toBe(false);
  expect(w.finalizeCalls).not.toContain(990);
}

function durableSeqs(activity: number): number[] {
  const w = world();
  const out: number[] = [];
  for (const raw of [w.mem.get('gps_buffer_overflow'), w.mem.get('gps_buffer')]) {
    if (!raw) continue;
    const parsed = JSON.parse(raw) as unknown;
    for (const p of (Array.isArray(parsed) ? (parsed as unknown[]).flat() : []) as { activity_id: number; seq: number }[]) {
      if (p.activity_id === activity) out.push(p.seq);
    }
  }
  for (const e of JSON.parse(w.mem.get('gps_outbox') ?? '[]') as { points: { activity_id: number; seq: number }[] }[]) {
    for (const p of e.points) if (p.activity_id === activity) out.push(p.seq);
  }
  for (const b of w.batches) if (b.activityId === activity) out.push(...b.seqs);
  return [...new Set(out)];
}

function serverSeqs(activity: number): number[] {
  return world().batches.filter((b) => b.activityId === activity).flatMap((b) => b.seqs);
}

function trackingState() {
  const raw = world().mem.get('tracking_state');
  return raw ? (JSON.parse(raw) as { isTracking: boolean; isPaused?: boolean; activityId: number | null }) : null;
}

function queuedEndTime(activity: number): string | undefined {
  const raw = world().mem.get('pending_finalizations');
  const q = raw ? (JSON.parse(raw) as { activity_id: number; end_time?: string }[]) : [];
  return q.find((e) => e.activity_id === activity)?.end_time;
}

type Scenario = {
  name: string;
  activity: number;
  /** Runs until the process would die (or completes). */
  run: (m: Mgr) => Promise<void>;
  /** State before `run`. */
  prepare?: () => void;
};

const SCENARIOS: Scenario[] = [
  {
    name: 'online: start, GPS points, STOP, upload, ACK, finalize',
    activity: 901,
    run: async (m) => {
      const mgr = new m.GpsSyncManager('dev', 1);
      await mgr.startTracking(901);
      await record(3);
      await record(2, 1_900_000_100_000, 52.01);
      await mgr.stopTracking();
    },
  },
  {
    name: 'offline STOP, then online recovery',
    activity: 902,
    prepare: () => {
      world().online = false;
    },
    run: async (m) => {
      const mgr = new m.GpsSyncManager('dev', 1);
      await mgr.startTracking(902);
      await record(4);
      await mgr.stopTracking();
      world().online = true;
      await m.recoverGpsDataOnLaunch();
    },
  },
  {
    name: 'rejected fix inside the ride (accuracy filter) keeps numbering gapless',
    activity: 903,
    run: async (m) => {
      const mgr = new m.GpsSyncManager('dev', 1);
      await mgr.startTracking(903);
      const locs = locations(5, 1_900_000_000_000, 52.0);
      locs[2]!.coords.accuracy = 500;
      await world().taskHandler!({ data: { locations: locs } });
      await mgr.stopTracking();
    },
  },
];

/** Restart the app as the real one does and let the rider finish whatever was in flight. */
async function restartAndFinish(activity: number): Promise<{ restored: string | null }> {
  const w = world();
  w.crashAtOp = null;
  w.crashKey = null;
  m0.stopGpsBackgroundSync();
  const m = load();
  m0 = m;
  const restored = await m.restoreRideTrackingAfterRelaunch();
  await m.recoverGpsDataOnLaunch();
  if (restored === 'active') {
    // The ride is still being recorded: ride a little more, then STOP again.
    await record(2, 1_900_000_300_000, 52.02);
    const mgr = new m.GpsSyncManager('dev', 1);
    await mgr.stopTracking();
  }
  await m.recoverGpsDataOnLaunch();
  await m.runManualGpsRecovery();
  await m.recoverGpsDataOnLaunch();
  void activity;
  return { restored };
}

let m0: Mgr;

describe('GPS pipeline survives the process being killed at every write', () => {
  beforeEach(() => {
    resetWorld();
    freezeDateAt(T_STOP);
  });
  afterEach(() => {
    m0?.stopGpsBackgroundSync();
    jest.useRealTimers();
  });

  for (const sc of SCENARIOS) {
    test(`${sc.name}: every kill point converges`, async () => {
      // Dry run to learn how many writes the scenario performs.
      resetWorld();
      seedOtherAccount();
      sc.prepare?.();
      m0 = load();
      await sc.run(m0);
      const total = world().ops;
      m0.stopGpsBackgroundSync();
      expect(total).toBeGreaterThan(10);

      const failures: string[] = [];
      for (let k = 1; k <= total; k += 1) {
        resetWorld();
        freezeDateAt(T_STOP);
        seedOtherAccount();
        sc.prepare?.();
        m0 = load();
        const w = world();
        w.crashAtOp = w.ops + k;
        let died = false;
        try {
          await sc.run(m0);
        } catch (e) {
          if ((e as Error).message !== KILLED) throw e;
          died = true;
        }
        if (!died) {
          // The app went on without this write: this JS may not send in the tests after this one.
          m0.stopGpsBackgroundSync();
          continue;
        }

        w.online = true;
        const intentBefore = queuedEndTime(sc.activity);
        const stateBefore = trackingState();
        const durableBefore = durableSeqs(sc.activity);
        jest.setSystemTime(new Date(T_RESTART));
        const { restored } = await restartAndFinish(sc.activity);

        const problems: string[] = [];
        const seqs = serverSeqs(sc.activity).sort((a, b) => a - b);
        const unique = [...new Set(seqs)];
        if (seqs.length !== unique.length) problems.push(`duplicate seqs ${JSON.stringify(seqs)}`);
        if (!withoutGaps(unique)) problems.push(`gap in seqs ${JSON.stringify(unique)}`);
        for (const s of durableBefore) if (!unique.includes(s)) problems.push(`lost point seq ${s}`);
        if (w.batches.some((b) => b.pointActivityIds.some((id) => id !== b.activityId) || (b.activityId !== sc.activity && b.activityId !== null))) {
          problems.push('batch mixes rides');
        }
        const fin = w.finalized.get(sc.activity);
        if (!fin && stateBefore) problems.push('ride never finalized');
        if (intentBefore) {
          if (restored) problems.push(`stopped ride came back as ${restored}`);
          if (fin && fin.endTime !== intentBefore) problems.push(`end time ${fin.endTime} != first STOP ${intentBefore}`);
        }
        const st = trackingState();
        if (st?.isTracking) problems.push('ride still active at the end');
        try {
          otherAccountUntouched();
        } catch (e) {
          problems.push(`other account touched: ${(e as Error).message.split('\n')[0]}`);
        }
        if (problems.length) failures.push(`kill #${k}: ${problems.join('; ')}`);
      }
      expect(failures).toEqual([]);
    }, 120_000);
  }
});

const flushTimers = async (ms: number) => {
  await jest.advanceTimersByTimeAsync(ms);
};

describe('review round 3: individual guarantees', () => {
  let m: Mgr;
  beforeEach(() => {
    resetWorld();
    freezeDateAt(T_STOP);
    m = load();
  });
  afterEach(() => {
    m.stopGpsBackgroundSync();
    jest.useRealTimers();
  });

  // A
  test('A: a STOP recorded before the death wins: not resumed, first end time kept even if STOP is pressed again', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    await mgr.startTracking(1101);
    await record(3);
    const w = world();
    w.crashKey = 'tracking_state'; // dies between the stop intent and the tracking flag
    w.crashKeySkip = 0;
    await expect(mgr.stopTracking()).rejects.toThrow(KILLED);
    expect(trackingState()?.isTracking).toBe(true);
    expect(queuedEndTime(1101)).toBe(T_STOP);

    jest.setSystemTime(new Date(T_RESTART));
    m.stopGpsBackgroundSync();
    m = load();
    w.locationStarts = 0;
    expect(await m.restoreRideTrackingAfterRelaunch()).toBeNull();
    expect(w.locationStarts).toBe(0);
    expect(trackingState()?.isTracking).toBe(false);
    await new m.GpsSyncManager('dev', 1).stopTracking(); // user taps STOP again
    await m.recoverGpsDataOnLaunch();
    expect(w.finalized.get(1101)?.endTime).toBe(T_STOP);
  });

  // B
  test('B: sign-out during a ride pauses recording durably; the owner finds it paused and continues the numbering', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    await mgr.startTracking(1201);
    await record(3);
    m.setActiveGpsOwner(null); // sign-out
    expect(trackingState()?.isTracking).toBe(false);
    expect(trackingState()?.isPaused).toBe(true);
    await flushTimers(0);
    expect(world().locationStops).toBeGreaterThan(0);
    await record(2, 1_900_000_100_000, 52.1); // a late native callback must not append
    expect(durableSeqs(1201).sort()).toEqual([1, 2, 3]);

    m.stopGpsBackgroundSync();
    m = load(); // the owner signs in again after a restart
    expect(await m.restoreRideTrackingAfterRelaunch()).toBe('paused');
    await new m.GpsSyncManager('dev', 1).resumeTracking();
    await record(2, 1_900_000_200_000, 52.2);
    expect(durableSeqs(1201).sort((a, b) => a - b).map((seq) => seq % SEQ_BLOCK)).toEqual([1, 2, 3, 1, 2]);
  });

  test('B: another account signing in neither sees nor resumes the ride, and still gets its own data recovered', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    await mgr.startTracking(1211);
    await record(3);
    seedOtherAccount();
    m.stopGpsBackgroundSync();
    m = load();
    m.setActiveGpsOwner(2);
    const startsBefore = world().locationStarts;
    expect(await m.restoreRideTrackingAfterRelaunch()).toBeNull();
    expect(world().locationStarts).toBe(startsBefore);
    expect(trackingState()?.isTracking).toBe(false); // ride of account 1 was suspended, not resumed
    expect(trackingState()?.isPaused).toBe(true);
    const result = await m.recoverGpsDataOnLaunch();
    expect(serverSeqs(990)).toEqual([1, 2]); // account 2's data was not skipped
    expect(result.outboxCount).toBe(0);
    expect(durableSeqs(1211).sort()).toEqual([1, 2, 3]); // account 1's ride untouched
  });

  test('B: unknown owner at launch shows and resumes nothing', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    await mgr.startTracking(1221);
    await record(2);
    m.stopGpsBackgroundSync();
    m = load();
    m.setActiveGpsOwner(null);
    const startsBefore = world().locationStarts;
    expect(await m.restoreRideTrackingAfterRelaunch()).toBeNull();
    expect(await m.resumeTrackingAfterRelaunch()).toBe(false);
    expect(world().locationStarts).toBe(startsBefore);
  });

  test('B: starting a ride while another account\'s ride waits keeps that ride for its owner', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    await mgr.startTracking(1231);
    await record(4);
    const dist = JSON.parse(world().mem.get('current_stats')!).distanceM as number;
    m.setActiveGpsOwner(null);
    jest.setSystemTime(new Date(T_RESTART));
    m.setActiveGpsOwner(2);
    const mgr2 = new m.GpsSyncManager('dev', 2);
    await mgr2.startTracking(1232);
    await record(2, 1_900_100_000_000, 53.0);
    await mgr2.stopTracking();
    expect(world().finalized.has(1232)).toBe(true);
    expect(world().finalizeCalls).not.toContain(1231);

    m.setActiveGpsOwner(1);
    await m.recoverGpsDataOnLaunch();
    expect(world().finalized.get(1231)?.distance).toBeCloseTo(dist, 3);
    expect(world().finalized.get(1231)?.endTime).toBe(T_STOP);
    expect(serverSeqs(1231).sort()).toEqual([1, 2, 3, 4]);
  });

  // C
  async function ride1LeftOffline(activity: number) {
    const mgr = new m.GpsSyncManager('dev', 1);
    world().online = false;
    await mgr.startTracking(activity);
    await record(3);
    await mgr.stopTracking();
    world().online = true;
  }

  test('C: account switch in the middle of the telemetry retry loop sends nothing more', async () => {
    await ride1LeftOffline(1301);
    const w = world();
    let requests = 0;
    w.ingestFailures = 1;
    w.onIngestRequest = () => {
      requests += 1;
      if (requests === 1) m.setActiveGpsOwner(2); // switch while the first request is in flight
    };
    const done = m.processGpsOutbox();
    await flushTimers(120_000);
    await done;
    expect(requests).toBe(1);
    expect(serverSeqs(1301)).toEqual([]);
    m.setActiveGpsOwner(1);
    w.onIngestRequest = null;
    await m.processGpsOutbox();
    expect(serverSeqs(1301).sort()).toEqual([1, 2, 3]);
  });

  test('C: account switch while the retry loop is waiting sends nothing more', async () => {
    await ride1LeftOffline(1311);
    const w = world();
    let requests = 0;
    w.ingestFailures = 1;
    w.onIngestRequest = () => {
      requests += 1;
    };
    const done = m.processGpsOutbox();
    await flushTimers(300); // first request failed, the 2 s back-off is running
    expect(requests).toBe(1);
    m.setActiveGpsOwner(2);
    await flushTimers(120_000);
    await done;
    expect(requests).toBe(1);
  });

  test('C: account switch during the route PATCH loop stops the PATCH retries', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    await mgr.startTracking(1321);
    await record(3);
    const w = world();
    let requests = 0;
    w.patchFailures = 3;
    w.onPatchRequest = () => {
      requests += 1;
      if (requests === 1) m.setActiveGpsOwner(2);
    };
    const stopping = mgr.stopTracking();
    await flushTimers(120_000);
    await stopping;
    expect(requests).toBe(1);
  });

  test('C: account switch during the finalization loop stops the retries', async () => {
    await ride1LeftOffline(1331);
    await m.processGpsOutbox();
    const w = world();
    let requests = 0;
    w.finalizeFailures = 3;
    w.onFinalizeRequest = () => {
      requests += 1;
      if (requests === 1) m.setActiveGpsOwner(2);
    };
    await m.retryPendingFinalization();
    expect(requests).toBe(1);
    expect(w.finalized.has(1331)).toBe(false);
    expect(queuedEndTime(1331)).toBe(T_STOP);
  });

  // D
  function seedLegacyUnowned(activity: number) {
    const w = world();
    w.mem.set('gps_buffer_schema', '2');
    w.mem.set('gps_outbox', JSON.stringify([
      { client_batch_id: `legacy-${activity}`, points: [pt(null, activity, 1), pt(null, activity, 2)], created_at: 1, attempts: 1, state: 'pending', activity_id: activity },
    ]));
    w.mem.set('pending_finalization', JSON.stringify({ activity_id: activity, distance_m: 70, attempts: 1, end_time: '2026-11-01T08:00:00.000Z' }));
  }

  test('D: unowned legacy data is claimed only by the account the server confirms, before any coordinate is sent', async () => {
    seedLegacyUnowned(1401);
    world().serverOwners.set(1401, 2);

    // account 1 is signed in: the server says 404 -> held, nothing sent
    await m.recoverGpsDataOnLaunch();
    expect(world().gets).toContain(1401);
    expect(serverSeqs(1401)).toEqual([]);
    expect(JSON.parse(world().mem.get('gps_outbox')!)).toHaveLength(1);
    expect(JSON.parse(world().mem.get('gps_outbox')!)[0].owner_user_id ?? null).toBeNull();

    // account 2 is signed in: confirmed -> assigned to 2, delivered and finalized
    m.setActiveGpsOwner(2);
    await m.recoverGpsDataOnLaunch();
    expect(serverSeqs(1401).sort()).toEqual([1, 2]);
    expect(world().finalized.get(1401)?.distance).toBe(70);
    expect(world().finalized.get(1401)?.endTime).toBe('2026-11-01T08:00:00.000Z');
    const order = world().events.filter((e) => e.endsWith(':1401'));
    expect(order.indexOf('get:1401')).toBeLessThan(order.indexOf('ingest:1401'));
  });

  test('D: when the check cannot be made (offline) legacy data stays held', async () => {
    seedLegacyUnowned(1411);
    world().serverOwners.set(1411, 1);
    world().online = false;
    await m.recoverGpsDataOnLaunch();
    expect(serverSeqs(1411)).toEqual([]);
    expect(JSON.parse(world().mem.get('gps_outbox')!)).toHaveLength(1);
    world().online = true;
    await m.recoverGpsDataOnLaunch();
    expect(serverSeqs(1411).sort()).toEqual([1, 2]);
  });

  // E
  test('E: removing part of an overflowed buffer never loses the other account\'s points (kill at every write)', async () => {
    const mk = (owner: number, activity: number, n: number) => Array.from({ length: n }, (_, i) => pt(owner, activity, i + 1));
    const seed = () => {
      resetWorld();
      freezeDateAt(T_STOP);
      const w = world();
      const other = mk(2, 995, 600);
      const mine = mk(1, 996, 2000);
      w.mem.set('gps_buffer_schema', '2');
      w.mem.set('gps_buffer_overflow', JSON.stringify([other.slice(0, 500), other.slice(500)]));
      w.mem.set('gps_buffer', JSON.stringify(mine));
    };
    seed();
    m.stopGpsBackgroundSync();
    m = load();
    await m.uploadBufferSnapshot();
    const total = world().ops;
    expect(total).toBeGreaterThan(2);

    const failures: string[] = [];
    for (let k = 1; k <= total; k += 1) {
      seed();
      m.stopGpsBackgroundSync();
      m = load();
      world().crashAtOp = world().ops + k;
      await m.uploadBufferSnapshot().catch((e: Error) => {
        if (e.message !== KILLED) throw e;
      });
      m.stopGpsBackgroundSync();
      m = load();
      await m.processGpsOutbox();
      const other = durableSeqs(995).length;
      const mine = durableSeqs(996).length;
      if (other !== 600) failures.push(`kill #${k}: other account has ${other}/600`);
      if (mine < 2000) failures.push(`kill #${k}: own ride has ${mine}/2000`);
    }
    expect(failures).toEqual([]);
  }, 120_000);

  // G
  test('G: banner, status and recovery result count only the signed-in account\'s data', async () => {
    seedOtherAccount();
    world().mem.set('tracking_recovery_pending', 'true');
    const result = await m.recoverGpsDataOnLaunch(); // account 1 signed in
    expect(result.pendingBuffer).toBe(0);
    expect(result.outboxCount).toBe(0);
    expect(result.pendingFinalization).toBe(false);
    expect(m.getGpsSyncStatus().pendingPoints).toBe(0);
    expect(m.isTrackingRecoveryPending()).toBe(false);
    expect(await m.runManualGpsRecovery()).toBe(true); // nothing of account 1's is pending
    expect(world().mem.get('tracking_recovery_pending')).toBe('true'); // account 2's banner is not erased
    otherAccountUntouched();

    m.setActiveGpsOwner(2);
    expect(m.getGpsSyncStatus().pendingPoints).toBe(2);
    expect(m.isTrackingRecoveryPending()).toBe(true);
  });
});

describe('same account: recovery running while a new ride starts', () => {
  beforeEach(() => {
    resetWorld();
  });
  test('parallel recovery and start/ride/stop corrupt nothing', async () => {
    const m = load();
    const mgr = new m.GpsSyncManager('dev', 1);
    world().online = false;
    await mgr.startTracking(1501);
    await record(4);
    await mgr.stopTracking();
    world().online = true;

    const second = (async () => {
      await mgr.startTracking(1502);
      await record(3, 1_900_100_000_000, 53.0);
      return mgr.stopTracking();
    })();
    await Promise.all([m.recoverGpsDataOnLaunch(), second, m.runManualGpsRecovery()]);
    await m.recoverGpsDataOnLaunch();
    m.stopGpsBackgroundSync();

    for (const id of [1501, 1502]) {
      const seqs = serverSeqs(id).sort((a, b) => a - b);
      expect(seqs).toEqual([...new Set(seqs)]);
      expect(withoutGaps(seqs)).toBe(true);
      expect(world().finalized.has(id)).toBe(true);
    }
    expect(world().finalizeCalls.filter((i) => i === 1501).length).toBe(1);
    expect(world().batches.every((b) => b.pointActivityIds.every((i) => i === b.activityId))).toBe(true);
  });
});

describe('review round 4: guarantees the earlier tests did not pin down', () => {
  let m: Mgr;
  beforeEach(() => {
    resetWorld();
    freezeDateAt(T_STOP);
    m = load();
  });
  afterEach(() => {
    m.stopGpsBackgroundSync();
    jest.useRealTimers();
  });

  // Mutation (a): the order of the two buffer keys when a point is appended above 2000.
  test('appending a point to a full buffer never loses a stored point (kill at every write)', async () => {
    const mk = (n: number) => Array.from({ length: n }, (_, i) => pt(1, 1601, i + 1));
    // The main key is always full (2000) when an overflow exists.
    const stock = (withOverflow: boolean) => (withOverflow ? 2500 : 2000);
    const seed = (withOverflow: boolean) => {
      resetWorld();
      const w = world();
      w.mem.set('gps_buffer_schema', '2');
      w.mem.set('gps_buffer', JSON.stringify(mk(stock(withOverflow)).slice(-2000)));
      if (withOverflow) w.mem.set('gps_buffer_overflow', JSON.stringify([mk(2500).slice(0, 500)]));
    };
    const stored = () => {
      const s = require('../../src/services/gpsSyncStorage') as typeof import('../../src/services/gpsSyncStorage');
      return s.loadBuffer(storageFor()).map((p) => p.seq);
    };
    const storageFor = () => ({
      getString: (k: string) => world().mem.get(k) ?? undefined,
      set: (k: string, v: string) => world().mem.set(k, v),
      delete: (k: string) => world().mem.delete(k),
    });
    for (const withOverflow of [false, true]) {
      seed(withOverflow);
      m = load();
      const s = require('../../src/services/gpsSyncStorage') as typeof import('../../src/services/gpsSyncStorage');
      const before = world().ops;
      s.appendToBuffer(require('../../src/services/gpsEncryptedStorage').getGpsStorage(), pt(1, 1601, 9999));
      const total = world().ops - before;
      expect(total).toBeGreaterThanOrEqual(2);
      for (let k = 1; k <= total; k += 1) {
        seed(withOverflow);
        m = load();
        const st = require('../../src/services/gpsSyncStorage') as typeof import('../../src/services/gpsSyncStorage');
        const gps = require('../../src/services/gpsEncryptedStorage').getGpsStorage();
        world().crashAtOp = world().ops + k;
        try {
          st.appendToBuffer(gps, pt(1, 1601, 9999));
        } catch (e) {
          if ((e as Error).message !== KILLED) throw e;
        }
        m = load();
        const seqs = new Set(stored());
        for (let i = 1; i <= stock(withOverflow); i += 1) {
          if (!seqs.has(i)) throw new Error(`overflow=${withOverflow} kill #${k}: lost point ${i}`);
        }
      }
    }
  });

  // Mutation (b): the session epoch. Account 1 -> 2 -> 1 is not "still the same session".
  test('account 1 -> 2 -> 1 during the telemetry retry loop sends nothing more', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    world().online = false;
    await mgr.startTracking(1611);
    await record(3);
    await mgr.stopTracking();
    world().online = true;
    const w = world();
    let requests = 0;
    w.ingestFailures = 1;
    w.onIngestRequest = () => {
      requests += 1;
      if (requests === 1) {
        m.setActiveGpsOwner(2);
        m.setActiveGpsOwner(1);
      }
    };
    const done = m.processGpsOutbox();
    await flushTimers(120_000);
    await done;
    expect(requests).toBe(1);
  });

  test('account 1 -> 2 -> 1 during the finalization loop stops the retries', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    world().online = false;
    await mgr.startTracking(1621);
    await record(3);
    await mgr.stopTracking();
    world().online = true;
    await m.processGpsOutbox();
    const w = world();
    let requests = 0;
    w.finalizeFailures = 3;
    w.onFinalizeRequest = () => {
      requests += 1;
      if (requests === 1) {
        m.setActiveGpsOwner(2);
        m.setActiveGpsOwner(1);
      }
    };
    await m.retryPendingFinalization();
    expect(requests).toBe(1);
  });

  // Mutation (e): launch recovery, STOP and the manual retry drain one queue.
  test('two finalization drains at the same time finalize a ride once', async () => {
    const mgr = new m.GpsSyncManager('dev', 1);
    world().online = false;
    await mgr.startTracking(1641);
    await record(3);
    await mgr.stopTracking();
    world().online = true;
    await m.processGpsOutbox();
    const w = world();
    let requests = 0;
    w.onFinalizeRequest = () => {
      requests += 1;
    };
    let open!: () => void;
    w.gate = new Promise<void>((r) => {
      open = r;
    });
    const both = Promise.all([m.retryPendingFinalization(), m.retryPendingFinalization()]);
    for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r));
    open();
    w.gate = null;
    expect(await both).toEqual([true, true]);
    expect(requests).toBe(1);
    expect(w.finalizeCalls).toEqual([1641]);
  });

  // Mutation (c): session creation is bound to the signed-in account.
  test('a ride session is never created for an account that is no longer signed in', async () => {
    const { createSessionWithDurability } = require('../../src/services/sessionDurability') as typeof import('../../src/services/sessionDurability');
    m.setActiveGpsOwner(2);
    await expect(
      createSessionWithDurability({ type: 'BIKE', start_time: T_STOP, owner_user_id: 1 }),
    ).rejects.toThrow(/account changed/);
    expect(world().sessionCreates).toBe(0);
    expect(world().mem.get('pending_sessions')).toBeUndefined();
  });

  // Mutation (d): the live counter shown to the rider.
  test('the live pending-point counter counts only the signed-in account', async () => {
    seedOtherAccount();
    const seen: number[] = [];
    const mgr = new m.GpsSyncManager('dev', 1);
    mgr.setUpdateCallback((s) => seen.push(s!.pendingPoints));
    expect(seen).toEqual([0]);
    m.setActiveGpsOwner(2);
    mgr.setUpdateCallback((s) => seen.push(s!.pendingPoints));
    expect(seen[1]).toBe(2);
  });

  test('the account changes while the phone asks about location: the ride waits for its owner, GPS stays off', async () => {
    let answer!: () => void;
    world().permissionGate = new Promise<void>((r) => (answer = r));
    const starting = new m.GpsSyncManager('dev', 1).startTracking(1633);
    const refused = expect(starting).rejects.toThrow(/account changed/);
    m.setActiveGpsOwner(2);
    answer();
    await refused;
    expect(world().locationStarts).toBe(0);
    expect(JSON.parse(world().mem.get('pending_finalizations')!)).toEqual([
      expect.objectContaining({ activity_id: 1633, owner_user_id: 1 }),
    ]);
  });

  // Note 2: B cannot start (no location permission) - A's paused ride must still be queued.
  test('a ride start that fails on permissions does not lose another account\'s paused ride', async () => {
    const mgrA = new m.GpsSyncManager('dev', 1);
    await mgrA.startTracking(1631);
    await record(4);
    await mgrA.pauseTracking();
    const distance = JSON.parse(world().mem.get('current_stats')!).distanceM as number;
    m.setActiveGpsOwner(2);
    world().locationDenied = true;
    const mgrB = new m.GpsSyncManager('dev', 2);
    await expect(mgrB.startTracking(1632)).rejects.toThrow(/permission/);
    m.setActiveGpsOwner(1);
    world().locationDenied = false;
    jest.setSystemTime(new Date(T_RESTART));
    await m.recoverGpsDataOnLaunch();
    expect(world().finalized.get(1631)?.distance).toBeCloseTo(distance, 3);
    expect(serverSeqs(1631).sort()).toEqual([1, 2, 3, 4]);
  });
});
