/** Rides still to be sent, for the history: every one of them, only this account's, and one row each. */
import type { ActivityItem } from '../../src/services/api';
import { __setGpsStorageForTests } from '../../src/services/gpsEncryptedStorage';
import { listWaitingRides, withoutWaiting } from '../../src/services/waitingRides';

jest.mock('expo-crypto', () => ({}));
jest.mock('../../src/services/FirebaseService', () => ({ firebaseCapture: jest.fn(), setAnalyticsEvent: jest.fn() }));
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: () => () => undefined }));

const T = Date.parse('2026-07-01T08:00:00Z');
const START = '2026-07-01T08:00:00.123Z';
const END = '2026-07-01T09:00:00.000Z';
const mem = new Map<string, string>();
const writes = jest.fn();
const put = (key: string, value: unknown) => mem.set(key, JSON.stringify(value));
const point = (activity_id: number | null, user_id: number | null, atS: number) => ({
  device_id: 'd', activity_id, user_id, lat: 52, lon: 21, altitude_m: null, speed_ms: 3, accuracy_m: 5,
  timestamp: T / 1000 + atS, seq: atS + 1,
});
const batch = (activity_id: number, owner_user_id: number, atS: number, state = 'pending') => ({
  client_batch_id: `${activity_id}-${atS}`, activity_id, owner_user_id, points: [point(activity_id, owner_user_id, atS)],
  created_at: 1, attempts: 0, state,
});
const stop = (activity_id: number, owner_user_id: number, more = {}) => ({
  activity_id, owner_user_id, distance_m: 12_400, ride_seconds: 2400, attempts: 0, end_time: END, ...more,
});
const local = (owner: number, more = {}) => ({ type: 'BIKE', start_time: START, owner, attempts: 0, ...more });
const saved = (id: number, start_time: string) => ({ id, type: 'BIKE', start_time }) as ActivityItem;

/** Reading the projection never changes the source queue. */
function list(owner: number) {
  const before = [...mem];
  const rides = listWaitingRides(owner)!;
  expect(writes).not.toHaveBeenCalled();
  expect([...mem]).toEqual(before);
  return rides;
}

function reopenStorage() {
  __setGpsStorageForTests(null);
  __setGpsStorageForTests({ getString: (key) => mem.get(key), set: writes, delete: writes });
}

beforeEach(() => {
  mem.clear();
  writes.mockClear();
  reopenStorage();
});
afterEach(() => {
  jest.useRealTimers();
  __setGpsStorageForTests(null);
});

test('a ride stopped without coverage: distance, time and the moment of STOP', () => {
  put('ride_server_ids', { '-100': local(1) });
  put('pending_finalizations', [stop(-100, 1)]);
  put('gps_buffer', [point(-100, 1, 10)]);
  expect(list(1)).toEqual([
    { id: -100, serverId: undefined, type: 'BIKE', endMs: Date.parse(END), distanceM: 12_400, seconds: 2400 },
  ]);
});

test('OFF-J8: still there after 31 days and after a year', () => {
  put('pending_finalizations', [stop(-100, 1)]);
  jest.useFakeTimers({ now: Date.parse(END) + 31 * 86_400_000 });
  expect(list(1)).toHaveLength(1);
  jest.setSystemTime(Date.parse(END) + 365 * 86_400_000);
  expect(list(1)).toHaveLength(1);
});

test('only this account, newest first; the ride going on and sent batches are not in it', () => {
  put('tracking_state', { isTracking: true, activityId: 9, userId: 1 });
  put('gps_buffer', [point(9, 1, 500), point(7, 1, 30), point(null, 1, 5), point(6, 2, 40)]);
  put('gps_outbox', [batch(8, 1, 60), batch(8, 1, 50), batch(5, 1, 70, 'acked'), batch(4, 2, 80)]);
  put('pending_finalizations', [stop(3, 1), stop(2, 2)]);
  expect(list(1).map((ride) => [ride.id, ride.endMs, ride.distanceM])).toEqual([
    [3, Date.parse(END), 12_400],
    [8, T + 60_000, undefined],
    [7, T + 30_000, undefined],
  ]);
  expect(list(2).map((ride) => ride.id)).toEqual([2, 4, 6]);
  expect(list(3)).toEqual([]);
});

test('the store cannot be read: not known, which is not "none"', () => {
  __setGpsStorageForTests(null);
  expect(listWaitingRides(1)).toBeNull();
});

