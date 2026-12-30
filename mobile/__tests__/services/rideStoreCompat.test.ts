/* eslint-env jest */
/**
 * A patch over the internet changes the code under a ride that is on the phone, and a
 * withdrawn patch changes it back (#560). Each version has to take over what the other one
 * left: a ride that is recording, paused or ended, and everything not sent yet.
 *
 * The released code is taken out of git (released-code.json). Both versions are real and
 * work on the same store and the same server; only the phone and the server are fakes.
 */
import { released } from '../../released-code.json';
import { releasedSource } from './support/releasedCode';
import { KILLED, resetWorld, withoutGaps, world } from './support/gpsWorld';

jest.mock('@react-native-community/netinfo', () => require('./support/gpsWorld').factories.netInfo());
jest.mock('expo-location', () => require('./support/gpsWorld').factories.location());
jest.mock('expo-task-manager', () => require('./support/gpsWorld').factories.taskManager());
jest.mock('axios', () => require('./support/gpsWorld').factories.axios());

jest.setTimeout(180_000);

type Manager = typeof import('../../src/services/GpsSyncManager');
const RIDE = 901;
const NEXT = 902;
const START = 1_900_000_000_000;
const PRESENT = `${__dirname}/../../src`;
/**
 * What released code does not know yet. Written down here and not asked of the code, so that a
 * version that forgets something fails. A version that is not here knows all of it.
 */
const LACKS: Record<string, { missingAltitude?: true; localRides?: true; startFix?: true; requestId?: true }> = {
  // 0.3.18: no note of the way without an altitude (#638), no ride started without a network (#796).
  '6f9c627a2e599162120f5aa91a719c593221037d': { missingAltitude: true, localRides: true, startFix: true, requestId: true },
  // 0.3.19: no note of the way before the first accurate position (#824), no id of the request that makes a ride (#806).
  'ed29a7725f5bbcf3f56e14e4c7e44745b2690c1d': { startFix: true, requestId: true },
  // 0.3.23: no id of the request that makes a ride (#806).
  'e65ea8fc3fcad7df99b58c07d1aad07598eabad3': { requestId: true },
};

let born = START;
let m: Manager;
let mgr: InstanceType<Manager['GpsSyncManager']>;
let metres = 0;
let altitude: number | null = 100;
let accuracy = 5;
/** Metres up with every position. */
let slope = 0;
let ridden: number[] = [];
/** What the rider sees at the end of each phase. */
let seen: unknown[] = [];
let running = PRESENT;
/** Rides that released code ended or sent: it knows nothing about the ride time (#617). */
const withReleased = new Set<number>();
/** Rides with a position counted by released code: it does not keep the note about the way without an altitude (#638). */
const countedByReleased = new Set<number>();
/** Rides stopped by released code: their end, with the climb, is already recorded. */
const endedByReleased = new Set<number>();
const wait = (seconds: number) => jest.setSystemTime(Date.now() + seconds * 1000);

/** The process ends, if there was one, and the app starts with the given code. */
function launch(source: string): void {
  m?.stopGpsBackgroundSync();
  jest.resetModules();
  born = Date.now();
  running = source;
  const { factories } = jest.requireActual<typeof import('./support/gpsWorld')>('./support/gpsWorld');
  const fakes: Record<string, () => unknown> = {
    gpsBackgroundProofLogging: () => ({ isGpsBackgroundProofEnabled: () => false, logGpsBackgroundProof: () => undefined }),
    FirebaseService: () => ({ firebaseCapture: () => undefined, setAnalyticsEvent: () => undefined }),
    gpsLocalExport: () => ({ saveLocalRideSnapshot: async () => null }),
    gpsWsIngest: () => ({ WS_INGEST_ENABLED: false, postTelemetryBatchViaWs: async () => null }),
    gpsTelemetryUrl: () => ({ TELEMETRY_URL: 'http://telemetry.test' }),
    // Released code does nothing when it opens the store.
    gpsEncryptedStorage: source === PRESENT ? () => factories.encryptedStorage() : () => factories.encryptedStorage(() => undefined),
    apiClient: factories.apiClient,
  };
  for (const [name, fake] of Object.entries(fakes)) jest.doMock(`${source}/services/${name}`, fake);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  m = require(`${source}/services/GpsSyncManager`);
  m.setActiveGpsOwner(1);
  mgr = new m.GpsSyncManager('dev', 1);
}

