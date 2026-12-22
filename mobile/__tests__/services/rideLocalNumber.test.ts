/* eslint-env jest */
/**
 * A ride numbered only on the phone (#788): the server numbers it where something leaves the phone.
 * The GPS code is real; the server is the fake one of gpsWorld.
 */
import { KILLED, resetWorld, world } from './support/gpsWorld';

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
// The plan of the background task is a native edge; the real one reads the platform after the test ended.
jest.mock('../../src/services/rideDeliveryWork', () => ({
  RIDE_DELIVERY_TASK: 'ride-delivery',
  scheduleRideDelivery: () => undefined,
  cancelRideDelivery: () => undefined,
  reportRideDeliveryRun: () => undefined,
}));

jest.setTimeout(30_000);
jest.setTimeout(30_000);

const START = 1_700_000_000_000;
const OWNER = 1;
let now = START;
let m: typeof import('../../src/services/GpsSyncManager');
let ids: typeof import('../../src/services/rideIds');
let gaps: typeof import('../../src/services/rideGaps');
let mgr: InstanceType<typeof m.GpsSyncManager>;

function launch(owner: number | null = OWNER): void {
  jest.resetModules();
  world().taskHandler = null;
  world().deliveryTask = null;
  /* eslint-disable @typescript-eslint/no-require-imports */
  m = require('../../src/services/GpsSyncManager');
  ids = require('../../src/services/rideIds');
  gaps = require('../../src/services/rideGaps');
  /* eslint-enable @typescript-eslint/no-require-imports */
  if (owner != null) m.setActiveGpsOwner(owner);
  mgr = new m.GpsSyncManager('dev', owner);
}
const storage = async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (await require('../../src/services/gpsEncryptedStorage').initializeGpsStorage())!;
};

/** The rider presses START without coverage: the ride has a number of the phone only. */
async function startOffline(owner = OWNER): Promise<number> {
  world().online = false;
  const local = ids.registerLocalRide(await storage(), {
    owner,
    type: 'BIKE',
    start_time: new Date(now).toISOString(),
  });
  await mgr.startTracking(local);
  m.stopGpsBackgroundSync();
  now += 1000;
  return local;
}
async function go(metres: number): Promise<void> {
  now += 1000;
  const coords = {
    latitude: 52 + metres / 111_195, longitude: 21, altitude: 100, speed: 5, accuracy: 5,
  };
  await world().taskHandler!({ data: { locations: [{ coords, timestamp: now }] } });
}
const stored = (key: string) => JSON.parse(world().mem.get(key) ?? 'null');
const buffered = () => (stored('gps_buffer') ?? []) as { activity_id: number }[];
const allSeqs = (id: number) =>
  world().batches.filter((b) => b.activityId === id).flatMap((b) => b.seqs).sort((a, b) => a - b);
/** What the server got: only its own numbers, each point once. */
function expectOnlyServerNumbers(server: number, count: number): void {
  const sent = world().batches;
  expect(sent.length).toBeGreaterThan(0);
  expect(sent.every((b) => b.activityId === server && b.pointActivityIds.every((a) => a === server))).toBe(true);
  expect(allSeqs(server)).toEqual(Array.from({ length: count }, (_, i) => i + 1));
}

beforeEach(() => {
  resetWorld();
  world().idPerStartTime = new Map();
  now = START;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  launch();
});
afterEach(async () => {
  m.stopGpsBackgroundSync();
  // What a STOP left running (sending, the schedule of the background task) ends before the
  // environment goes: nothing may import a file after that.
  await m.recoverGpsDataOnLaunch().catch(() => undefined);
  await new Promise<void>((resolve) => setImmediate(resolve));
  jest.restoreAllMocks();
});

