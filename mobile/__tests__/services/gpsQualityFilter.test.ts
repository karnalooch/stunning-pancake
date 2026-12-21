/**
 * GPS quality filter unit tests (ADR 011).
 */
import {
  acceptGpsPoint,
  createGpsFilterState,
  evaluateGpsPoint,
  isRecordingGap,
  timeForPoint,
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

describe('the phone clock set back (#696)', () => {
  const timed = (ts: number, lat = 52) => ({ timestamp: ts, lat, lon: 21, accuracy_m: 10 });
  const last = (state = createGpsFilterState()) => {
    acceptGpsPoint(point(1000, 52, 21), state);
    return state;
  };

  test('one or two old positions change nothing', () => {
    const state = last();
    expect(timeForPoint(timed(900), state, undefined, 0)).toEqual({ timestamp: 900 });
    expect(timeForPoint(timed(901), state, undefined, 0)).toEqual({ timestamp: 901 });
    expect(timeForPoint(timed(1001), state, undefined, 0)).toEqual({ timestamp: 1001 });
    expect(state.backRun).toBeUndefined();
    expect(state.timeShiftS).toBeUndefined();
  });

  test('three in order: the third is recorded after the last point by the time that passed', () => {
    const state = last();
    state.lastAcceptedAt!.perfMs = 10_000;
    timeForPoint(timed(900), state, undefined, 12_000);
    timeForPoint(timed(901), state, undefined, 13_000);
    expect(timeForPoint(timed(902), state, undefined, 14_000)).toEqual({
      timestamp: 1004, backS: 98, elapsedKnown: true,
    });
    // The next ones are shifted the same way.
    expect(timeForPoint(timed(903), state, undefined, 15_000)).toEqual({ timestamp: 1005 });
  });

  test('not in order, or one that does not fit the speed: no run', () => {
    const state = last();
    for (const ts of [900, 899, 901]) timeForPoint(timed(ts), state, undefined, 0);
    expect(timeForPoint(timed(902, 53), state, undefined, 0)).toEqual({ timestamp: 902 });
    expect(state.timeShiftS).toBeUndefined();
  });

  test('another run of the app: the time that passed is not known, one second is taken', () => {
    const state = last();
    state.lastAcceptedAt = { perfMs: 0, process: 'an earlier run' };
    for (const ts of [900, 901]) timeForPoint(timed(ts), state, undefined, 99_000);
    expect(timeForPoint(timed(902), state, undefined, 99_000)).toEqual({
      timestamp: 1001, backS: 98, elapsedKnown: false,
    });
  });
});
