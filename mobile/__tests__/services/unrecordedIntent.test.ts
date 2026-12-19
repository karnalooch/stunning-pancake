import { createSessionWithDurability, settleUnrecordedIntent } from '../../src/services/sessionDurability';
import type { GpsStorageAdapter } from '../../src/services/gpsSyncStorage';

/** A START that failed leaves an intent; only its own rider's points keep it (#477). */
jest.mock('../../src/services/apiClient', () => ({ api: { post: jest.fn() } }));
jest.mock('../../src/services/gpsEncryptedStorage', () => ({ initializeGpsStorage: jest.fn() }));

import { api } from '../../src/services/apiClient';
import { initializeGpsStorage } from '../../src/services/gpsEncryptedStorage';
import {
  GPS_STORAGE_KEYS,
  loadPendingSession,
  savePendingSession,
} from '../../src/services/gpsSyncStorage';
import { setActiveGpsOwner } from '../../src/services/gpsOwner';

const A = 1;
const B = 2;
const START = '2026-12-19T10:00:00.000Z';
let storage: GpsStorageAdapter;

const point = (user_id: number, activity_id: number | null = null) => ({
  device_id: 'd', user_id, activity_id, lat: 52, lon: 21, altitude_m: 100, speed_ms: 4, accuracy_m: 5, timestamp: 1_790_000_000, seq: 1,
});
const buffer = (p: object) => storage.set(GPS_STORAGE_KEYS.BUFFER, JSON.stringify([p]));
const outbox = (p: object) =>
  storage.set(
    GPS_STORAGE_KEYS.OUTBOX,
    JSON.stringify([{ client_batch_id: 'b', points: [p], created_at: 1, attempts: 0, state: 'pending' }]),
  );
const recording = (userId: number) =>
  storage.set(GPS_STORAGE_KEYS.TRACKING_STATE, JSON.stringify({ isTracking: true, activityId: null, userId }));

beforeEach(() => {
  const mem = new Map<string, string>();
  storage = {
    getString: (k: string) => mem.get(k),
    set: (k: string, v: string) => void mem.set(k, String(v)),
    delete: (k: string) => void mem.delete(k),
  };
  jest.mocked(initializeGpsStorage).mockResolvedValue(storage as never);
  savePendingSession(storage, {
    type: 'BIKE', start_time: START, owner_user_id: A, created_at: 1, attempts: 0,
  });
});

const places: [string, (owner: number) => void][] = [
  ['a point in the buffer', (owner) => buffer(point(owner))],
  ['a batch waiting to be sent', (owner) => outbox(point(owner))],
  ['a recording that goes on', (owner) => recording(owner)],
];

test.each(places)("%s of the intent's own rider keeps it", (_n, put) => {
  put(A);
  expect(settleUnrecordedIntent(storage, A)?.start_time).toBe(START);
  expect(loadPendingSession(storage, A)).not.toBeNull();
});

test.each(places)('%s of another rider is no reason to make a ride: the intent goes away', (_n, put) => {
  put(B);
  expect(settleUnrecordedIntent(storage, A)).toBeNull();
  expect(loadPendingSession(storage, A)).toBeNull();
});

test('a point of a ride that has its id does not keep the intent', () => {
  buffer(point(A, 501));
  expect(settleUnrecordedIntent(storage, A)).toBeNull();
  expect(loadPendingSession(storage, A)).toBeNull();
});

test('an intent whose create waits for the server is left alone, and only that long', async () => {
  setActiveGpsOwner(A);
  let fail!: (e: Error) => void;
  jest.mocked(api.post).mockReturnValue(new Promise((_, reject) => (fail = reject)) as never);
  const creating = createSessionWithDurability({ type: 'BIKE', start_time: START, owner_user_id: A });
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
  expect(api.post).toHaveBeenCalledTimes(1);

  expect(settleUnrecordedIntent(storage, A)).toBeNull();
  expect(loadPendingSession(storage, A)?.start_time).toBe(START);

  fail(new Error('answer lost'));
  await expect(creating).rejects.toThrow('answer lost');
  expect(settleUnrecordedIntent(storage, A)).toBeNull();
  expect(loadPendingSession(storage, A)).toBeNull();
});
