/**
 * GPS quality filter unit tests (ADR 011).
 */
import {
  acceptGpsPoint,
  createGpsFilterState,
  evaluateGpsPoint,
  isRecordingGap,
  timeForPoint,
  gpsFilterStateAfterPause,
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
  const NOW = 1_000_000;
  const last = () => {
    const state = createGpsFilterState();
    acceptGpsPoint(point(1000, 52, 21), state, undefined, { timestamp: 1000, raw: 1000, delayMs: 200, capturePerfMs: 0 });
    state.lastAcceptedAt = { ...state.lastAcceptedAt!, perfMs: 10_000 };
    return state;
  };
  /** Three positions a second apart, as a clock set back gives them. */
  const run = (state: ReturnType<typeof last>, perfAt = 12_000, spread = 1000) => {
    const out = [900, 901, 902].map((ts, i) => timeForPoint(timed(ts), state, undefined, perfAt + i * spread, NOW));
    return out[2]!;
  };

  test('deliveries are told by their number: positions of one delivery are never a run', () => {
    const state = last();
    // Processed over 2 s, but one delivery: its time is the time it began.
    const out = [900, 901, 902, 903].map((ts, i) =>
      timeForPoint(timed(ts), state, undefined, 12_000 + i * 700, NOW, { id: 1, newestRaw: 903, perfMs: 12_000 }),
    );
    expect(out.every((o) => o.backS === undefined)).toBe(true);
    expect(state.timeShiftS).toBeUndefined();
    // The same positions in deliveries one second apart, as they came, are a clock set back.
    const other = last();
    const got = [900, 901, 902].map((ts, i) =>
      timeForPoint(timed(ts), other, undefined, 12_000 + i * 1000, NOW, {
        id: i + 1,
        newestRaw: ts,
        perfMs: 12_000 + i * 1000,
      }),
    );
    expect(got[2]!.backS).toBeDefined();
  });

  test('a position of a batch is taken as long before the batch as it is older than its newest one', () => {
    const state = last();
    const t = timeForPoint(timed(900), state, undefined, 20_000, NOW, { id: 1, newestRaw: 910, perfMs: 20_000 });
    expect(t.capturePerfMs).toBe(10_000);
    expect(timeForPoint(timed(900), last(), undefined, 20_000, NOW).capturePerfMs).toBe(20_000);
  });

  test('one or two old positions change nothing', () => {
    const state = last();
    expect(timeForPoint(timed(900), state, undefined, 0, NOW)).toMatchObject({ timestamp: 900 });
    expect(timeForPoint(timed(901), state, undefined, 1000, NOW)).toMatchObject({ timestamp: 901 });
    expect(timeForPoint(timed(1001), state, undefined, 2000, NOW)).toMatchObject({ timestamp: 1001 });
    expect(state.backRun).toBeUndefined();
    expect(state.timeShiftS).toBeUndefined();
  });

  test('three in order that last: the third is recorded after the last point by the time that passed', () => {
    const state = last();
    expect(run(state)).toMatchObject({ timestamp: 1004, backS: 98, elapsedKnown: true });
    // The next ones are shifted the same way.
    expect(timeForPoint(timed(903), state, undefined, 15_000, NOW)).toMatchObject({ timestamp: 1005 });
  });

  test('three that arrive at once are a late batch, not a clock', () => {
    const state = last();
    expect(run(state, 12_000, 0)).toMatchObject({ timestamp: 902, raw: 902 });
    expect(state.timeShiftS).toBeUndefined();
    // A newer position ends it.
    expect(timeForPoint(timed(1005), state, undefined, 13_000, NOW).backS).toBeUndefined();
    expect(state.backRun).toBeUndefined();
  });

  test('times that do not last as long as the real time are not a clock either', () => {
    const state = last();
    expect(run(state, 12_000, 10_000)).toMatchObject({ timestamp: 902, raw: 902 });
    expect(state.timeShiftS).toBeUndefined();
  });

  test('a position delivered again is not a new one, and does not start a run', () => {
    const state = createGpsFilterState();
    for (const ts of [1000, 1001, 1002]) {
      const p = point(ts, 52, 21);
      acceptGpsPoint(p, state, undefined, { timestamp: ts, raw: ts, delayMs: 100, capturePerfMs: 0 });
    }
    for (const [i, ts] of [1000, 1001, 1002].entries()) {
      expect(timeForPoint(timed(ts), state, undefined, 20_000 + i * 1000, NOW).backS).toBeUndefined();
    }
    expect(state.backRun).toBeUndefined();
    expect(state.timeShiftS).toBeUndefined();
  });

  test('not in order, or one that does not fit the speed: no run', () => {
    const state = last();
    for (const [i, ts] of [900, 899, 901].entries()) timeForPoint(timed(ts), state, undefined, 12_000 + i * 1000, NOW);
    expect(timeForPoint(timed(902, 53), state, undefined, 15_000, NOW)).toMatchObject({ timestamp: 902 });
    expect(state.timeShiftS).toBeUndefined();
  });

  test.each([
    ['another run of the app', { process: 'an earlier run', delayMs: 100 }],
    ['the last point was late, or nobody knows how late', { delayMs: 10_000 }],
    ['nobody knows how late', { delayMs: undefined }],
  ])('%s: the time that passed is not known, one second is taken', (_what, change) => {
    const state = last();
    state.lastAcceptedAt = { ...state.lastAcceptedAt!, ...change };
    expect(run(state)).toMatchObject({ timestamp: 1001, backS: 98, elapsedKnown: false });
  });

  test('after a pause the shift and the time of the last point are kept, and nothing is compared', () => {
    const state = last();
    run(state);
    state.lastAccepted = { ...state.lastAccepted!, timestamp: 1010 };
    const after = gpsFilterStateAfterPause(state);
    expect(after).toMatchObject({ lastAccepted: null, timeShiftS: state.timeShiftS, floorS: 1010 });
    // Raw times are 100 s behind the shifted ones: the shift goes on.
    expect(timeForPoint(timed(2000 - state.timeShiftS!), after, undefined, 0, NOW)).toMatchObject({ timestamp: 2000 });
    // The clock set back during the pause: the point follows the last one.
    const behind = gpsFilterStateAfterPause(state);
    expect(timeForPoint(timed(5), behind, undefined, 0, NOW).timestamp).toBe(1011);
  });
});