async function go(points: number, seconds = 2): Promise<void> {
  for (let i = 0; i < points; i += 1) {
    wait(seconds);
    metres += 10;
    if (altitude !== null) altitude += slope;
    const timestamp = Date.now();
    const coords = { latitude: 52 + metres / 111_195, longitude: 21, altitude, speed: 5, accuracy };
    if (running !== PRESENT) countedByReleased.add(stored('tracking_state').activityId);
    await world().taskHandler!({ data: { locations: [{ coords, timestamp }] } });
    ridden.push(timestamp / 1000);
  }
}
/** The numbers on the ride screen, and which waiting points begin a new part of the route. */
function look(): void {
  mgr.setUpdateCallback((stats) => {
    const { rideWallClockS, distanceM = 0, unrecordedM = 0, lastCoord } = stats ?? {};
    const parts = ((stored('gps_buffer') ?? []) as { segment_break?: boolean }[]).map((p) => Boolean(p.segment_break));
    seen.push({ rideWallClockS, distanceM: Math.round(distanceM), unrecordedM: Math.round(unrecordedM), lastCoord, parts });
  });
  mgr.setUpdateCallback(() => undefined);
}
/** One pass of sending without waiting between attempts. */
async function send(): Promise<void> {
  await m.processGpsOutbox(5);
  await m.uploadBufferSnapshot(5);
}
/** The server is there, but takes no batch: they stay in the queue. */
async function sendInVain(): Promise<void> {
  Object.assign(world(), { online: true, ingestFailures: 99 });
  await send();
  Object.assign(world(), { online: false, ingestFailures: 0 });
}
const stored = (key: string) => JSON.parse(world().mem.get(key) ?? 'null');
const restored = (state: 'active' | 'paused' | null) => async () =>
  expect(await m.restoreRideTrackingAfterRelaunch()).toBe(state);
async function stop(id = RIDE): Promise<void> {
  wait(1);
  if (running !== PRESENT) {
    withReleased.add(id);
    endedByReleased.add(id);
  }
  await mgr.stopTracking();
}
async function finish(id = RIDE): Promise<void> {
  await stop(id);
  await deliver(id);
}
async function deliver(id = RIDE): Promise<void> {
  world().online = true;
  await m.recoverGpsDataOnLaunch();
  expect(world().finalized.has(id)).toBe(true);
}

type Phase = () => Promise<unknown>;
/** The code may change between any two phases. */
const RIDES: Record<string, Phase[]> = {
  'recording, nothing sent': [
    () => go(3),
    async () => { await restored('active')(); await go(3); },
    async () => { await restored('active')(); await go(2); await finish(); },
  ],
  'recording, a part sent': [
    async () => { world().online = true; await go(3); await send(); await go(2); },
    async () => { await restored('active')(); await go(3); await send(); },
    async () => { await restored('active')(); await go(2); await finish(); },
  ],
  'recording, batches that could not be sent': [
    async () => { await go(3); await sendInVain(); await go(2); },
    async () => { await restored('active')(); await go(2); await sendInVain(); },
    async () => { await restored('active')(); await go(2); await finish(); },
  ],
  'paused': [
    async () => { await go(3); await mgr.pauseTracking(); wait(60); },
    async () => {
      await restored('paused')();
      expect(await mgr.resumeTracking()).toBe(true);
      await go(3);
      await mgr.pauseTracking();
      wait(60);
    },
    async () => { await restored('paused')(); await finish(); },
  ],
  'paused, the change right after the resume': [
    async () => { await go(3); await mgr.pauseTracking(); wait(600); metres += 2000; },
    async () => { await restored('paused')(); wait(5); expect(await mgr.resumeTracking()).toBe(true); wait(7); },
    async () => { await restored('active')(); await go(3); },
    async () => { await restored('active')(); await go(2); await finish(); },
  ],
  // One version pauses and resumes: what it wrote about the break is all the other one has.
  'paused and resumed, then the change': [
    async () => {
      await go(3);
      await mgr.pauseTracking();
      wait(600);
      metres += 2000;
      expect(await mgr.resumeTracking()).toBe(true);
      wait(7);
    },
    async () => { await restored('active')(); await go(3); },
    async () => { await restored('active')(); await go(2); await finish(); },
  ],
  'a gap in the recording': [
    () => go(3),
    async () => { wait(600); metres += 2000; await restored('active')(); await go(3); },
    async () => { await restored('active')(); await go(2); await finish(); },
  ],
  'ended, not sent': [
    async () => { await go(4); await stop(); wait(60); },
    async () => { await restored(null)(); expect(m.hasRideWaitingToBeSent(1)).toBe(true); },
    async () => { await restored(null)(); await deliver(); },
  ],
  'ended, not sent, and the next ride': [
    async () => { await go(4); await stop(); wait(60); },
    async () => { await mgr.startTracking(NEXT); await go(3); },
    async () => { await restored('active')(); await go(2); await finish(NEXT); await deliver(RIDE); },
  ],
};