describe('a ride that starts without coverage (#788)', () => {
  test('it is recorded under the number of the phone and nothing leaves while there is no network', async () => {
    const local = await startOffline();
    expect(local).toBeLessThan(0);
    for (const metres of [0, 10, 20, 30]) await go(metres);
    await m.recoverGpsDataOnLaunch();
    expect(world().batches).toEqual([]);
    expect(world().sessionCreates).toBe(0);
    // The points wait on the phone, still under its number, in the buffer or the outbox.
    const waiting = [...buffered(), ...((stored('gps_outbox') ?? []) as { points: { activity_id: number }[] }[]).flatMap((e) => e.points)];
    expect(waiting.filter((p) => p.activity_id === local)).toHaveLength(4);
  });

  test('the network returns: the ride is numbered once and all points go under that number', async () => {
    const local = await startOffline();
    for (const metres of [0, 10, 20, 30]) await go(metres);
    world().online = true;
    await m.recoverGpsDataOnLaunch();
    const server = ids.knownServerId(await storage(), local)!;
    expect(server).toBeGreaterThan(0);
    expect(world().sessionCreates).toBe(1);
    expectOnlyServerNumbers(server, 4);
    expect(buffered()).toEqual([]);
    // More points after that go on under the same number, none of them twice.
    for (const metres of [40, 50]) await go(metres);
    await m.recoverGpsDataOnLaunch();
    expect(world().sessionCreates).toBe(1);
    expectOnlyServerNumbers(server, 6);
  });

  test('the app and the background task send at once: one ride on the server, no point twice', async () => {
    const local = await startOffline();
    for (const metres of [0, 10, 20]) await go(metres);
    world().online = true;
    await Promise.all([m.recoverGpsDataOnLaunch(), m.recoverGpsDataOnLaunch(), m.deliverWaitingRides()]);
    expect(world().sessionCreates).toBe(1);
    expectOnlyServerNumbers(ids.knownServerId(await storage(), local)!, 3);
  });

  test('the app restarts before the network returns: the ride goes on and is numbered later', async () => {
    const local = await startOffline();
    for (const metres of [0, 10]) await go(metres);
    m.stopGpsBackgroundSync();
    now += 5000;
    launch();
    await m.restoreRideTrackingAfterRelaunch();
    for (const metres of [20, 30]) await go(metres);
    expect(world().batches).toEqual([]);
    world().online = true;
    await m.recoverGpsDataOnLaunch();
    const server = ids.knownServerId(await storage(), local)!;
    expect(world().sessionCreates).toBe(1);
    expect(world().batches.every((b) => b.activityId === server)).toBe(true);
    // The restart opens a block of numbers of its own (#542), none repeated.
    const seqs = allSeqs(server);
    expect(seqs).toHaveLength(4);
    expect(new Set(seqs).size).toBe(4);
  });

  test('the server answered but the phone did not hear: the next request gives the same ride', async () => {
    const local = await startOffline();
    for (const metres of [0, 10]) await go(metres);
    world().online = true;
    // The server numbered the ride (idPerStartTime), the phone lost the answer and the app died.
    const first = await ids.ensureServerId(await storage(), local, OWNER);
    const table = stored('ride_server_ids');
    delete table[String(local)].serverId;
    world().mem.set('ride_server_ids', JSON.stringify(table));
    launch();
    await m.recoverGpsDataOnLaunch();
    expect(ids.knownServerId(await storage(), local)).toBe(first);
    expectOnlyServerNumbers(first!, 2);
  });

  test('STOP without a network: the end waits, and the network brings the points and the finish', async () => {
    const local = await startOffline();
    for (const metres of [0, 10, 20]) await go(metres);
    const stopped = await mgr.stopTracking();
    await stopped.sending;
    expect(stopped.finalized).toBe(false);
    expect(stopped.pendingUpload).toBe(3);
    expect(world().finalized.size).toBe(0);
    launch();
    world().online = true;
    await m.recoverGpsDataOnLaunch();
    const server = ids.knownServerId(await storage(), local)!;
    expect(world().sessionCreates).toBe(1);
    expectOnlyServerNumbers(server, 3);
    expect(world().finalizeCalls).toEqual([server]);
    expect(world().finalized.has(server)).toBe(true);
    expect(m.getOpenRideState()).toBeNull();
  });

  test('another account signed in: its phone does not send, number or finish the ride of the first', async () => {
    const local = await startOffline();
    for (const metres of [0, 10, 20]) await go(metres);
    await (await mgr.stopTracking()).sending;
    world().online = true;
    launch(2);
    await m.recoverGpsDataOnLaunch();
    expect(world().sessionCreates).toBe(0);
    expect(world().batches).toEqual([]);
    expect(world().finalizeCalls).toEqual([]);
    expect(ids.knownServerId(await storage(), local)).toBeUndefined();
    // The first account comes back: everything goes, once.
    launch(OWNER);
    await m.recoverGpsDataOnLaunch();
    const server = ids.knownServerId(await storage(), local)!;
    expectOnlyServerNumbers(server, 3);
    expect(world().finalizeCalls).toEqual([server]);
  });

  test('three questions at once for the number are one request', async () => {
    const local = await startOffline();
    world().online = true;
    const s = await storage();
    const answers = await Promise.all([1, 2, 3].map(() => ids.ensureServerId(s, local, OWNER)));
    expect(world().sessionCreateAttempts).toBe(1);
    expect(new Set(answers).size).toBe(1);
  });

  test('a ride of the other account is never numbered by the one signed in', async () => {
    const local = await startOffline();
    expect(await ids.ensureServerId(await storage(), local, 2)).toBeNull();
    expect(world().sessionCreateAttempts).toBe(0);
  });
});

