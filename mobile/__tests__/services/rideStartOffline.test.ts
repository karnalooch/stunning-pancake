/* eslint-env jest */
/**
 * START without coverage (#796): the real START (rideSessionService) falls back to a ride of the
 * phone when the server cannot be asked. The GPS code is real; the server is the fake of gpsWorld.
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

// The version of the app is the only thing a test of "after an update" changes.
let mockAppVersion = '0.4.0';
jest.mock('../../src/services/appBuild', () => ({ getAppBuild: () => ({ version: mockAppVersion }) }));

jest.setTimeout(30_000);

const START = 1_700_000_000_000;
const OWNER = 1;
let now = START;
let m: typeof import('../../src/services/GpsSyncManager');
let ids: typeof import('../../src/services/rideIds');
let svc: typeof import('../../src/services/rideSessionService');
let NetworkAppError: typeof import('../../src/services/appError').NetworkAppError;
let owners: typeof import('../../src/services/gpsOwner');

function launch(owner: number | null = OWNER): void {
  // The old environment's sync interval must not outlive it.
  m?.stopGpsBackgroundSync();
  jest.resetModules();
  world().taskHandler = null;
  world().deliveryTask = null;
  /* eslint-disable @typescript-eslint/no-require-imports */
  m = require('../../src/services/GpsSyncManager');
  ids = require('../../src/services/rideIds');
  svc = require('../../src/services/rideSessionService');
  NetworkAppError = require('../../src/services/appError').NetworkAppError;
  owners = require('../../src/services/gpsOwner');
  /* eslint-enable @typescript-eslint/no-require-imports */
  if (owner != null) m.setActiveGpsOwner(owner);
}
const storage = async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (await require('../../src/services/gpsEncryptedStorage').initializeGpsStorage())!;
};
/** The server cannot be asked: what the API client makes of a missing network. */
const noNetwork = () => {
  world().online = false;
  world().onSessionCreate = () => {
    throw new NetworkAppError('Brak połączenia');
  };
};
const networkBack = () => {
  world().online = true;
  world().onSessionCreate = null;
};
const press = (owner: number | null = OWNER) => svc.startRideSession({ type: 'BIKE', userId: owner });
async function go(metres: number): Promise<void> {
  now += 1000;
  const coords = { latitude: 52 + metres / 111_195, longitude: 21, altitude: 100, speed: 5, accuracy: 5 };
  await world().taskHandler!({ data: { locations: [{ coords, timestamp: now }] } });
}
const allSeqs = (id: number) =>
  world().batches.filter((b) => b.activityId === id).flatMap((b) => b.seqs).sort((a, b) => a - b);
/** What the server got: only its own numbers, each point once. */
function expectOnlyServerNumbers(server: number, count: number): void {
  const sent = world().batches;
  expect(sent.length).toBeGreaterThan(0);
  expect(sent.every((b) => b.activityId === server && b.pointActivityIds.every((a) => a === server))).toBe(true);
  expect(allSeqs(server)).toEqual(Array.from({ length: count }, (_, i) => i + 1));
}
const stopOffline = async () => {
  const stopped = await svc.stopRideSession(OWNER);
  await stopped.sending;
  return stopped;
};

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
  // Recovery starts the sync again: stop it last, or its interval outlives the environment.
  await m.recoverGpsDataOnLaunch().catch(() => undefined);
  m.stopGpsBackgroundSync();
  await new Promise<void>((resolve) => setImmediate(resolve));
  jest.restoreAllMocks();
});

