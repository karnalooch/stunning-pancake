/**
 * GPS quality filter unit tests (ADR 011).
 */
import {
  acceptGpsPoint,
  createGpsFilterState,
  evaluateGpsPoint,
  isRecordingGap,
} from '../../src/services/gpsQualityFilter';
import type { GpsPoint } from '../../src/services/gpsSyncStorage';

function point(
  ts: number,
  lat: number,
  lon: number,
  accuracy = 10,
  speed = 5,
): GpsPoint {
  return {
    device_id: 'd1',
    user_id: 1,
    activity_id: 99,
    lat,
    lon,
    altitude_m: 0,
    speed_ms: speed,
    accuracy_m: accuracy,
    timestamp: ts,
    seq: 1,
    idempotency_key: `99:${ts}:1`,
  };
}

describe('gpsQualityFilter', () => {
  test('rejects poor accuracy', () => {
    const state = createGpsFilterState();
    const r = evaluateGpsPoint(point(100, 52, 21, 200), state);
    expect(r.accept).toBe(false);
    expect(r.reason).toBe('accuracy');
  });

  test('rejects non-monotonic timestamps', () => {
    const state = createGpsFilterState();
    acceptGpsPoint(point(100, 52, 21), state);
    const r = evaluateGpsPoint(point(99, 52.001, 21.001), state);
    expect(r.accept).toBe(false);
    expect(r.reason).toBe('monotonic_time');
  });

  test('rejects impossible speed spike', () => {
    const state = createGpsFilterState();
    acceptGpsPoint(point(100, 52.0, 21.0), state);
    const r = evaluateGpsPoint(point(110, 53.5, 22.0), state);
    expect(r.accept).toBe(false);
    expect(r.reason).toBe('max_speed');
  });

  test('a gap is marked on the point after it only, also with a state an older version left marked', () => {
    const state = createGpsFilterState();
    acceptGpsPoint(point(100, 52, 21), state);
    const marks = [point(200, 52.002, 21), point(205, 52.0022, 21), point(210, 52.0024, 21), point(400, 52.0044, 21)]
      .map((p) => acceptGpsPoint(p, state) && state.segmentBreak);
    expect(marks).toEqual([true, false, false, true]);
    expect(evaluateGpsPoint(point(405, 52.0046, 21), { ...state, segmentBreak: true }).segmentBreak).toBe(false);
  });

  test.each([
    ['89 s and 220 m', 89, 0.002, false],
    ['91 s and 220 m', 91, 0.002, true],
    ['standing for an hour, then the first 11 m', 3600, 0.0001, false],
    ['standing, 55 m within the error of both positions', 600, 0.0005, false],
  ])('gap or not: %s', (_name, seconds, moved, gap) => {
    expect(isRecordingGap(point(0, 52, 21), point(seconds, 52 + moved, 21))).toBe(gap);
  });
});
