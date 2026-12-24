/* eslint-env jest */
/**
 * A record of the ride on the phone is damaged: it may lose what it said, but it must not
 * stop the recording, a resume, STOP or the next ride. The GPS code is real.
 */
import { resetWorld, serverRoute, world } from './support/gpsWorld';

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

jest.setTimeout(60_000);

const RIDE = 901;
const NEXT = 902;
const START = 1_900_000_000_000;
let now = START;
let born = START;
let m: typeof import('../../src/services/GpsSyncManager');
let mgr: InstanceType<typeof m.GpsSyncManager>;

function launch(): void {
  m?.stopGpsBackgroundSync();
  jest.resetModules();
  born = now;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  m = require('../../src/services/GpsSyncManager');
  m.setActiveGpsOwner(1);
  mgr = new m.GpsSyncManager('dev', 1);
}
async function go(metres: number, seconds = 2, age = 0): Promise<void> {
  now += seconds * 1000;
  const coords = { latitude: 52 + metres / 111_195, longitude: 21, altitude: 100, speed: 5, accuracy: 5 };
  await world().taskHandler!({ data: { locations: [{ coords, timestamp: now - age * 1000 }] } });
}
const stored = (key: string) => JSON.parse(world().mem.get(key) ?? 'null');

/** A ride whose first position still waits for a decision, or one with two points. */
async function ride(held: boolean): Promise<void> {
  resetWorld();
  world().online = false;
  for (const id of [RIDE, NEXT]) world().serverOwners.set(id, 1);
  now = START;
  launch();
  await mgr.startTracking(RIDE);
  if (held) await go(0, 2, 60);
  else for (const metres of [0, 10]) await go(metres);
  expect(stored('tracking_state').heldPosition !== undefined).toBe(held);
}

/** The end of the ride waits on the phone in a form that can be sent. */
function expectRecordedEnd(): void {
  const end = stored('pending_finalizations').find((e: { activity_id: number }) => e.activity_id === RIDE);
  expect(Number.isFinite(end.distance_m)).toBe(true);
}
async function rideOnAndFinish(id: number): Promise<void> {
  await go(20);
  await go(30);
  expect(Number.isFinite(stored('current_stats').distanceM)).toBe(true);
  await mgr.stopTracking();
  expect(m.getOpenRideState()).toBeNull();
  world().online = true;
  await m.recoverGpsDataOnLaunch();
  expect(world().finalized.has(id)).toBe(true);
}

const STEPS: [string, () => Promise<unknown>][] = [
  ['the next position', () => rideOnAndFinish(RIDE)],
  ['a pause and a resume', async () => {
    await mgr.pauseTracking();
    expect(await mgr.resumeTracking()).toBe(true);
    await rideOnAndFinish(RIDE);
  }],
  ['STOP', async () => {
    await mgr.stopTracking();
    expect(m.getOpenRideState()).toBeNull();
    expectRecordedEnd();
  }],
  ['a new ride', async () => {
    await mgr.startTracking(NEXT);
    expectRecordedEnd();
    await rideOnAndFinish(NEXT);
  }],
];

beforeEach(() => {
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.spyOn(performance, 'now').mockImplementation(() => now - born);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  m.stopGpsBackgroundSync();
  jest.restoreAllMocks();
});

test.each([
  ['current_stats', '{"distanceM":12'],
  ['current_stats', 'null'],
  ['current_stats', '{"distanceM":"12","elevationGainM":null}'],
  ['gps_buffer', 'null'],
  ['gps_buffer', '[null]'],
  ['gps_buffer_overflow', 'null'],
  ['gps_buffer_overflow', '7'],
  ['gps_buffer_overflow', '[null]'],
  ['gps_outbox', 'null'],
  ['gps_outbox', '{}'],
  ['gps_outbox', '[null]'],
  ['gps_outbox', '[{}]'],
  ['gps_outbox', '[{"points":[null]}]'],
  ['gps_point_seq_state', 'null'],
])('%s is damaged: %s', async (key, damaged) => {
  const failures: string[] = [];
  for (const held of [true, false]) {
    for (const [step, run] of STEPS) {
      await ride(held);
      // The app starts again and has nothing but the store.
      world().mem.set(key, damaged);
      try {
        launch();
        expect(await m.restoreRideTrackingAfterRelaunch()).toBe('active');
        await run();
      } catch (error) {
        failures.push(`${held ? 'held, ' : ''}${step}: ${(error as Error).message.split('\n')[0]}`);
      }
    }
  }
  expect(failures).toEqual([]);
});

test('the note about gaps is damaged: a gap does not stop the ride', async () => {
  await ride(false);
  world().mem.set('ride_gaps', '[null]');
  await go(2000, 600);
  await go(2010);
  expect(stored('current_stats').unrecordedM).toBeGreaterThan(1000);
  await rideOnAndFinish(RIDE);
});