describe('START without a network (#796)', () => {
  test('the ride starts on the phone; STOP offline; the network returns: one ride, every point once', async () => {
    noNetwork();
    const local = await press();
    expect(local).toBeLessThan(0);
    expect(ids.isLocalRideId(local)).toBe(true);
    // The request of the start lives in the table of local rides only: a stored intent could make a
    // second ride of the same start on the way back.
    expect(world().mem.get('pending_sessions')).toBeUndefined();
    expect(world().mem.get('pending_session')).toBeUndefined();
    expect(ids.localRideOf(await storage(), local)).toMatchObject({ owner: OWNER, type: 'BIKE' });
    expect(m.getGpsSyncStatus().ridesWaitingForNumber).toBe(1);
    expect(m.getOpenRideState()).toBe('active');
    for (const metres of [0, 10, 20, 30]) await go(metres);
    const stopped = await stopOffline();
    expect(stopped.finalized).toBe(false);
    expect(world().sessionCreates).toBe(0);
    expect(world().finalized.size).toBe(0);

    networkBack();
    await m.recoverGpsDataOnLaunch();
    const server = ids.knownServerId(await storage(), local)!;
    expect(server).toBeGreaterThan(0);
    expect(world().sessionCreates).toBe(1);
    expectOnlyServerNumbers(server, 4);
    expect(world().finalizeCalls).toEqual([server]);
    expect(m.getGpsSyncStatus().ridesWaitingForNumber).toBe(0);
    // Nothing stays of the start request: no second ride appears by the old intent.
    expect(world().sessionCreates).toBe(1);
  });

  test('the app and the phone restart before the network returns: nothing is lost, one ride', async () => {
    noNetwork();
    const local = await press();
    for (const metres of [0, 10, 20]) await go(metres);
    launch();
    // Known by its number of the phone before anything is recovered: the warning at sign-out asks for it.
    expect(m.getOpenRideId()).toBe(local);
    await m.recoverGpsDataOnLaunch();
    expect(m.getOpenRideId()).toBe(local);
    expect(m.getOpenRideState()).toBe('active');
    expect(world().sessionCreates).toBe(0);
    for (const metres of [30, 40]) await go(metres);
    await stopOffline();
    launch();
    networkBack();
    await m.recoverGpsDataOnLaunch();
    const server = ids.knownServerId(await storage(), local)!;
    expect(world().sessionCreates).toBe(1);
    // A restart of the process numbers the points after it from its own base, as for any ride.
    const sent = world().batches;
    expect(sent.every((b) => b.activityId === server && b.pointActivityIds.every((id) => id === server))).toBe(true);
    const seqs = allSeqs(server);
    expect(seqs).toHaveLength(5);
    expect(new Set(seqs).size).toBe(5);
    expect(world().finalizeCalls).toEqual([server]);
  });

  test('the server ends the ride and its answer is lost: not told as sent, and the next try ends the same ride', async () => {
    noNetwork();
    await press();
    for (const metres of [0, 10, 20]) await go(metres);
    networkBack();
    world().onAnswer = (what) => {
      if (what === 'end') throw new Error('no answer');
    };
    const stopped = await svc.stopRideSession(OWNER);
    const sent = (await stopped.sending) ?? stopped;
    expect([stopped.finalized, sent.finalized]).toEqual([false, false]);
    expect(world().finalized.size).toBe(1);
    expect(m.hasRideWaitingToBeSent(OWNER)).toBe(true);

    launch();
    now += 60_000;
    world().onAnswer = null;
    await m.recoverGpsDataOnLaunch();
    expect(m.hasRideWaitingToBeSent(OWNER)).toBe(false);
    const { finalizeCalls, finalizeEnds, finalized, idPerStartTime } = world();
    expect(finalizeCalls.length).toBeGreaterThan(1);
    expect([new Set(finalizeCalls).size, new Set(finalizeEnds).size, finalized.size, idPerStartTime!.size]).toEqual([1, 1, 1, 1]);
    expectOnlyServerNumbers(finalizeCalls[0]!, 3);
  });

  test('two rides in a row without a network are two rides on the server', async () => {
    noNetwork();
    const first = await press();
    for (const metres of [0, 10]) await go(metres);
    await stopOffline();
    now += 5000;
    const second = await press();
    expect(second).not.toBe(first);
    for (const metres of [100, 110, 120]) await go(metres);
    await stopOffline();
    networkBack();
    await m.recoverGpsDataOnLaunch();
    const s = await storage();
    const a = ids.knownServerId(s, first)!;
    const b = ids.knownServerId(s, second)!;
    expect(a).not.toBe(b);
    expect(world().sessionCreates).toBe(2);
    expect(allSeqs(a)).toEqual([1, 2]);
    expect(allSeqs(b)).toEqual([1, 2, 3]);
    expect(new Set(world().finalizeCalls)).toEqual(new Set([a, b]));
  });

  test('a ride without any point (#662) is numbered once; the finish is asked of the server as for any ride', async () => {
    noNetwork();
    const local = await press();
    await stopOffline();
    networkBack();
    await m.recoverGpsDataOnLaunch();
    const server = ids.knownServerId(await storage(), local)!;
    expect(server).toBeGreaterThan(0);
    expect(world().sessionCreates).toBe(1);
    // The fake server refuses to finish a ride of no points (409), as the real one does for an online
    // ride; that is the business of #662. What matters here: the ride is the server's one, never a second.
    expect(world().finalizeCalls.every((id) => id === server)).toBe(true);
    await m.recoverGpsDataOnLaunch();
    expect(world().sessionCreates).toBe(1);
  });

  test('another account signs in meanwhile: it sends nothing of the first; the first account gets everything back', async () => {
    noNetwork();
    const local = await press();
    for (const metres of [0, 10, 20]) await go(metres);
    await stopOffline();
    networkBack();
    launch(2);
    await m.recoverGpsDataOnLaunch();
    expect(world().sessionCreates).toBe(0);
    expect(world().batches).toEqual([]);
    launch(OWNER);
    await m.recoverGpsDataOnLaunch();
    const server = ids.knownServerId(await storage(), local)!;
    expectOnlyServerNumbers(server, 3);
    expect(world().finalizeCalls).toEqual([server]);
  });

  test('the background delivery (WorkManager) numbers and sends the ride', async () => {
    noNetwork();
    const local = await press();
    for (const metres of [0, 10, 20]) await go(metres);
    await stopOffline();
    launch();
    networkBack();
    await m.deliverWaitingRides();
    const server = ids.knownServerId(await storage(), local)!;
    expect(server).toBeGreaterThan(0);
    expectOnlyServerNumbers(server, 3);
    expect(world().finalizeCalls).toEqual([server]);
  });

  test('the server refusing the start is a refusal: no ride on the phone', async () => {
    world().onSessionCreate = () => {
      throw new NetworkAppError('refused', { status: 400 });
    };
    await expect(press()).rejects.toThrow();
    expect(m.getOpenRideState()).toBeNull();
    expect(ids.localRideOf(await storage(), -1)).toBeUndefined();
    expect(m.getGpsSyncStatus().ridesWaitingForNumber).toBe(0);
  });

  test('a server that does not answer (5xx) starts the ride on the phone as well', async () => {
    world().onSessionCreate = () => {
      throw new NetworkAppError('down', { status: 503 });
    };
    expect(await press()).toBeLessThan(0);
  });

  test('nobody signed in, or another account than the one that pressed START: no ride on the phone', async () => {
    noNetwork();
    owners.setActiveGpsOwner(null);
    await expect(press(null)).rejects.toThrow();
    owners.setActiveGpsOwner(2);
    await expect(press(OWNER)).rejects.toThrow();
    expect(m.getOpenRideState()).toBeNull();
  });

  test('the account changes while the start is being put on the phone: no ride, nothing queued for the next account', async () => {
    noNetwork();
    const real = await storage();
    const original = real.delete.bind(real);
    jest.spyOn(real, 'delete').mockImplementation(((key: string) => {
      if (key.startsWith('pending_session')) owners.setActiveGpsOwner(2);
      original(key);
    }) as typeof real.delete);
    await expect(press()).rejects.toThrow('Signed-in account changed');
    expect(m.getOpenRideState()).toBeNull();
    expect(world().mem.get('pending_finalizations')).toBeUndefined();
    expect(world().mem.get('pending_finalization')).toBeUndefined();
    // The row written a moment before is gone too: nothing counts as waiting for a number.
    expect(JSON.parse(world().mem.get('ride_server_ids') ?? '{}')).toEqual({});
  });

  test('an account that is only the last one signed in (not confirmed by the server) may start, and is not claimed', async () => {
    noNetwork();
    owners.lockGpsOwner();
    owners.setOfflineGpsOwner(OWNER);
    const local = await press();
    expect(local).toBeLessThan(0);
    for (const metres of [0, 10]) await go(metres);
    await stopOffline();
    expect(world().sessionCreates).toBe(0);
    expect(world().batches).toEqual([]);
    networkBack();
    owners.setActiveGpsOwner(OWNER);
    await m.recoverGpsDataOnLaunch();
    const server = ids.knownServerId(await storage(), local)!;
    expectOnlyServerNumbers(server, 2);
  });

  test('a table that cannot be written does not stop the start: it fails as it did before', async () => {
    noNetwork();
    const real = await storage();
    const original = real.set.bind(real);
    jest.spyOn(real, 'set').mockImplementation(((key: string, value: string) => {
      if (key === 'ride_server_ids') throw new Error('disk full');
      original(key, value);
    }) as typeof real.set);
    // Not said as "needs the internet": the phone could not keep the ride.
    await expect(press()).rejects.toThrow('could not be saved on the phone');
    expect(m.getOpenRideState()).toBeNull();
  });

  test('a START the server saved but answered without a number: the next START without a network is that very ride (W1)', async () => {
    const starts: string[] = [];
    world().sessionAnswer = (body) => {
      starts.push(String(body.start_time));
      return starts.length === 1 ? ({} as { id: number }) : { id: 6001, start_time: body.start_time };
    };
    await expect(press()).rejects.toThrow();
    expect(starts).toHaveLength(1);
    now += 5000;
    noNetwork();
    const local = await press();
    expect(local).toBeLessThan(0);
    // Not a new ride with a new time: the one the server may already have.
    expect(ids.localRideOf(await storage(), local)?.start_time).toBe(starts[0]);
    for (const metres of [0, 10]) await go(metres);
    await stopOffline();
    networkBack();
    await m.recoverGpsDataOnLaunch();
    expect(new Set(starts)).toEqual(new Set([starts[0]]));
    expect(ids.knownServerId(await storage(), local)).toBe(6001);
  });

  test('an old START that got no answer is not the ride of a new press (W1 age)', async () => {
    const s = await storage();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { savePendingSession } = require('../../src/services/gpsSyncStorage');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { sameRideStart } = require('../../src/services/sessionDurability');
    const request = { type: 'BIKE', start_time: new Date().toISOString(), owner_user_id: OWNER };
    const old = new Date(new Date().getTime() - 7 * 60 * 60 * 1000).toISOString();
    savePendingSession(s, { type: 'BIKE', start_time: old, created_at: 0, attempts: 0, owner_user_id: OWNER });
    expect(await sameRideStart(request)).toBeNull();
    // The old intent is gone: a START with a network does not reuse its date either.
    expect(world().mem.get('pending_sessions')).toBeUndefined();
    const recent = new Date(new Date().getTime() - 60 * 1000).toISOString();
    savePendingSession(s, { type: 'BIKE', start_time: recent, created_at: 0, attempts: 0, owner_user_id: OWNER });
    expect((await sameRideStart(request))?.start_time).toBe(recent);
  });

  test('an old START that got no answer: the next START with a network gets a new date (W1 age)', async () => {
    const s = await storage();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { savePendingSession } = require('../../src/services/gpsSyncStorage');
    const old = new Date(new Date().getTime() - 7 * 60 * 60 * 1000).toISOString();
    savePendingSession(s, { type: 'BIKE', start_time: old, created_at: 0, attempts: 0, owner_user_id: OWNER });
    const starts: string[] = [];
    world().sessionAnswer = (body) => {
      starts.push(String(body.start_time));
      return { id: 6002, start_time: body.start_time };
    };
    await press();
    expect(starts).toHaveLength(1);
    expect(starts[0]).not.toBe(old);
  });

  test('a ride that did not begin leaves no row that counts as waiting (D1)', async () => {
    noNetwork();
    jest.spyOn(m.GpsSyncManager.prototype, 'startTracking').mockRejectedValue(new Error('GPS did not start'));
    await expect(press()).rejects.toThrow('GPS did not start');
    const s = await storage();
    expect(m.getGpsSyncStatus().ridesWaitingForNumber).toBe(0);
    expect(JSON.parse(world().mem.get('ride_server_ids') ?? '{}')).toEqual({});
    // A row with nothing behind it (the process died after it was written) is not counted either.
    ids.registerLocalRide(s, { owner: OWNER, type: 'BIKE', start_time: new Date(now).toISOString() });
    expect(m.getGpsSyncStatus().ridesWaitingForNumber).toBe(0);
  });

  test('GPS refuses to start after a ride of the phone was made: no waiting end, no state, no row, no empty ride later (U1)', async () => {
    noNetwork();
    world().locationStartFails = true;
    await expect(press()).rejects.toThrow('app in the background');
    world().locationStartFails = false;
    const s = await storage();
    expect(JSON.parse(world().mem.get('ride_server_ids') ?? '{}')).toEqual({});
    expect(m.getGpsSyncStatus().ridesWaitingForNumber).toBe(0);
    expect(JSON.parse(s.getString('pending_finalizations') ?? '[]')).toEqual([]);
    expect(m.getOpenRideState()).toBeNull();
    expect(s.getString('tracking_state')).toBeUndefined();
    networkBack();
    await m.recoverGpsDataOnLaunch();
    expect(world().sessionCreates).toBe(0);
  });

  const nothingOnServer = async () => {
    expect(world().sessionCreates).toBe(0);
    expect(world().finalizeCalls).toEqual([]);
    expect(JSON.parse(world().mem.get('ride_server_ids') ?? '{}')).toEqual({});
    expect(JSON.parse((await storage()).getString('pending_finalizations') ?? '[]')).toEqual([]);
    await m.recoverGpsDataOnLaunch();
    expect(world().sessionCreates).toBe(0);
    expect(world().finalizeCalls).toEqual([]);
  };

  test('the network is back when GPS fails to start: no empty ride is made on the server (U1 B1)', async () => {
    world().onSessionCreate = (n) => {
      if (n === 1) throw new NetworkAppError('Brak połączenia');
    };
    world().locationStartFails = true;
    await expect(press()).rejects.toThrow('app in the background');
    world().locationStartFails = false;
    await nothingOnServer();
  });

  test('the network is back when the permission is refused at start: no empty ride on the server (U1 B1)', async () => {
    world().onSessionCreate = (n) => {
      if (n === 1) {
        world().backgroundDenied = true;
        throw new NetworkAppError('Brak połączenia');
      }
    };
    await expect(press()).rejects.toThrow();
    world().backgroundDenied = false;
    await nothingOnServer();
  });

  test('the app dies after the start was cut short: the sweep at launch removes the row and the waiting end (U1 C, N1)', async () => {
    const s = await storage();
    const id = ids.registerLocalRide(s, { owner: OWNER, type: 'BIKE', start_time: new Date(now).toISOString() })!;
    // What an older build left: an end with nothing recorded, no recording state.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('../../src/services/gpsSyncStorage').savePendingFinalization(s, {
      activity_id: id,
      distance_m: 0,
      attempts: 0,
      owner_user_id: OWNER,
    });
    launch();
    await m.recoverGpsDataOnLaunch();
    await nothingOnServer();
    expect(m.getGpsSyncStatus().ridesWaitingForNumber).toBe(0);
  });

  test('the network returns and the account is confirmed while START is still being put on the phone: the ride is not swept (U1 live)', async () => {
    let release!: () => void;
    // The first question about the permissions is answered before the server is asked; the second
    // (in startTracking, after the ride of the phone has its row) waits.
    world().onSessionCreate = () => {
      world().permissionGate = new Promise<void>((resolve) => (release = resolve));
      throw new NetworkAppError('Brak połączenia');
    };
    const starting = press();
    // START has its row and waits for the phone to start the GPS.
    for (let i = 0; i < 40; i += 1) await new Promise<void>((resolve) => setImmediate(resolve));
    expect(Object.keys(JSON.parse(world().mem.get('ride_server_ids') ?? '{}'))).toHaveLength(1);
    networkBack();
    await m.recoverGpsDataOnLaunch();
    expect(Object.keys(JSON.parse(world().mem.get('ride_server_ids') ?? '{}'))).toHaveLength(1);
    world().permissionGate = null;
    release();
    const local = await starting;
    expect(local).toBeLessThan(0);
    expect(m.getOpenRideState()).toBe('active');
    for (const metres of [0, 10]) await go(metres);
    await stopOffline();
    networkBack();
    await m.recoverGpsDataOnLaunch();
    expect(ids.knownServerId(await storage(), local)).toBeGreaterThan(0);
    expect(m.getGpsSyncStatus().ridesWaitingForNumber).toBe(0);
  });

  test('the sweep leaves a row registered by this run, and a ride that is recording or paused (N2)', async () => {
    const s = await storage();
    const here = ids.registerLocalRide(s, { owner: OWNER, type: 'BIKE', start_time: new Date(now).toISOString() })!;
    await m.recoverGpsDataOnLaunch();
    expect(ids.localRideOf(s, here)).toBeDefined();
    // Rows of an earlier run: one for a ride that is recording, one paused, one with nothing.
    const table = JSON.parse(world().mem.get('ride_server_ids')!);
    const base = { owner: OWNER, type: 'BIKE', start_time: new Date(now).toISOString(), attempts: 0 };
    table['-5001'] = { ...base };
    table['-5002'] = { ...base };
    s.set('ride_server_ids', JSON.stringify(table));
    for (const state of [{ isTracking: true, activityId: -5001 }, { isTracking: false, isPaused: true, activityId: -5001 }]) {
      s.set('tracking_state', JSON.stringify({ ...state, userId: OWNER }));
      launch();
      await m.recoverGpsDataOnLaunch();
      expect(ids.localRideOf(await storage(), -5001)).toBeDefined();
    }
    // Nothing recording: the row of the other number goes.
    expect(ids.localRideOf(await storage(), -5002)).toBeUndefined();
  });

  test('a failure of the storage while a start is cleaned up does not hide the error of the start (N4)', async () => {
    noNetwork();
    world().locationStartFails = true;
    let broken = false;
    const start = m.GpsSyncManager.prototype.startTracking;
    jest.spyOn(m.GpsSyncManager.prototype, 'startTracking').mockImplementation(async function (this: unknown, ...args) {
      try {
        return await start.apply(this as never, args as never);
      } catch (error) {
        broken = true;
        throw error;
      }
    });
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const enc = require('../../src/services/gpsEncryptedStorage');
    const real = enc.initializeGpsStorage;
    jest.spyOn(enc, 'initializeGpsStorage').mockImplementation(async () => {
      if (broken) throw new Error('storage gone');
      return real();
    });
    await expect(press()).rejects.toThrow('app in the background');
  });

  test('a row of an earlier run is left alone while a ride action is running, and swept after it (isRideActionRunning)', async () => {
    const s = await storage();
    // A row this run did not register (as a dead process leaves it): written to the table directly.
    s.set(
      'ride_server_ids',
      JSON.stringify({ '-7001': { owner: OWNER, type: 'BIKE', start_time: new Date(now).toISOString(), attempts: 0 } }),
    );
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { asRideAction } = require('../../src/services/rideActions');
    await asRideAction(async () => {
      await m.recoverGpsDataOnLaunch();
    });
    expect(ids.localRideOf(s, -7001)).toBeDefined();
    await m.recoverGpsDataOnLaunch();
    expect(ids.localRideOf(s, -7001)).toBeUndefined();
  });

  test('the sweep at launch leaves a ride that was stopped without a point (#662)', async () => {
    noNetwork();
    const local = await press();
    await stopOffline();
    launch();
    await m.recoverGpsDataOnLaunch();
    expect(ids.localRideOf(await storage(), local)).toBeDefined();
    networkBack();
    await m.recoverGpsDataOnLaunch();
    expect(world().sessionCreates).toBe(1);
  });

  test('a ride that has a number from the server is closed, not forgotten (U1 B1)', async () => {
    const s = await storage();
    const id = ids.registerLocalRide(s, { owner: OWNER, type: 'BIKE', start_time: new Date(now).toISOString() })!;
    const table = JSON.parse(world().mem.get('ride_server_ids')!);
    table[String(id)].serverId = 777;
    s.set('ride_server_ids', JSON.stringify(table));
    m.discardUnstartedLocalRide(s, id);
    expect(ids.knownServerId(s, id)).toBe(777);
    expect(JSON.parse(s.getString('pending_finalizations') ?? '[]')).toHaveLength(1);
  });

  test.each(['buffer', 'outbox'])(
    'a ride of the phone that has a point (%s) is never discarded: its end is queued and nothing is removed (U1)',
    async (where) => {
      const s = await storage();
      const id = ids.registerLocalRide(s, { owner: OWNER, type: 'BIKE', start_time: new Date(now).toISOString() })!;
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const store = require('../../src/services/gpsSyncStorage');
      const point = {
        device_id: 'dev', user_id: OWNER, activity_id: id, lat: 52, lon: 21, altitude_m: 100,
        speed_ms: 5, accuracy_m: 5, timestamp: now, seq: 1,
      };
      if (where === 'buffer') store.appendToBuffer(s, point);
      else {
        store.saveOutbox(s, [
          { client_batch_id: 'b1', points: [point], created_at: now, attempts: 0, state: 'pending', activity_id: id },
        ]);
      }
      // The ride has a recording state, as one that began has.
      s.set('tracking_state', JSON.stringify({ isTracking: false, activityId: id, userId: OWNER }));
      m.queueUnrecordedRide(s, id, OWNER);
      expect(JSON.parse(s.getString('pending_finalizations') ?? '[]')).toHaveLength(1);
      m.discardUnstartedLocalRide(s, id);
      expect(ids.localRideOf(s, id)).toBeDefined();
      expect(JSON.parse(s.getString('pending_finalizations') ?? '[]')).toHaveLength(1);
      expect(JSON.parse(s.getString('tracking_state') ?? 'null')?.activityId).toBe(id);
    },
  );

  test('the age limit of a START: just inside 6 h and a clock that was set back keep it (N3)', async () => {
    const s = await storage();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { savePendingSession } = require('../../src/services/gpsSyncStorage');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { sameRideStart } = require('../../src/services/sessionDurability');
    const request = { type: 'BIKE', start_time: new Date().toISOString(), owner_user_id: OWNER };
    for (const ms of [6 * 3600_000 - 5000, -3600_000]) {
      const start = new Date(new Date().getTime() - ms).toISOString();
      savePendingSession(s, { type: 'BIKE', start_time: start, created_at: 0, attempts: 0, owner_user_id: OWNER });
      expect((await sameRideStart(request))?.start_time).toBe(start);
    }
    // A clock set back by more than 6 h is the same: the start is in the future, and kept.
    const future = new Date(new Date().getTime() + 7 * 3600_000).toISOString();
    savePendingSession(s, { type: 'BIKE', start_time: future, created_at: 0, attempts: 0, owner_user_id: OWNER });
    expect((await sameRideStart(request))?.start_time).toBe(future);
    // Just over 6 h: dropped.
    const over = new Date(new Date().getTime() - (6 * 3600_000 + 5000)).toISOString();
    savePendingSession(s, { type: 'BIKE', start_time: over, created_at: 0, attempts: 0, owner_user_id: OWNER });
    expect(await sameRideStart(request)).toBeNull();
  });

  test('a START the server refused, then another kind of ride: the second is not held by the first (D2)', async () => {
    world().onSessionCreate = () => {
      throw new NetworkAppError('refused', { status: 400 });
    };
    await expect(press()).rejects.toThrow();
    world().onSessionCreate = null;
    now += 2000;
    const id = await svc.startRideSession({ type: 'RUN', userId: OWNER });
    expect(id).toBeGreaterThan(0);
    expect(m.getOpenRideState()).toBe('active');
  });

  test('the account changes and comes back while the server is asked: no ride on the phone, no row (M1)', async () => {
    world().onSessionCreate = () => {
      owners.setActiveGpsOwner(2);
      owners.setActiveGpsOwner(OWNER);
      throw new NetworkAppError('Brak połączenia');
    };
    await expect(press()).rejects.toThrow('Signed-in account changed');
    expect(m.getOpenRideState()).toBeNull();
    expect(JSON.parse(world().mem.get('ride_server_ids') ?? '{}')).toEqual({});
    // The intent stays: the next START without a network is still the same ride (W1).
    expect(world().mem.get('pending_sessions')).toBeDefined();
  });

  test('sign-out and another account signing in while the request fails: nothing starts for either (U4)', async () => {
    world().onSessionCreate = () => {
      owners.setActiveGpsOwner(null);
      owners.setActiveGpsOwner(2);
      throw new NetworkAppError('Brak połączenia');
    };
    await expect(press()).rejects.toThrow('Signed-in account changed');
    expect(m.getOpenRideState()).toBeNull();
    expect(JSON.parse(world().mem.get('ride_server_ids') ?? '{}')).toEqual({});
    expect(world().mem.get('pending_finalizations')).toBeUndefined();
  });

  test('only the intent of that very start is dropped (M5)', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const durability = require('../../src/services/sessionDurability') as typeof import('../../src/services/sessionDurability');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const gps = require('../../src/services/gpsSyncStorage') as typeof import('../../src/services/gpsSyncStorage');
    const s = await storage();
    gps.savePendingSession(s, { type: 'BIKE', start_time: '2026-12-22T10:00:00.000Z', owner_user_id: OWNER, created_at: 1, attempts: 0 });
    await durability.dropStartIntent(OWNER, '2026-12-22T11:00:00.000Z');
    expect(gps.loadPendingSession(s, OWNER)).not.toBeNull();
    await durability.dropStartIntent(OWNER, '2026-12-22T10:00:00.000Z');
    expect(gps.loadPendingSession(s, OWNER)).toBeNull();
  });
});

