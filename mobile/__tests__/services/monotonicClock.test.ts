/* eslint-env jest */
/** The clock of gaps after a set-back counts sleep when the phone can tell (#773). */
const native: { module: { elapsedRealtimeMs?: () => number } | null } = { module: null };
jest.mock('expo', () => ({
  ...jest.requireActual('expo'),
  requireOptionalNativeModule: () => native.module,
}));

import { monotonicNowMs } from '../../src/services/monotonicClock';
import { acceptGpsPoint, createGpsFilterState } from '../../src/services/gpsQualityFilter';

describe('monotonicNowMs', () => {
  afterEach(() => {
    native.module = null;
  });

  test('is the clock that runs through sleep when the native module has it', () => {
    native.module = { elapsedRealtimeMs: () => 7_200_000 };
    expect(monotonicNowMs()).toBe(7_200_000);
  });

  test('falls back to performance.now() without the module, or when it fails or answers nonsense', () => {
    const perf = jest.spyOn(performance, 'now').mockReturnValue(1234);
    expect(monotonicNowMs()).toBe(1234);
    native.module = { elapsedRealtimeMs: () => { throw new Error('native'); } };
    expect(monotonicNowMs()).toBe(1234);
    native.module = { elapsedRealtimeMs: () => NaN };
    expect(monotonicNowMs()).toBe(1234);
    perf.mockRestore();
  });

  test('a recorded point is stamped with it, so a night asleep is part of the gap', () => {
    native.module = { elapsedRealtimeMs: () => 9_000_000 };
    const state = createGpsFilterState();
    acceptGpsPoint(
      { timestamp: 1000, lat: 52, lon: 21, accuracy_m: 5 } as never,
      state,
    );
    expect(state.lastAcceptedAt?.perfMs).toBe(9_000_000);
  });
});
