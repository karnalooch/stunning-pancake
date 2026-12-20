/* eslint-env jest */
/**
 * Numbers of the ride in the notification of the GPS service. The GPS code is
 * real, the native module is a fake: what it is told, when, and that recording
 * does not depend on it.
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

type Update = [task: string, startedAtMs: number, afterMs: number[], texts: string[], ageMs: number, show: boolean];
const mockUpdate = jest.fn((..._args: Update) => undefined);
const mockClear = jest.fn(() => void world().events.push('numbers:off'));
let mockModule: unknown;
jest.mock('expo', () => ({
  ...jest.requireActual('expo'),
  requireOptionalNativeModule: (name: string) =>
    name === 'RideNotification' ? mockModule : jest.requireActual('expo').requireOptionalNativeModule(name),
}));

jest.setTimeout(30_000);

const START = new Date(2026, 5, 1, 14, 30, 0).getTime();
let points = 0;
const fix = (speed: number | null = 5, hundredMetres = 1) => {
  points += hundredMetres;
  return {
    coords: { latitude: 52 + points * 0.0009, longitude: 21, altitude: 100, speed, accuracy: 5 },
    timestamp: Date.now(),
  };
};
const deliver = (...locations: unknown[]) => world().taskHandler!({ data: { locations } });
const wait = (seconds: number) => jest.setSystemTime(Date.now() + seconds * 1000);
const last = () => mockUpdate.mock.calls.at(-1)!;
const recorded = () => (JSON.parse(world().mem.get('gps_buffer') ?? '[]') as unknown[]).length;

let m: typeof import('../../src/services/GpsSyncManager');
let mgr: InstanceType<typeof m.GpsSyncManager>;
let setLocale: (locale: 'pl' | 'en') => void;
beforeEach(async () => {
  jest.useFakeTimers({ now: START, doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask', 'setTimeout'] });
  resetWorld();
  jest.resetModules();
  /* eslint-disable @typescript-eslint/no-require-imports */
  m = require('../../src/services/GpsSyncManager');
  setLocale = require('../../src/i18n/useI18n').useI18n.getState().setLocale;
  /* eslint-enable @typescript-eslint/no-require-imports */
  world().serverOwners.set(901, 1);
  jest.clearAllMocks();
  mockUpdate.mockImplementation(() => undefined);
  mockModule = { update: mockUpdate, clear: mockClear };
  points = 0;
  setLocale('pl');
  m.setActiveGpsOwner(1);
  mgr = new m.GpsSyncManager('dev', 1);
  await mgr.startTracking(901);
  world().mem.set('ride_wall_start_ms', String(START));
});
afterEach(async () => {
  await mgr.pauseTracking();
  m.stopGpsBackgroundSync();
  jest.useRealTimers();
});

test('a position gives the numbers now, and what to show when none follows', async () => {
  wait(60);
  await deliver(fix());
  wait(10);
  await deliver(fix(6.75));
  expect(last()).toEqual([
    'BACKGROUND_LOCATION_TASK',
    START,
    [0, 15_000, 60_000],
    ['0,1 km · 24,3 km/h', '0,1 km · — km/h', 'Brak nowych pozycji od 14:31 · 0,1 km'],
    0,
    true,
  ]);
  setLocale('en');
  wait(10);
  await deliver(fix(null));
  expect(last()[3]).toEqual(['0.2 km · — km/h', '0.2 km · — km/h', 'No new positions since 14:31 · 0.2 km']);
});

test('new numbers at most every 5 s; a position in between still counts as new', async () => {
  for (let i = 0; i < 8; i += 1) {
    await deliver(fix(5, 0.1));
    wait(2);
  }
  expect(mockUpdate.mock.calls.map((c) => c[5])).toEqual([true, false, false, true, false, false, true, false]);
});

test('several positions at once: only the newest is shown', async () => {
  const batch = [];
  for (let i = 0; i < 3; i += 1) {
    wait(10);
    batch.push(fix(i + 1));
  }
  await deliver(...batch);
  expect(mockUpdate).toHaveBeenCalledTimes(1);
  expect(last()[3][0]).toBe('0,2 km · 10,8 km/h');
});

/** A position taken `lateS` ago, on a phone whose clock is `aheadS` ahead of the GPS time. */
const taken = (lateS: number, aheadS = 0) => ({ ...fix(), timestamp: Date.now() - (lateS + aheadS) * 1000 });