describe('the id of the request that makes the ride (#806)', () => {
  /** The ids of all requests so far; `undefined`: one without. */
  const sentIds = () => world().sessionBodies.map((body) => body.client_request_id);
  /** The server makes the ride, and its answer is lost. */
  const lostAnswer = () => {
    world().onSessionCreate = () => {
      const { client_request_id, start_time } = world().sessionBodies.at(-1)!;
      world().idPerStartTime!.set(client_request_id ?? start_time!, world().nextSessionId + world().idPerStartTime!.size);
      throw new NetworkAppError('Brak połączenia');
    };
  };

  test('a lost answer, a restart and more tries: the same id each time, and one ride', async () => {
    lostAnswer();
    const local = await press();
    expect(ids.isLocalRideId(local)).toBe(true);
    for (const metres of [0, 10, 20]) await go(metres);
    noNetwork();
    await stopOffline();
    launch();
    await m.recoverGpsDataOnLaunch();
    launch();
    networkBack();
    await m.recoverGpsDataOnLaunch();
    expect(sentIds().length).toBeGreaterThan(1);
    expect(sentIds()[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Set(sentIds()).size).toBe(1);
    expect(world().idPerStartTime!.size).toBe(1);
    expectOnlyServerNumbers(ids.knownServerId(await storage(), local)!, 3);
  });

  test('START fails, the app is closed and START is pressed again: the same id; the ride after it has another', async () => {
    world().onSessionCreate = () => {
      throw new Error('killed');
    };
    await expect(press()).rejects.toThrow();
    launch();
    networkBack();
    const first = await press();
    expect(new Set(sentIds()).size).toBe(1);
    await go(0);
    await stopOffline();
    now += 60_000;
    expect(await press()).not.toBe(first);
    expect(sentIds().at(-1)).toMatch(/^[0-9a-f-]{36}$/);
    expect(new Set(sentIds()).size).toBe(2);
  });

  // The server made it under its start time. An id added now would make a second ride.
  test.each([
    ['with a network', false],
    ['without a network', true],
  ])('a START of an older version that got no answer, pressed again %s: no id is added', async (_how, isOffline) => {
    const started = new Date().toISOString();
    const { savePendingSession } = require('../../src/services/gpsSyncStorage');
    savePendingSession(await storage(), { type: 'BIKE', start_time: started, created_at: now, attempts: 1, owner_user_id: OWNER });
    world().idPerStartTime!.set(started, 7001);
    if (isOffline) noNetwork();
    const id = await press();
    await go(0);
    await go(10);
    if (isOffline) {
      await stopOffline();
      launch();
      networkBack();
      await m.recoverGpsDataOnLaunch();
    }
    expect(ids.knownServerId(await storage(), id)).toBe(7001);
    expect(sentIds().length).toBeGreaterThan(0);
    expect(sentIds().every((sent) => sent === undefined)).toBe(true);
    expect(world().sessionBodies.every((body) => body.start_time === started)).toBe(true);
    expect(world().idPerStartTime!.size).toBe(1);
  });

  test('the app is updated in the middle of a ride without a number: its request stays without an id', async () => {
    noNetwork();
    const local = await press();
    await go(0);
    // As an older version stored it.
    const s = await storage();
    const table = JSON.parse(s.getString('ride_server_ids')!);
    delete table[String(local)].client_request_id;
    s.set('ride_server_ids', JSON.stringify(table));
    const started = table[String(local)].start_time as string;
    world().idPerStartTime!.set(started, 7001);
    world().sessionBodies = [];
    launch();
    await go(10);
    await stopOffline();
    networkBack();
    await m.recoverGpsDataOnLaunch();
    expect(ids.knownServerId(await storage(), local)).toBe(7001);
    expect(sentIds().length).toBeGreaterThan(0);
    expect(sentIds().every((sent) => sent === undefined)).toBe(true);
    expect(world().idPerStartTime!.size).toBe(1);
  });

  test.each([[undefined], ['11111111-1111-4111-8111-111111111111']])(
    'points recorded before START was answered are sent for the request as it was stored: id %s',
    async (id) => {
      const started = new Date().toISOString();
      const { savePendingSession } = require('../../src/services/gpsSyncStorage');
      const s = await storage();
      savePendingSession(s, { type: 'BIKE', start_time: started, created_at: now, attempts: 1, owner_user_id: OWNER, client_request_id: id });
      s.set('gps_buffer', JSON.stringify([{ device_id: 'd', user_id: OWNER, activity_id: null, lat: 52, lon: 21, altitude_m: 1, speed_ms: 5, accuracy_m: 5, timestamp: now / 1000, seq: 1 }]));
      await m.retryPendingSessionCreate();
      expect(world().sessionBodies).toEqual([{ type: 'BIKE', start_time: started, ...(id && { client_request_id: id }) }]);
    },
  );
});
