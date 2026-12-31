/**
 * GPS outbox / buffer persistence unit tests
 * Run: npm test -- __tests__/services/gpsSyncStorage.test.ts
 */

import {
  appendToOutbox,
  appendToBuffer,
  buildGpsPoint,
  clearPendingFinalization,
  createClientBatchId,
  GPS_STORAGE_KEYS,
  GpsStorageAdapter,
  loadBuffer,
  loadPendingFinalization,
  isRecoveryPending,
  loadOutbox,
  mergeRouteCoordinates,
  MAX_BUFFER_SIZE,
  nextPointSeq,
  pendingPointCount,
  readStopFinalization,
  removeOutboxEntry,
  removePointsFromBuffer,
  saveBuffer,
  savePendingFinalization,
  setRecoveryPending,
} from '../../src/services/gpsSyncStorage';

function mockStorage(): GpsStorageAdapter & { _data: Record<string, string> } {
  const _data: Record<string, string> = {};
  return {
    _data,
    getString(key: string) {
      return _data[key] ?? null;
    },
    set(key: string, value: string) {
      _data[key] = value;
    },
    delete(key: string) {
      delete _data[key];
    },
  };
}

const samplePoint = (ts: number) => ({
  device_id: 'dev-1',
  user_id: 1,
  activity_id: 42,
  lat: 52.1 + ts * 0.0001,
  lon: 21.0,
  altitude_m: 100,
  speed_ms: 3,
  accuracy_m: 5,
  timestamp: ts,
});