test('the age counts from the GPS time of the position, not from its arrival', async () => {
  wait(60);
  await deliver(taken(0));
  wait(60);
  await deliver(taken(40));
  expect(last()[4]).toBe(40_000);
  expect(last()[3][2]).toContain('Brak nowych pozycji od 14:31');
  wait(60);
  await deliver(taken(1));
  expect(last()[4]).toBe(1_000);
});

test.each([-7200, -90, 90, 7200])('a phone clock wrong by %i s does not make positions old', async (aheadS) => {
  await deliver(taken(0, aheadS));
  if (aheadS > 10) {
    // It looks older than the start: the next one tells that it is the clock (#561).
    expect(mockUpdate).not.toHaveBeenCalled();
    wait(10);
    await deliver(taken(0, aheadS));
  }
  expect(last()[4]).toBeGreaterThanOrEqual(0);
  expect(last()[4]).toBeLessThanOrEqual(90_000);
  for (let i = 0; i < 3; i += 1) {
    wait(10);
    await deliver(taken(0, aheadS));
    expect(last()[4]).toBe(0);
  }
  wait(30);
  await deliver(taken(20, aheadS));
  expect(last()[4]).toBe(20_000);
});

test.each([-7200, -90, 90, 7200])('the clock is set by %i s during the ride: the age soon is right', async (setS) => {
  await deliver(taken(0));
  const ages = [];
  for (let i = 0; i < 6; i += 1) {
    wait(10);
    await deliver(taken(0, setS));
    ages.push(last()[4]);
  }
  expect(Math.min(...ages)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...ages)).toBeLessThanOrEqual(90_000);
  expect(ages.slice(4)).toEqual([0, 0]);
});

test('a first position from long ago shows nothing until the next one', async () => {
  await deliver(taken(3600));
  expect(mockUpdate).not.toHaveBeenCalled();
  await deliver(taken(0));
  expect(last()[4]).toBe(0);
});

test('a position that is not recorded changes nothing', async () => {
  const bad = fix();
  await deliver({ ...bad, coords: { ...bad.coords, accuracy: 500 } });
  expect(mockUpdate).not.toHaveBeenCalled();
});

test('a pause: the numbers end before the GPS service; after it the time goes on without the pause', async () => {
  await deliver(fix());
  world().events = [];
  await mgr.pauseTracking();
  expect(world().events).toEqual(['numbers:off', 'gps:off']);
  await deliver(fix());
  expect(mockUpdate).toHaveBeenCalledTimes(1);
  wait(2);
  await mgr.resumeTracking();
  await deliver(fix());
  expect(last()[1]).toBe(START + 2_000);
  expect(last()[5]).toBe(true); // at once, although 5 s have not passed
});

test('the end of the ride: the numbers end before the GPS service', async () => {
  await deliver(fix());
  world().events = [];
  await mgr.stopTracking();
  const off = world().events.filter((e) => e.endsWith(':off'));
  expect(off.slice(0, 2)).toEqual(['numbers:off', 'gps:off']);
});

test('the end of the ride is in the store before the numbers end, and a failure there changes nothing', async () => {
  await deliver(fix());
  let ends: unknown[] = [];
  mockModule = {
    update: mockUpdate,
    clear: () => {
      ends = JSON.parse(world().mem.get('pending_finalizations') ?? '[]');
      throw new Error('native');
    },
  };
  world().online = false;
  await mgr.stopTracking();
  expect(ends).toEqual([expect.objectContaining({ activity_id: 901, end_time: expect.any(String) })]);
  expect(world().locationStops).toBe(1);
  expect(m.getOpenRideState()).toBeNull();
});

test.each([
  ['missing (iOS, an older build)', () => null],
  ['broken', () => ({
    update: () => { throw new Error('native'); },
    clear: () => { throw new Error('native'); },
  })],
])('the module is %s: recording, pause and resume are as always', async (_name, module) => {
  mockModule = module();
  await deliver(fix());
  wait(5);
  await deliver(fix());
  expect(recorded()).toBe(2);
  expect(await mgr.pauseTracking()).toBe(true);
  expect(world().locationStops).toBe(1);
  expect(await mgr.resumeTracking()).toBe(true);
  await deliver(fix());
  expect(recorded()).toBe(3);
});