/** START without a network: the ride has a number of the phone, and later the server gives it RIDE. */
async function startOffline(): Promise<void> {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { NetworkAppError } = require(`${running}/services/appError`) as typeof import('../../src/services/appError');
  const { startRideSession } = require(`${running}/services/rideSessionService`) as typeof import('../../src/services/rideSessionService');
  /* eslint-enable @typescript-eslint/no-require-imports */
  Object.assign(world(), {
    idPerStartTime: new Map(),
    nextSessionId: RIDE,
    onSessionCreate: () => { throw new NetworkAppError('no network'); },
  });
  expect(await startRideSession({ type: 'BIKE', userId: 1 })).toBeLessThan(0);
  world().onSessionCreate = null;
}
const numbers = () => Object.values((stored('ride_server_ids') ?? {}) as Record<string, { serverId?: number }>).map((r) => r.serverId);

/** Rides started without a network, for versions that know them. */
const LOCAL_RIDES: Record<string, Phase[]> = {
  'recording, sent after STOP': [
    () => go(3),
    async () => { await restored('active')(); await go(3); },
    async () => { await restored('active')(); await go(2); expect(numbers()).toEqual([undefined]); await finish(); },
  ],
  'numbered during the ride': [
    async () => { await go(3); world().online = true; await send(); expect(numbers()).toEqual([RIDE]); world().online = false; await go(1); },
    async () => { await restored('active')(); await go(3); world().online = true; await send(); world().online = false; },
    async () => { await restored('active')(); await go(2); await finish(); },
  ],
  'paused': [
    async () => { await go(3); await mgr.pauseTracking(); wait(60); },
    async () => { await restored('paused')(); expect(await mgr.resumeTracking()).toBe(true); await go(3); },
    async () => { await restored('active')(); await go(2); await finish(); },
  ],
  'ended, not sent': [
    async () => { await go(4); await stop(); wait(60); },
    async () => { await restored(null)(); expect(m.hasRideWaitingToBeSent(1)).toBe(true); expect(numbers()).toEqual([undefined]); },
    async () => { await restored(null)(); await deliver(); },
  ],
  'ended, the number given and the points sent, the end not': [
    async () => { await go(4); await stop(); world().online = true; await send(); world().online = false; },
    async () => {
      await restored(null)();
      expect([numbers(), stored('gps_outbox') ?? [], stored('pending_finalizations').length]).toEqual([[RIDE], [], 1]);
      expect(m.hasRideWaitingToBeSent(1)).toBe(true);
    },
    async () => { await restored(null)(); await deliver(); },
  ],
  'ended, not sent, and the next ride': [
    async () => { await go(4); await stop(); wait(60); },
    async () => { await mgr.startTracking(NEXT); await go(3); },
    async () => { await restored('active')(); await go(2); await finish(NEXT); await deliver(RIDE); },
  ],
};

type Versions = { name: string; source: string }[];

/** A phone without rides and without the network. */
function begin(): void {
  resetWorld();
  Object.assign(world(), { online: false, tokenUser: 1 });
  for (const id of [RIDE, NEXT]) world().serverOwners.set(id, 1);
  jest.setSystemTime(START);
  metres = 0;
  altitude = 100;
  accuracy = 5;
  ridden = [];
  seen = [];
  withReleased.clear();
  countedByReleased.clear();
  endedByReleased.clear();
  slope = 0;
}