test.each([false, true])('mixed A/B legacy batch is hidden in both accounts, reversed=%s', (reversed) => {
  const points = [point(7, 1, 100), point(8, 2, 200)];
  if (reversed) points.reverse();
  put('gps_outbox', [{ ...batch(7, 1, 100), points }, batch(9, 1, 10), batch(10, 2, 20)]);
  const persisted = mem.get('gps_outbox');
  expect(list(1).map(({ id, endMs }) => [id, endMs])).toEqual([[9, T + 10_000]]);
  expect(list(2).map(({ id, endMs }) => [id, endMs])).toEqual([[10, T + 20_000]]);
  reopenStorage();
  expect(list(2).map(({ id }) => id)).toEqual([10]);
  expect(list(1).map(({ id }) => id)).toEqual([9]);
  expect(mem.get('gps_outbox')).toBe(persisted);
});

test.each([
  ['missing ride', point(null, 1, 200)],
  ['missing owner', point(7, null, 200)],
  ['another ride', point(8, 1, 200)],
  ['another owner', point(7, 2, 200)],
])('a point with %s cannot lend its time to a queued ride', (_name, suspect) => {
  put('gps_outbox', [{ ...batch(7, 1, 100), points: [suspect] }, batch(7, 1, 10)]);
  expect(list(1).map(({ id, endMs }) => [id, endMs])).toEqual([[7, T + 10_000]]);
});

test('unowned legacy STOP and another owner’s local mapping cannot supply stats or an ID', () => {
  put('ride_server_ids', { '-100': local(2, { serverId: 50 }) });
  put('pending_finalization', { ...stop(7, 1), owner_user_id: undefined });
  put('gps_outbox', [{ ...batch(7, 1, 150), points: [point(7, 1, 150), point(9, 2, 200)] }]);
  put('gps_buffer', [point(-100, 1, 100), point(8, 1, 10)]);
  expect(list(1).map(({ id, serverId, endMs, distanceM }) => [id, serverId, endMs, distanceM])).toEqual([
    [8, 8, T + 10_000, undefined],
  ]);
  expect(list(2)).toEqual([]);
});

test('a homogeneous legacy batch proves its own ride from the points alone', () => {
  put('gps_outbox', [{ ...batch(7, 1, 10), owner_user_id: undefined, activity_id: undefined }]);
  expect(list(1).map(({ id, endMs }) => [id, endMs])).toEqual([[7, T + 10_000]]);
  expect(list(2)).toEqual([]);
});

test('OFF-J4: a ride the server has too is one row only when its server number is known', () => {
  const items = [saved(50, '2026-07-01T08:00:00.123000Z'), saved(51, '2026-06-01T08:00:00Z'), saved(52, '2026-06-02T08:00:00Z')];
  const left = () => withoutWaiting(items, list(1)).map((item) => item.id);
  expect(left()).toEqual([50, 51, 52]);
  // Numbered by the server; and one started with a network, which has the server's number at once.
  put('ride_server_ids', { '-100': local(1, { serverId: 51, start_time: '2026-06-01T08:00:00Z' }) });
  put('pending_finalizations', [stop(-100, 1), stop(52, 1)]);
  expect(left()).toEqual([50]);
  // The timestamp cannot establish that the account's server row is this local ride.
  put('ride_server_ids', { '-100': local(1) });
  put('pending_finalizations', [stop(-100, 1)]);
  expect(left()).toEqual([50, 51, 52]);
});

describe('two rides with the same start', () => {
  const left = (items: ActivityItem[]) => withoutWaiting(items, list(1)).map((item) => item.id);

  test('the number of the waiting ride is known: another ride of the server with its start stays', () => {
    put('ride_server_ids', { '-100': local(1, { serverId: 50 }) });
    put('pending_finalizations', [stop(-100, 1)]);
    expect(left([saved(50, START), saved(51, START)])).toEqual([51]);
    // The server does not list it yet: its start hides nothing.
    expect(left([saved(51, START)])).toEqual([51]);
  });

  test('the number is not known and the start fits two rides of the server: both stay', () => {
    put('ride_server_ids', { '-100': local(1) });
    put('pending_finalizations', [stop(-100, 1)]);
    expect(left([saved(50, START), saved(51, START)])).toEqual([50, 51]);
  });

  test('two waiting rides with one start: neither number is guessed, and both are in the list', () => {
    put('ride_server_ids', { '-100': local(1), '-101': local(1) });
    put('pending_finalizations', [stop(-100, 1), stop(-101, 1)]);
    expect(list(1)).toHaveLength(2);
    expect(left([saved(50, START)])).toEqual([50]);
  });

  test('one of them is known by its number: the other ride stays despite the same time and type', () => {
    put('ride_server_ids', { '-100': local(1, { serverId: 50 }), '-101': local(1) });
    put('pending_finalizations', [stop(-100, 1), stop(-101, 1)]);
    expect(left([saved(50, START), saved(51, START)])).toEqual([51]);
  });

  test('another kind of activity is another ride', () => {
    put('ride_server_ids', { '-100': local(1, { type: 'RUN' }) });
    put('pending_finalizations', [stop(-100, 1)]);
    expect(left([saved(50, START)])).toEqual([50]);
  });
});
