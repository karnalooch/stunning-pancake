/* eslint-env jest */
/* eslint-disable @typescript-eslint/no-require-imports -- a new run of JS loads the modules anew */
/**
 * Android numbers the deliveries of positions (#973). A number that is missing, or a new process,
 * means that a part of the ride may be lost: the way over it is told apart and marked, however
 * short, and not added as if it were recorded. The GPS code is real; all places are made up.
 */
import { resetWorld, world } from './support/gpsWorld';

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

jest.setTimeout(30_000);

const RIDE = 901;
let now = 1_700_000_000_000;
let m: typeof import('../../src/services/GpsSyncManager');
let ride: InstanceType<typeof m.GpsSyncManager>;

/** A new run of JS over the same store, in the same process or in another one. */
function startJs(): void {
  m?.stopGpsBackgroundSync();
  jest.resetModules();
  world().taskHandler = null;
  m = require('../../src/services/GpsSyncManager');
  m.setActiveGpsOwner(1);
  ride = new m.GpsSyncManager('dev', 1);
}

/** 5 s later delivery `number` says: `metres` north of the start. */
async function go(number: number | undefined, metres: number, { seconds = 5, accuracy = 5 } = {}): Promise<void> {
  now += seconds * 1_000;
  const coords = { latitude: 52 + (metres / 6371e3) * (180 / Math.PI), longitude: 21, altitude: 100, speed: 5, accuracy };
  await world().taskHandler!({ data: { locations: [{ coords, timestamp: now }], delivery: number } });
}
const stored = (key: string) => JSON.parse(world().mem.get(key) ?? 'null');
/** The places of the points; one that begins a new stretch of the route has a `!`. */
const route = () =>
  ((stored('gps_buffer') ?? []) as { lat: number; segment_break?: boolean }[]).map(
    (p) => `${p.segment_break ? '!' : ''}${Math.round(((p.lat - 52) * Math.PI * 6371e3) / 180) || 0}`,
  );
const way = () => {
  const { distanceM, unrecordedM, unrecordedS } = stored('current_stats');
  return [Math.round(distanceM), Math.round(unrecordedM ?? 0), Math.round(unrecordedS ?? 0)];
};

beforeAll(() => startJs(), 120_000); // the first load of the app code is slow
beforeEach(async () => {
  resetWorld();
  world().online = false;
  world().serverOwners.set(RIDE, 1);
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.spyOn(performance, 'now').mockImplementation(() => now);
  for (const how of ['error', 'warn', 'info'] as const) jest.spyOn(console, how).mockImplementation(() => undefined);
  startJs();
  await ride.startTracking(RIDE);
  m.stopGpsBackgroundSync();
  await go(1_000, 0);
  await go(1_001, 25);
});
afterEach(() => jest.restoreAllMocks());

test('one delivery after another: nothing is lost, also over a reload of JS in the same process', async () => {
  startJs();
  await go(1_002, 50);
  // The same one once more.
  await go(1_002, 75);
  expect(route()).toEqual(['0', '25', '50', '75']);
  expect(way()).toEqual([75, 0, 0]);
});

test('a lost delivery: a way far below the 90 s of a gap is marked and not counted, once', async () => {
  await go(1_003, 75, { seconds: 10 });
  await go(1_004, 100);
  expect(route()).toEqual(['0', '25', '!75', '100']);
  expect(way()).toEqual([50, 50, 10]);
});

test('a delivery that could not be stored is a lost one', async () => {
  world().onWrite = (key) => {
    if (key === 'gps_buffer') throw new Error('full');
  };
  await go(1_002, 50).catch(() => undefined);
  world().onWrite = null;
  await go(1_003, 75);
  expect(route()).toEqual(['0', '25', '!75']);
  expect(way()).toEqual([25, 50, 10]);
});

test.each([['far above', 9_000_000], ['below, after a clock set back', 7]])(
  'a new process, whose numbers begin %s: nobody knows, so it is marked',
  async (_name, first) => {
    startJs();
    await go(first, 50);
    await go(first + 1, 75);
    expect(route()).toEqual(['0', '25', '!50', '75']);
    expect(way()).toEqual([50, 25, 5]);
  },
);

test('a ride that goes on from a version without the numbers is marked once', async () => {
  world().mem.delete('gps_last_delivery');
  await go(1_002, 50);
  await go(1_003, 75);
  expect(route()).toEqual(['0', '25', '!50', '75']);
});

test('the loss waits for a position good enough, also over the end of the process', async () => {
  await go(1_003, 60, { accuracy: 900 });
  startJs();
  await go(1_004, 75);
  expect(route()).toEqual(['0', '25', '!75']);
  expect(way()).toEqual([25, 50, 10]);
});

test('without a way there is nothing to tell apart', async () => {
  await go(1_005, 26);
  await go(1_006, 50);
  expect(route()).toEqual(['0', '25', '26', '50']);
  expect(way()[1]).toBe(0);
});

test('a loss after the position held after a gap is another one than the gap', async () => {
  await go(1_002, 600, { seconds: 120 });
  await go(1_004, 650, { seconds: 10 });
  await go(1_005, 675);
  expect(route()).toEqual(['0', '25', '!600', '!650', '675']);
  expect(way()).toEqual([50, 625, 130]);
});

test('a loss before the held position is not one after it', async () => {
  await go(1_004, 600, { seconds: 120 });
  await go(1_005, 625);
  expect(route()).toEqual(['0', '25', '!600', '625']);
  expect(way()).toEqual([50, 575, 120]);
});

test('a held position that is left out leaves the loss to the next one', async () => {
  await go(1_004, 3_000, { seconds: 120 });
  await go(1_005, 60);
  await go(1_006, 85);
  expect(route()).toEqual(['0', '25', '!60', '85']);
  expect(way()).toEqual([50, 35, 125]);
});

test('a pause and a new stretch: the numbers that pass meanwhile are no loss', async () => {
  await ride.pauseTracking();
  now += 60_000;
  await ride.resumeTracking();
  m.stopGpsBackgroundSync();
  await go(2_000, 25);
  await go(2_001, 50);
  expect(route()).toEqual(['0', '25', '!25', '50']);
  expect(way()).toEqual([50, 0, 0]);
});

test('a build that gives no numbers records as before', async () => {
  world().mem.delete('gps_last_delivery');
  await go(undefined, 50);
  expect(route()).toEqual(['0', '25', '50']);
  expect(world().mem.has('gps_last_delivery')).toBe(false);
});