/** Three points wait in the queue, two later ones in the buffer, all in one block of numbers. */
async function rideWithQueue(failure: 'ingestFailures' | 'lostAnswers' = 'ingestFailures'): Promise<void> {
  resetWorld();
  for (const id of [RIDE, NEXT]) world().serverOwners.set(id, 1);
  now = START;
  launch();
  await mgr.startTracking(RIDE);
  for (const metres of [0, 10, 20]) await go(metres);
  world()[failure] = 1;
  await m.uploadBufferSnapshot(5);
  world()[failure] = 0;
  world().online = false;
  for (const metres of [30, 40]) await go(metres);
  expect([stored('gps_outbox')[0].points, stored('gps_buffer')].map((points) => points.map((p: { seq: number }) => p.seq)))
    .toEqual([[1, 2, 3], [4, 5]]);
}
/** Which points of the ride the server has, by their order in the ride; each one once. */
const order = (t: number) => (t * 1000 - START) / 2000;
const delivered = () =>
  world().batches
    .filter((b) => b.activityId === RIDE)
    .flatMap((b) => b.times ?? [])
    .map(order)
    .sort((a, b) => a - b);

const text = (value: unknown) => JSON.stringify(value);
describe.each([
  ['after a restart', true],
  ['while the app runs', false],
])('points are lost %s: the others keep numbers the server accepts', (_when, restart) => {
  test.each<[string, () => void, number[]]>([
    ['the whole queue', () => world().mem.set('gps_outbox', '[{"poi'), [4, 5, 6, 7]],
    ['the whole buffer', () => world().mem.set('gps_buffer', 'null'), [1, 2, 3, 6, 7]],
    ['one point of a batch', () => damagePointTwo(), [1, 3, 4, 5, 6, 7]],
    ['one point of the buffer', () => world().mem.set('gps_buffer', text([null, stored('gps_buffer')[1]])), [1, 2, 3, 5, 6, 7]],
    ['the queue and the numbers', () => {
      world().mem.set('gps_outbox', 'null');
      world().mem.set('gps_point_seq_state', '{');
    }, [4, 5, 6, 7]],
  ])('%s', async (_what, damage, left) => {
    await rideWithQueue();
    damage();
    if (restart) {
      launch();
      expect(await m.restoreRideTrackingAfterRelaunch()).toBe('active');
    }
    await rideOnAndFinish(RIDE);
    expect(delivered()).toEqual(left);
    expect([stored('gps_outbox') ?? [], stored('gps_buffer') ?? []]).toEqual([[], []]);
  });
});

/** One point of the queued batch cannot be read. */
function damagePointTwo(): void {
  const [entry] = stored('gps_outbox');
  world().mem.set('gps_outbox', text([{ ...entry, points: [entry.points[0], null, entry.points[2]] }]));
}
// The server already has the points, and the phone does not know. They come again under new
// numbers; the ride ends, and they are on its route once.
describe.each([
  ['after a restart', true],
  ['while the app runs', false],
])('points the server already has, %s', (_when, restart) => {
  async function finish(): Promise<void> {
    if (restart) {
      launch();
      expect(await m.restoreRideTrackingAfterRelaunch()).toBe('active');
    }
    await rideOnAndFinish(RIDE);
    expect(serverRoute(RIDE).map(order)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect([stored('gps_outbox') ?? [], stored('gps_buffer') ?? []]).toEqual([[], []]);
  }

  test('the answer to a batch was lost and one point of it is damaged', async () => {
    await rideWithQueue('lostAnswers');
    damagePointTwo();
    await finish();
    expect(delivered()).toEqual([1, 1, 2, 3, 3, 4, 5, 6, 7]);
  });

  test('the store goes back to before the sending and its queue cannot be read', async () => {
    await rideWithQueue();
    const before = new Map(world().mem);
    world().online = true;
    await m.recoverGpsDataOnLaunch();
    expect(delivered()).toEqual([1, 2, 3, 4, 5]);
    world().online = false;
    world().mem = before;
    world().mem.set('gps_outbox', '[{"poi');
    await finish();
    expect(delivered()).toEqual([1, 2, 3, 4, 4, 5, 5, 6, 7]);
  });
});

test('the process ends after a batch with a damaged point was written back', async () => {
  await rideWithQueue();
  const [entry] = stored('gps_outbox');
  // All that is left can be read; only the mark tells that something is missing.
  world().mem.set('gps_outbox', text([{ ...entry, points: [entry.points[0], entry.points[2]], incomplete: true }]));
  launch();
  expect(await m.restoreRideTrackingAfterRelaunch()).toBe('active');
  await rideOnAndFinish(RIDE);
  expect(delivered()).toEqual([1, 3, 4, 5, 6, 7]);
  expect([stored('gps_outbox') ?? [], stored('gps_buffer') ?? []]).toEqual([[], []]);
});

test('the numbers are damaged while nothing waits to be sent: none is given twice', async () => {
  await ride(false);
  world().online = true;
  await m.uploadBufferSnapshot(5);
  expect(stored('gps_buffer') ?? []).toEqual([]);
  world().mem.set('gps_point_seq_state', '{');
  await rideOnAndFinish(RIDE);
  expect(delivered()).toEqual([1, 2, 3, 4]);
});

test('the queue is lost and a first position still waits for a decision: it is recorded', async () => {
  await ride(true);
  world().mem.set('gps_outbox', '{');
  launch();
  expect(await m.restoreRideTrackingAfterRelaunch()).toBe('active');
  await mgr.stopTracking();
  world().online = true;
  await m.recoverGpsDataOnLaunch();
  expect(world().batches.flatMap((b) => b.times)).toHaveLength(1);
  expect(world().finalized.has(RIDE)).toBe(true);
});