/** Phase by phase with the versions in turn; what the server and the phone have in the end. */
async function ride(phases: Phase[], versions: Versions, start: Phase = () => mgr.startTracking(RIDE)) {
  begin();
  slope = 1;
  for (const [i, phase] of phases.entries()) {
    launch(versions[i % versions.length]!.source);
    if (i === 0) await start();
    const sentBefore = new Set(world().finalized.keys());
    await phase();
    look();
    if (running !== PRESENT) {
      for (const id of world().finalized.keys()) if (!sentBefore.has(id)) withReleased.add(id);
    }
  }
  return { ...result(), seen };
}

function result() {
  const { batches, finalized } = world();
  const times = batches.flatMap((b) => b.times ?? []).sort((a, b) => a - b);
  // Every position once, and numbers the server accepts.
  expect(times).toEqual(ridden);
  for (const id of finalized.keys()) {
    const seqs = batches.filter((b) => b.activityId === id).flatMap((b) => b.seqs);
    expect(withoutGaps(seqs.sort((a, b) => a - b))).toBe(true);
  }
  // Nothing is left behind on the phone, also nothing the other version would not see.
  expect(m.getOpenRideState()).toBeNull();
  for (const key of ['gps_buffer', 'gps_outbox', 'pending_finalizations', 'pending_sessions']) {
    expect([key, stored(key) ?? []]).toEqual([key, []]);
  }
  expect(m.hasRideWaitingToBeSent(1)).toBe(false);
  return {
    rides: [...finalized].map(([id, end]) => ({ id, ...end, distance: Math.round(end.distance) })).sort((a, b) => a.id - b.id),
    unrecordedM: Math.round(stored('current_stats')?.unrecordedM ?? 0),
  };
}

const present = { name: 'present', source: PRESENT };

