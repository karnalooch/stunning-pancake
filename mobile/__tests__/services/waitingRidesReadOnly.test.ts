/** A screen asks whether a ride waits to be sent: that only reads the store (#550). */
import { resetWorld, world } from './support/gpsWorld';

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

// The first load of the app code is slow; a test that timed out would run into the next.
jest.setTimeout(30_000);

import * as gps from '../../src/services/GpsSyncManager';
import { getGpsStorage } from '../../src/services/gpsEncryptedStorage';
import { loadPendingFinalizations, ownerOfFinalization, peekPendingFinalizations } from '../../src/services/gpsSyncStorage';

const T = Date.parse('2026-07-01T08:00:00Z');
const END = '2026-07-01T09:00:00Z';
const put = (key: string, value: unknown) => world().mem.set(key, JSON.stringify(value));
const point = (activity_id: number, user_id: number | null, atS: number) => ({
  device_id: 'd', activity_id, user_id, lat: 52, lon: 21, altitude_m: null, speed_ms: 3, accuracy_m: 5,
  timestamp: T / 1000 + atS, seq: atS + 1,
});
const stop = (activity_id: number, more = {}) => ({ activity_id, distance_m: 5, attempts: 0, end_time: END, ...more });

beforeEach(() => void resetWorld());

/** Asks both questions and proves that nothing in the store changed, nor was written again. */
function ask(owner: number) {
  const before = [...world().mem];
  const ops = world().ops;
  const answer = [gps.hasRideWaitingToBeSent(owner), gps.lastMomentOfWaitingRides(owner)];
  expect(world().ops).toBe(ops);
  expect([...world().mem]).toEqual(before);
  return answer;
}

test('a record of an older version without an owner, in its old place, is found and left as it is', () => {
  put('pending_finalization', stop(7));
  put('pending_finalizations', [stop(8, { owner_user_id: 2 })]);
  put('gps_buffer', [point(7, 1, 0)]);
  expect(ask(1)).toEqual([true, Date.parse(END)]);
  expect(ask(2)).toEqual([true, Date.parse(END)]);
  expect(ask(3)).toEqual([false, null]);

  // The synchronisation sees the same records, and still moves them and writes the owner.
  const storage = getGpsStorage()!;
  const seen = peekPendingFinalizations(storage).map((e) => [e.activity_id, ownerOfFinalization(storage, e)]);
  expect(loadPendingFinalizations(storage).map((e) => [e.activity_id, e.owner_user_id])).toEqual(seen);
  expect(world().mem.has('pending_finalization')).toBe(false);
  expect(JSON.parse(world().mem.get('pending_finalizations')!)).toHaveLength(2);
  expect(ask(1)).toEqual([true, Date.parse(END)]);
});

test('points of a stopped ride wait, in the buffer or in a batch; those of the ride going on do not', () => {
  put('tracking_state', { isTracking: true, activityId: 9, userId: 1 });
  put('gps_buffer', [point(9, 1, 500)]);
  expect(ask(1)).toEqual([false, null]);
  put('gps_outbox', [{ client_batch_id: 'b', activity_id: 8, points: [point(8, 1, 10), point(8, 1, 20)], created_at: 1, attempts: 0, state: 'pending' }]);
  expect(ask(1)).toEqual([true, T + 20_000]);
  put('gps_buffer', [point(9, 1, 500), point(8, 1, 30)]);
  expect(ask(1)).toEqual([true, T + 30_000]);
});

test('nothing waits, or its time is not known', () => {
  expect(ask(1)).toEqual([false, null]);
  put('pending_finalizations', [stop(7, { owner_user_id: 1, end_time: undefined })]);
  expect(ask(1)).toEqual([true, 0]);
});

describe('how many stopped rides wait, for the question before signing out', () => {
  /** Asks and proves that nothing was written, and that it agrees with the yes-or-no question. */
  function count(owner: number): number | null {
    const before = [...world().mem];
    const ops = world().ops;
    const n = gps.countRidesWaitingToBeSent(owner);
    expect(n! > 0).toBe(gps.hasRideWaitingToBeSent(owner));
    expect(world().ops).toBe(ops);
    expect([...world().mem]).toEqual(before);
    return n;
  }
  const batch = (activity_id: number, user_id: number, state = 'pending') => ({
    client_batch_id: `b${activity_id}`, activity_id, points: [point(activity_id, user_id, 10)], created_at: 1, attempts: 0, state,
  });

  test('each ride once, however many of its records wait; not the open one, a delivered one or another account\'s', () => {
    expect(count(1)).toBe(0);
    put('tracking_state', { isTracking: true, activityId: 9, userId: 1 });
    put('gps_buffer', [point(9, 1, 500), point(8, 1, 30), point(8, 1, 40)]);
    expect(count(1)).toBe(1);
    put('gps_outbox', [batch(8, 1), batch(-1_700_000_000, 1), batch(6, 1, 'acked'), batch(5, 2)]);
    put('pending_finalizations', [stop(8, { owner_user_id: 1 }), stop(7, { owner_user_id: 1 }), stop(5, { owner_user_id: 2 })]);
    expect([count(1), count(2), count(3)]).toEqual([3, 1, 0]);
    // The end recorded by an older version, in its old place.
    put('pending_finalization', stop(4, { owner_user_id: 1 }));
    expect(count(1)).toBe(4);
  });
});

describe('the number of the open ride, for the ride screen (#719)', () => {
  /** Asks and proves that nothing was written. */
  function openRide(): number | null {
    const before = [...world().mem];
    const ops = world().ops;
    const id = gps.getOpenRideId();
    expect(world().ops).toBe(ops);
    expect([...world().mem]).toEqual(before);
    return id;
  }
  const ride = (more = {}) => put('tracking_state', { isTracking: true, activityId: 9, userId: 1, ...more });
  beforeEach(() => gps.setActiveGpsOwner(1));
  afterEach(() => {
    gps.setActiveGpsOwner(null);
    jest.restoreAllMocks();
  });

  test('of a ride being recorded or paused, also one numbered only on the phone', () => {
    expect(openRide()).toBeNull();
    ride();
    expect(openRide()).toBe(9);
    ride({ isTracking: false, isPaused: true });
    expect(openRide()).toBe(9);
    ride({ activityId: -1_700_000_000 });
    expect(openRide()).toBe(-1_700_000_000);
  });

  test('none of an ended ride, also when the record of its STOP is in the old place, which stays as it is', () => {
    ride({ isTracking: false });
    expect(openRide()).toBeNull();
    ride();
    put('pending_finalizations', [stop(8, { owner_user_id: 1 })]);
    expect(openRide()).toBe(9);
    put('pending_finalization', stop(9));
    expect(openRide()).toBeNull();
  });

  test('none of another account, or when nobody is signed in', () => {
    ride({ userId: 2 });
    expect(openRide()).toBeNull();
    ride();
    gps.setActiveGpsOwner(null);
    expect(openRide()).toBeNull();
  });

  test('none, and no error, when the store cannot be read', () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    ride();
    world().onRead = () => {
      throw new Error('unreadable');
    };
    const id = gps.getOpenRideId();
    world().onRead = null;
    expect(id).toBeNull();
  });
});