describe('what the server may answer (#788)', () => {
  test('a ride the server hands back for another start is not this ride, and a number is never shared', async () => {
    const first = await startOffline();
    now += 60_000;
    const second = await startOffline();
    world().online = true;
    const s = await storage();
    const firstId = await ids.ensureServerId(s, first, OWNER);
    expect(firstId).toBeGreaterThan(0);
    // The burst path gave the second start the open ride of the first: same number, other moment.
    const firstMoment = ids.localRideOf(s, first)!.start_time;
    world().sessionAnswer = () => ({ id: firstId!, start_time: firstMoment });
    expect(await ids.ensureServerId(s, second, OWNER)).toBeNull();
    expect(ids.knownServerId(s, second)).toBeUndefined();
    // The right answer, later, numbers it.
    world().sessionAnswer = (body) => ({ id: 9001, start_time: body.start_time });
    expect(await ids.ensureServerId(s, second, OWNER)).toBe(9001);
  });

  test('the same number for another ride of the phone is refused even when the moment is right', async () => {
    const first = await startOffline();
    const second = await startOffline();
    world().online = true;
    const s = await storage();
    world().sessionAnswer = (body) => ({ id: 777, start_time: body.start_time });
    expect(await ids.ensureServerId(s, first, OWNER)).toBe(777);
    expect(await ids.ensureServerId(s, second, OWNER)).toBeNull();
  });

  test('a wait the server asks for holds the senders; a refusal is kept and not asked again at once', async () => {
    const local = await startOffline();
    world().online = true;
    const s = await storage();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const wait = require('../../src/services/serverWait') as typeof import('../../src/services/serverWait');
    world().onSessionCreate = () => {
      throw Object.assign(new Error('busy'), { context: { status: 429, retryAfterMs: 20_000 } });
    };
    expect(await ids.ensureServerId(s, local, OWNER)).toBeNull();
    expect(wait.serverWaitLeftMs()).toBeGreaterThan(0);
    world().onSessionCreate = () => {
      throw Object.assign(new Error('no'), { context: { status: 400 } });
    };
    expect(await ids.ensureServerId(s, local, OWNER)).toBeNull();
    expect(ids.refusedLocalRides(s)).toEqual([{ id: local, status: 400 }]);
    const attempts = world().sessionCreateAttempts;
    // Not asked again within the hour; asked again after it.
    expect(await ids.ensureServerId(s, local, OWNER)).toBeNull();
    expect(world().sessionCreateAttempts).toBe(attempts);
    world().onSessionCreate = null;
    now += 61 * 60_000;
    expect(await ids.ensureServerId(s, local, OWNER)).toBeGreaterThan(0);
    expect(ids.refusedLocalRides(s)).toEqual([]);
  });

  test('the account changes while the server creates the ride: the answer is not used for the other one', async () => {
    const local = await startOffline();
    for (const metres of [0, 10]) await go(metres);
    world().online = true;
    world().onSessionCreate = () => m.setActiveGpsOwner(2);
    await m.recoverGpsDataOnLaunch();
    expect(ids.knownServerId(await storage(), local)).toBeUndefined();
    expect(world().batches).toEqual([]);
    // Back with the first account: the same request gives the ride, the points go.
    world().onSessionCreate = null;
    launch(OWNER);
    await m.recoverGpsDataOnLaunch();
    expectOnlyServerNumbers(ids.knownServerId(await storage(), local)!, 2);
  });
});