beforeEach(() => {
  // Only the date is a fake: timers and promises run as usual.
  jest.useFakeTimers({
    now: START,
    doNotFake: [
      'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
      'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval',
      'setTimeout', 'clearTimeout',
    ],
  });
  jest.spyOn(performance, 'now').mockImplementation(() => Date.now() - born);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe.each(released)('$name and the present code', ({ name, commit }) => {
  const before = { name, source: releasedSource(commit) };
  const lacks = LACKS[commit] ?? {};

  test('the released code is another one', () => {
    launch(before.source);
    const old = m;
    launch(PRESENT);
    expect(m).not.toBe(old);
    expect(before.source).toContain(commit);
  });

  test.each(Object.entries(RIDES))('%s', async (_what, phases) => {
    const expected = await ride(phases, [present]);
    expect(expected.rides.length).toBeGreaterThan(0);
    for (const { rideSeconds, climbM } of expected.rides) {
      expect([rideSeconds, climbM]).toEqual([expect.any(Number), expect.any(Number)]);
    }
    for (const versions of [[before, present], [present, before]]) {
      const got = await ride(phases, versions);
      // The ride time may be missing only where released code ended or sent the ride, and is never another one.
      const missing = got.rides.filter((r) => r.rideSeconds === undefined).map((r) => r.id);
      expect([versions[0]!.name, missing.filter((id) => !lacks.missingAltitude || !withReleased.has(id))]).toEqual([versions[0]!.name, []]);
      // So may the climb, and it has to be where released code counted any of it.
      const noClimb = got.rides.filter((r) => r.climbM === undefined).map((r) => r.id);
      // Released code without the note of the way without an altitude: the climb of the ride is not known then. So the climb is missing exactly where it counted a
      // position and the present code ends the ride; a ride that released code ended keeps the number it recorded.
      const unknown = got.rides
        .map((r) => r.id)
        .filter((id) => lacks.missingAltitude && countedByReleased.has(id) && !endedByReleased.has(id));
      expect([versions[0]!.name, noClimb]).toEqual([versions[0]!.name, unknown]);
      const rides = expected.rides.map((r) => ({
        ...r,
        rideSeconds: missing.includes(r.id) ? undefined : r.rideSeconds,
        climbM: noClimb.includes(r.id) ? undefined : r.climbM,
      }));
      expect([versions[0]!.name, got]).toEqual([versions[0]!.name, { ...expected, rides }]);
    }
  });

  // Numbers after a restart begin in a block named after the second of the first point. For two
  // starts in one second only the note about the last number keeps them apart.
  test('the last number of a point, when all are sent and the app starts twice in one second', async () => {
    for (const [first, second] of [[before, present], [present, before]] as const) {
      begin();
      world().online = true;
      launch(first.source);
      await mgr.startTracking(RIDE);
      await go(2);
      for (const { source } of [first, second]) {
        launch(source);
        await restored('active')();
        await go(1, source === first.source ? 2 : 0.6);
        await send();
        expect(stored('gps_buffer') ?? []).toEqual([]);
      }
      await finish();
      expect([first.name, result().rides.length]).toEqual([first.name, 1]);
    }
  });

  // Released code counts the length of a gap and the present code its time (#565); both records of the gaps add up.
  test('the time of two gaps is the whole one or unknown', async () => {
    const gap = async () => { wait(600); metres += 2000; await restored('active')(); await go(2); };
    const phases = [() => go(3), gap, gap, () => finish()];
    const seconds = async (versions: Versions) => {
      const { unrecordedM } = await ride(phases, versions);
      return [unrecordedM, stored('current_stats').unrecordedS];
    };
    const [length, time] = await seconds([present]);
    expect(time).toBeGreaterThan(1200);
    // Who records the first gap, who the second one.
    for (const versions of [[present, before, present], [before, present, before]]) {
      expect(await seconds(versions)).toEqual([length, time]);
    }
  });

  // Released code does not know the note about a first position that may be too old (#561).
  test.each([1, 2])('a first position that waits for a decision, %i points after the change', async (points) => {
    for (const versions of [[present, before], [present, before, present]]) {
      begin();
      launch(present.source);
      await mgr.startTracking(RIDE);
      wait(2);
      const coords = { latitude: 52, longitude: 21, altitude: 100, speed: 5, accuracy: 5 };
      await world().taskHandler!({ data: { locations: [{ coords, timestamp: Date.now() - 60_000 }] } });
      expect(stored('tracking_state').heldPosition).toBeDefined();
      for (const { source } of versions.slice(1)) {
        launch(source);
        await restored('active')();
        await go(points);
      }
      await finish();
      // It may be left out; all the others are there once.
      const times = world().batches.flatMap((b) => b.times ?? []).filter((t) => t * 1000 > START);
      expect(times.sort((a, b) => a - b)).toEqual(ridden);
      expect(m.getOpenRideState()).toBeNull();
    }
  });

  // Both versions know the note; released code records what waits in it, also after a gap (#876).
  test.each<[string, () => Promise<unknown>]>([
    ['the ride goes on', () => go(2)],
    ['a pause', async () => { await mgr.pauseTracking(); wait(60); expect(await mgr.resumeTracking()).toBe(true); await go(2); }],
    ['STOP at once', async () => undefined],
  ])('the first position after a gap that waits for a decision, then %s', async (_what, then) => {
    const run = async (...versions: Versions) => {
      begin();
      launch(present.source);
      await mgr.startTracking(RIDE);
      await go(3);
      wait(600);
      metres += 2000;
      await go(1);
      expect(stored('tracking_state').heldPosition).toBeDefined();
      for (const { source } of versions) {
        launch(source);
        await restored('active')();
        await then();
      }
      await finish();
      const { rides, unrecordedM } = result();
      return { distance: rides[0]!.distance, unrecordedM };
    };
    expect(await run(before)).toEqual(await run(present));
    expect(await run(before, present)).toEqual(await run(present, present));
    expect((await run(before)).unrecordedM).toBe(2010);
  });

  test.each(['recording', 'paused'])('a %s ride ended from the crash screen is sent by the released code', async (state) => {
    begin();
    launch(present.source);
    await mgr.startTracking(RIDE);
    await go(3);
    if (state === 'paused') await mgr.pauseTracking();
    const end = new Date().toISOString();
    await m.endOpenRideOnPhone();
    wait(60);
    launch(before.source);
    await restored(null)();
    await deliver();
    // Released code counts the ride time and the climb itself, so both are sent.
    expect(result().rides).toEqual([{ id: RIDE, distance: 20, endTime: end, rideSeconds: 6, climbM: 0 }]);
  });

  test('a START that failed without the network blocks nothing and makes no ride', async () => {
    for (const [first, second] of [[before, present], [present, before]] as const) {
      begin();
      world().idPerStartTime = new Map();
      launch(first.source);
      const start_time = new Date().toISOString();
      await expect(m.createSessionWithDurability({ type: 'SOLO', start_time, owner_user_id: 1 })).rejects.toThrow();
      expect(stored('pending_sessions')).toHaveLength(1);
      wait(60);
      launch(second.source);
      world().online = true;
      await m.recoverGpsDataOnLaunch();
      expect([first.name, world().sessionCreates, stored('pending_sessions') ?? []]).toEqual([first.name, 0, []]);
      const next = new Date().toISOString();
      await m.createSessionWithDurability({ type: 'SOLO', start_time: next, owner_user_id: 1 });
      expect([...world().idPerStartTime!.keys()]).toEqual([next]);
    }
  });

  test('a ride the released code ended is sent by the present code with its climb', async () => {
    begin();
    slope = 1;
    launch(before.source);
    await mgr.startTracking(RIDE);
    await go(60);
    const climb = Math.round(stored('current_stats').elevationGainM);
    expect(climb).toBeGreaterThan(20);
    await stop();
    launch(present.source);
    await restored(null)();
    await deliver();
    expect(world().finalized.get(RIDE)!.climbM).toBe(climb);
  });

  // Released code adds every rise of the altitude and knows nothing about the state of the smoothing (#500).
  test('the climb goes on from what the other version counted', async () => {
    for (const versions of [[present], [before, present, before, present], [present, before, present]]) {
      begin();
      let sum = 0;
      for (const [i, { source }] of versions.entries()) {
        launch(source);
        if (i === 0) await mgr.startTracking(RIDE);
        else await restored('active')();
        expect(stored('current_stats').elevationGainM).toBe(sum);
        // 20 m up in 400 m, then flat.
        for (let k = 1; k <= 60; k += 1) {
          altitude = 100 + i * 20 + Math.min(20, k / 2);
          await go(1);
        }
        const now = stored('current_stats').elevationGainM as number;
        expect([source === PRESENT, now - sum > 13, now - sum < 20.1]).toEqual([source === PRESENT, true, true]);
        sum = now;
      }
      await finish();
      // The present code ended every one of them; the climb is known when all who counted it kept the note (#638).
      const known = versions.length === 1 || !lacks.missingAltitude;
      expect(world().finalized.get(RIDE)!.climbM).toBe(known ? Math.round(sum) : undefined);
    }
  });

  // 0.3.18 does not count the way without an altitude (#638); whoever does says the climb is not known.
  test('an altitude on a part of the way only: the climb is not known, whoever recorded it', async () => {
    for (const versions of [[present, present], [before, present], [present, before], [before, before]]) {
      for (const order of [[null, 100], [100, null]]) {
        begin();
        for (const [i, { source }] of versions.entries()) {
          launch(source);
          if (i === 0) await mgr.startTracking(RIDE);
          else await restored('active')();
          altitude = order[i]!;
          await go(10);
        }
        await finish();
        // Code without that note ends the ride with what it counted itself.
        const climbM = world().finalized.get(RIDE)!.climbM;
        if (lacks.missingAltitude && versions[versions.length - 1] === before) expect(climbM).toEqual(expect.any(Number));
        else expect(climbM).toBeUndefined();
        expect(m.getOpenRideState()).toBeNull();
      }
    }
  });

  // Android may end the app at any moment, so also between two writes to the store.
  test.each<[string, () => Promise<unknown>, () => Promise<unknown>]>([
    ['a position', () => go(1), async () => { await restored('active')(); await go(2); await finish(); }],
    ['a pause', () => mgr.pauseTracking(), async () => {
      if ((await m.restoreRideTrackingAfterRelaunch()) === 'paused') await mgr.resumeTracking();
      await go(2);
      await finish();
    }],
    ['the end', () => mgr.stopTracking(), async () => {
      if (await m.restoreRideTrackingAfterRelaunch()) await finish();
      else await deliver();
    }],
  ])('the app ends during %s, at every write to the store', async (_what, act, takeOver) => {
    for (const [first, second] of [[before, present], [present, before]] as const) {
      for (let write = 1, killed = true; killed; write += 1) {
        killed = false;
        begin();
        launch(first.source);
        await mgr.startTracking(RIDE);
        await go(2);
        world().crashAtOp = world().ops + write;
        await act().catch((error: Error) => {
          if (error.message !== KILLED) throw error;
        });
        killed = world().crashAtOp === null;
        world().crashAtOp = null;
        launch(second.source);
        await takeOver();
        // The position at that very moment may be lost, no other one.
        const times = world().batches.flatMap((b) => b.times ?? []).sort((a, b) => a - b);
        const missing = ridden.filter((t) => !times.includes(t));
        expect([first.name, write, missing.length <= (killed ? 1 : 0)]).toEqual([first.name, write, true]);
        expect(new Set(times).size).toBe(times.length);
        expect(world().finalized.has(RIDE)).toBe(true);
        expect(m.getOpenRideState()).toBeNull();
      }
    }
  });

  // A known effect of a withdrawn patch: the way held back until the first accurate position (#824) is only in a
  // note released code does not know. It is missing from the distance, also in the one sent with the end; no point is.
  test.each([['an accurate one comes', 5, 30], ['none comes', 50, 70]])('the change while the first positions are rough, %s', async (_what, later, whole) => {
    const distance = async (...versions: Versions) => {
      begin();
      for (const [i, { source }] of versions.entries()) {
        launch(source);
        if (i === 0) await mgr.startTracking(RIDE);
        else await restored('active')();
        accuracy = i === 0 ? 50 : later;
        await go(4);
      }
      await finish();
      return result().rides[0]!.distance;
    };
    expect(await distance(present, present)).toBe(whole);
    // Without the note everything counts from where that code began: 70 m from the start, 40 m from the change.
    expect(await distance(before, present)).toBe(lacks.startFix ? 70 : whole);
    expect(await distance(present, before)).toBe(lacks.startFix ? 40 : whole);
  });

  if (lacks.localRides) return;

  test.each(Object.entries(LOCAL_RIDES))('started without a network: %s', async (_what, phases) => {
    const expected = await ride(phases, [present], startOffline);
    expect(expected.rides.map((r) => r.id)).toContain(RIDE);
    for (const versions of [[before, present], [present, before]]) {
      const got = await ride(phases, versions, startOffline);
      expect([versions[0]!.name, got]).toEqual([versions[0]!.name, expected]);
      // One ride on the server, under one number.
      expect([...world().idPerStartTime!.values()]).toEqual([RIDE]);
      expect(world().finalizeCalls.filter((id) => id === RIDE)).toHaveLength(1);
    }
  });

  // Also between the answer with the number and the note of it. A known effect of going back to released code at that
  // very moment: it repeats the request without the id it does not know, so the server makes the ride anew. The whole
  // ride is in the new one; the first one stays without a point and without an end.
  test('started without a network: the app ends while it sends, at every write to the store', async () => {
    for (const [first, second] of [[before, present], [present, before]] as const) {
      let lostNumber = 0;
      for (let write = 1, killed = true; killed; write += 1) {
        begin();
        launch(first.source);
        await startOffline();
        await go(2);
        await stop();
        const { end_time } = stored('pending_finalizations')[0];
        Object.assign(world(), { online: true, crashAtOp: world().ops + write });
        await m.recoverGpsDataOnLaunch().catch((error: Error) => {
          if (error.message !== KILLED) throw error;
        });
        killed = world().crashAtOp === null;
        world().crashAtOp = null;
        const lost = world().sessionCreates === 1 && numbers()[0] === undefined;
        if (lost) lostNumber += 1;
        const madeAnew = lost && first === present && lacks.requestId;
        const id = madeAnew ? RIDE + 1 : RIDE;
        launch(second.source);
        await deliver(id);
        expect([first.name, write, result().rides]).toEqual([first.name, write, [expect.objectContaining({ id, endTime: end_time })]]);
        expect([...world().idPerStartTime!.values()]).toEqual(madeAnew ? [RIDE, id] : [RIDE]);
      }
      expect([first.name, lostNumber > 0]).toEqual([first.name, true]);
    }
  });
});
