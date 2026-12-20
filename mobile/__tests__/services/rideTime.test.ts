/* eslint-env jest */
/**
 * The server gets the ride time of the ride screen, without the pauses (#617): the same
 * one as in the summary, whoever ends the ride and whenever it is sent. GPS code is real.
 */
import { resetWorld, world } from './support/gpsWorld';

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

jest.setTimeout(30_000);

const RIDE = 901;
const START = Date.UTC(2026, 5, 1, 12);
const MINUTE = 60_000;
let m: typeof import('../../src/services/GpsSyncManager');
let mgr: InstanceType<typeof m.GpsSyncManager>;
let metres = 0;

function launch(): void {
  m?.stopGpsBackgroundSync();
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  m = require('../../src/services/GpsSyncManager');
  m.setActiveGpsOwner(1);
  mgr = new m.GpsSyncManager('dev', 1);
}
const pass = (minutes: number) => jest.setSystemTime(Date.now() + minutes * MINUTE);
/** Four points in a minute. */
async function ride(): Promise<void> {
  for (let i = 0; i < 4; i += 1) {
    jest.setSystemTime(Date.now() + 15_000);
    metres += 75;
    const coords = { latitude: 52 + metres / 111_195, longitude: 21, altitude: 100, speed: 5, accuracy: 5 };
    await world().taskHandler!({ data: { locations: [{ coords, timestamp: Date.now() }] } });
  }
}
const waiting = () =>
  JSON.parse(world().mem.get('pending_finalizations') ?? '[]') as { end_time: string; ride_seconds?: number }[];
/** What reached the server: minutes from the start to the end, and the ride time. */
const sent = () => {
  const { endTime, rideSeconds } = world().finalized.get(RIDE)!;
  return [(Date.parse(endTime!) - START) / MINUTE, rideSeconds];
};

beforeEach(async () => {
  jest.useFakeTimers({ now: START, doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'clearTimeout', 'clearInterval', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance'] });
  resetWorld();
  world().serverOwners.set(RIDE, 1);
  metres = 0;
  launch();
  await mgr.startTracking(RIDE);
  await ride();
});
afterEach(() => {
  m.stopGpsBackgroundSync();
  jest.useRealTimers();
});

test('a ride without a pause: the whole time', async () => {
  expect(await mgr.stopTracking()).toMatchObject({ finalized: true, rideSeconds: 60 });
  expect(sent()).toEqual([1, 60]);
});

test('two pauses, the second still on at STOP: neither counts', async () => {
  await mgr.pauseTracking();
  pass(20);
  await mgr.resumeTracking();
  await ride();
  await mgr.pauseTracking();
  pass(10);
  expect(await mgr.stopTracking()).toMatchObject({ finalized: true, rideSeconds: 120 });
  expect(sent()).toEqual([32, 120]);
});

test('sent much later, after a restart: the time of the STOP', async () => {
  await mgr.pauseTracking();
  pass(20);
  await mgr.resumeTracking();
  await ride();
  world().online = false;
  expect(await mgr.stopTracking()).toMatchObject({ finalized: false, rideSeconds: 120 });
  pass(600);
  world().online = true;
  launch();
  // STOP once more, as after a restart that found it.
  await mgr.stopTracking();
  await m.recoverGpsDataOnLaunch();
  expect(sent()).toEqual([22, 120]);
});

test('a paused ride ended by the next START, or after a crash, ends with the pause', async () => {
  await mgr.pauseTracking();
  pass(20);
  const disk = new Map(world().mem);
  world().online = false;
  await mgr.startTracking(902);
  expect(waiting()).toMatchObject([{ end_time: new Date(START + MINUTE).toISOString(), ride_seconds: 60 }]);
  m.stopGpsBackgroundSync();
  world().mem = disk;
  launch();
  await m.endOpenRideOnPhone();
  expect(waiting()).toMatchObject([{ end_time: new Date(START + MINUTE).toISOString(), ride_seconds: 60 }]);
});

test('a STOP recorded by an older version has no ride time, and none is made up', async () => {
  world().online = false;
  await mgr.stopTracking();
  world().mem.set('pending_finalizations', JSON.stringify(waiting().map(({ ride_seconds: _none, ...old }) => old)));
  world().online = true;
  launch();
  await m.recoverGpsDataOnLaunch();
  expect(sent()).toEqual([1, undefined]);
});