describe('the table of local rides', () => {
  test('an unreadable table is kept as it is, and no ride starts over it', async () => {
    const s = await storage();
    const ride = await startOffline();
    world().mem.set('ride_server_ids', '{broken');
    expect(() => ids.registerLocalRide(s, { owner: OWNER, type: 'BIKE', start_time: 'x' })).toThrow();
    expect(world().mem.get('ride_server_ids')).toBe('{broken');
    expect(world().mem.get('ride_server_ids_unreadable')).toBe('{broken');
    world().online = true;
    expect(await ids.ensureServerId(s, ride, OWNER)).toBeNull();
    expect(world().sessionCreateAttempts).toBe(0);
    expect(ids.knownServerId(s, ride)).toBeUndefined();
  });

  test('a ride without an owner is not registered, and the number of one account is not given to another', async () => {
    const s = await storage();
    expect(() => ids.registerLocalRide(s, { owner: null, type: 'BIKE', start_time: 'x' })).toThrow();
    const local = await startOffline();
    world().online = true;
    const server = await ids.ensureServerId(s, local, OWNER);
    expect(server).toBeGreaterThan(0);
    expect(await ids.ensureServerId(s, local, 2)).toBeNull();
    expect(await ids.ensureServerId(s, local, null)).toBeNull();
  });

  test('only the rows of rides the server has finished are cut, the oldest first, at 200', async () => {
    const s = await storage();
    const request = { owner: OWNER, type: 'BIKE' };
    const open = ids.registerLocalRide(s, { ...request, start_time: new Date(START - 10 * 86_400_000).toISOString() }, START);
    const finished: number[] = [];
    for (let i = 0; i < 205; i += 1) {
      const id = ids.registerLocalRide(s, { ...request, start_time: new Date(START + i * 1000).toISOString() }, START + i * 1000);
      ids.markLocalRideFinished(s, id);
      finished.push(id);
    }
    // One more row makes the table prune.
    ids.registerLocalRide(s, { ...request, start_time: new Date(START + 999_000).toISOString() }, START + 999_000);
    expect(ids.localRideOf(s, open)).toBeDefined();
    expect(ids.localRideOf(s, finished[0]!)).toBeUndefined();
    expect(ids.localRideOf(s, finished[204]!)).toBeDefined();
    const kept = finished.filter((id) => ids.localRideOf(s, id)).length;
    expect(kept).toBe(200);
  });
});

describe('the numbers of the phone', () => {
  test('are negative, never repeat and a number of the server is its own', async () => {
    const s = await storage();
    const request = { owner: OWNER, type: 'BIKE', start_time: 'x' };
    const a = ids.registerLocalRide(s, request, START);
    const b = ids.registerLocalRide(s, request, START);
    expect(a).toBeLessThan(0);
    expect(b).not.toBe(a);
    expect(ids.isLocalRideId(a)).toBe(true);
    expect(ids.isLocalRideId(502)).toBe(false);
    expect(ids.knownServerId(s, 502)).toBe(502);
    expect(ids.knownServerId(s, a)).toBeUndefined();
  });

  test('what was not recorded in the ride is found under the number of the server', async () => {
    const local = await startOffline();
    const s = await storage();
    gaps.saveRideGap(s, { activityId: local, owner: OWNER, metres: 120, seconds: 30 });
    world().online = true;
    const server = (await ids.ensureServerId(s, local, OWNER))!;
    expect(gaps.getRideGap(server)).toEqual({ metres: 120, seconds: 30 });
  });
});