describe('gpsSyncStorage', () => {
  test('STOP-2 reads a legacy finalization and a stamped queue without any storage writes', () => {
    const storage = mockStorage();
    const legacy = { activity_id: 42, distance_m: 70, attempts: 0 };
    const queued = { activity_id: 43, distance_m: 80, attempts: 0, owner_user_id: 2 };
    storage.set(GPS_STORAGE_KEYS.PENDING_FINALIZATION, JSON.stringify(legacy));
    storage.set(GPS_STORAGE_KEYS.PENDING_FINALIZATIONS, JSON.stringify([queued]));
    const before = { ...storage._data };
    const set = jest.spyOn(storage, 'set');
    const remove = jest.spyOn(storage, 'delete');
    expect(readStopFinalization(storage, 42)).toEqual({ status: 'ended', pending: legacy });
    expect(readStopFinalization(storage, 43)).toEqual({ status: 'ended', pending: queued });
    expect(readStopFinalization(storage, 44)).toEqual({ status: 'not-ended' });
    expect(set).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    expect(storage._data).toEqual(before);
  });

  test('STOP-2 refuses queue writes before migration when a sibling record is corrupt', () => {
    const storage = mockStorage();
    const legacy = { activity_id: 42, distance_m: 70, attempts: 0 };
    storage.set(GPS_STORAGE_KEYS.PENDING_FINALIZATION, JSON.stringify(legacy));
    storage.set(GPS_STORAGE_KEYS.PENDING_FINALIZATIONS, '[{"activity_id":43,"attempts":0}]');
    const before = { ...storage._data };
    expect(readStopFinalization(storage, 42)).toEqual({ status: 'unknown' });
    expect(() => savePendingFinalization(storage, legacy)).toThrow('Pending finalization storage is damaged');
    expect(storage._data).toEqual(before);
  });

  test('appendToOutbox persists and removeOutboxEntry clears entry', () => {
    const storage = mockStorage();
    appendToOutbox(storage, {
      client_batch_id: 'batch-a',
      points: [samplePoint(1)],
      created_at: Date.now(),
      attempts: 1,
      state: 'pending',
    });
    expect(loadOutbox(storage)).toHaveLength(1);
    removeOutboxEntry(storage, 'batch-a');
    expect(loadOutbox(storage)).toHaveLength(0);
  });

  test('long offline outbox never silently drops older unacknowledged batches', () => {
    const storage = mockStorage();
    for (let i = 0; i < 75; i += 1) {
      appendToOutbox(storage, {
        client_batch_id: `batch-${i}`,
        points: [samplePoint(i + 1)],
        created_at: i,
        attempts: 0,
        state: 'pending',
        activity_id: 42,
      });
    }

    const outbox = loadOutbox(storage);
    expect(outbox).toHaveLength(75);
    expect(outbox[0]?.client_batch_id).toBe('batch-0');
    expect(outbox[74]?.client_batch_id).toBe('batch-74');
    expect(pendingPointCount(storage)).toBe(75);
  });

  test('pending finalization survives restart until explicitly cleared', () => {
    const storage = mockStorage();
    savePendingFinalization(storage, {
      activity_id: 42,
      distance_m: 1234,
      attempts: 2,
    });

    expect(loadPendingFinalization(storage)).toEqual({
      activity_id: 42,
      distance_m: 1234,
      attempts: 2,
    });

    clearPendingFinalization(storage);
    expect(loadPendingFinalization(storage)).toBeNull();
  });

  test('buffer spills to overflow when exceeding MAX_BUFFER_SIZE', () => {
    const storage = mockStorage();
    const points = Array.from({ length: MAX_BUFFER_SIZE + 100 }, (_, i) =>
      samplePoint(i),
    );
    saveBuffer(storage, points);
    expect(storage.getString(GPS_STORAGE_KEYS.BUFFER_OVERFLOW)).toBeTruthy();
    expect(loadBuffer(storage)).toHaveLength(MAX_BUFFER_SIZE + 100);
  });

  test('mergeRouteCoordinates dedupes shared endpoint', () => {
    const existing: [number, number][] = [
      [21, 52],
      [21.01, 52.01],
    ];
    const incoming: [number, number][] = [
      [21.01, 52.01],
      [21.02, 52.02],
    ];
    const merged = mergeRouteCoordinates(existing, incoming);
    expect(merged).toHaveLength(3);
    expect(merged[0]).toEqual([21, 52]);
    expect(merged[2]).toEqual([21.02, 52.02]);
  });

  test('createClientBatchId returns uuid-like string', () => {
    const id = createClientBatchId();
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });

  test('appendToBuffer round-trips through loadBuffer', () => {
    const storage = mockStorage();
    appendToBuffer(storage, samplePoint(100));
    appendToBuffer(storage, samplePoint(101));
    expect(loadBuffer(storage)).toHaveLength(2);
  });

  test('pendingPointCount includes buffer and outbox points', () => {
    const storage = mockStorage();
    appendToBuffer(storage, samplePoint(1));
    appendToOutbox(storage, {
      client_batch_id: 'batch-pending',
      points: [samplePoint(2), samplePoint(3)],
      created_at: Date.now(),
      attempts: 0,
      state: 'syncing',
      activity_id: 42,
    });
    expect(pendingPointCount(storage)).toBe(3);
  });

  test('recovery pending flag round-trips', () => {
    const storage = mockStorage();
    expect(isRecoveryPending(storage)).toBe(false);
    setRecoveryPending(storage, true);
    expect(isRecoveryPending(storage)).toBe(true);
    expect(storage.getString(GPS_STORAGE_KEYS.RECOVERY_PENDING)).toBe('true');
    setRecoveryPending(storage, false);
    expect(isRecoveryPending(storage)).toBe(false);
  });

  test('point sequence stays monotonic after ACKed data leaves buffer and outbox', () => {
    const storage = mockStorage();

    expect(nextPointSeq(storage, 42)).toBe(1);
    expect(nextPointSeq(storage, 42)).toBe(2);
    expect(loadBuffer(storage)).toHaveLength(0);
    expect(loadOutbox(storage)).toHaveLength(0);

    const restartedStorage = mockStorage();
    restartedStorage._data[GPS_STORAGE_KEYS.POINT_SEQ_STATE] =
      storage._data[GPS_STORAGE_KEYS.POINT_SEQ_STATE]!;
    expect(nextPointSeq(restartedStorage, 42)).toBe(3);
  });

  test('removePointsFromBuffer removes only the exact idempotent point', () => {
    const storage = mockStorage();
    const base = {
      device_id: 'dev-1',
      user_id: 1,
      activity_id: 42,
      lat: 52.1,
      lon: 21.0,
      altitude_m: 100,
      speed_ms: 3,
      accuracy_m: 5,
      timestamp: 123,
    };
    const first = buildGpsPoint(base, 1);
    const second = buildGpsPoint(base, 2);
    appendToBuffer(storage, first);
    appendToBuffer(storage, second);

    removePointsFromBuffer(storage, [first]);

    expect(loadBuffer(storage)).toEqual([second]);
  });
});
