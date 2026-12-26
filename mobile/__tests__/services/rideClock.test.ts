/* eslint-env jest */
/** The ride's own clock (#772): the start plus what the monotonic clock counted. */
const mono = { now: 1_000_000, bootBased: true };
jest.mock('../../src/services/monotonicClock', () => ({
  monotonicNowMs: () => mono.now,
  readMonotonic: () => ({ ms: mono.now, sinceBoot: mono.bootBased }),
}));

import { anchorRideClock, noteRideTime, pressNow, rideNowMs } from '../../src/services/rideClock';

const store = () => {
  const mem = new Map<string, string>();
  return { getString: (k: string) => mem.get(k) ?? null, set: (k: string, v: string) => void mem.set(k, v), delete: (k: string) => void mem.delete(k) };
};
const WALL = 1_800_000_000_000;

describe('rideNowMs', () => {
  beforeEach(() => {
    mono.now = 1_000_000;
    mono.bootBased = true;
    jest.spyOn(Date, 'now').mockReturnValue(WALL);
  });
  afterEach(() => jest.restoreAllMocks());

  test('without an anchor it is the phone clock', () => {
    expect(rideNowMs(store())).toBe(WALL);
    expect(rideNowMs(null)).toBe(WALL);
  });

  test('the phone clock set back by more than the ride does not move it: start + counted time', () => {
    const s = store();
    anchorRideClock(s);
    mono.now += 9_000;
    (Date.now as jest.Mock).mockReturnValue(WALL - 3_600_000);
    expect(rideNowMs(s)).toBe(WALL + 9_000);
  });

  test('a phone clock that is ahead, or about right, is the truth', () => {
    const s = store();
    anchorRideClock(s);
    mono.now += 9_000;
    (Date.now as jest.Mock).mockReturnValue(WALL + 9_000 + 1_000);
    expect(rideNowMs(s)).toBe(WALL + 10_000);
    (Date.now as jest.Mock).mockReturnValue(WALL + 3_600_000);
    expect(rideNowMs(s)).toBe(WALL + 3_600_000);
    (Date.now as jest.Mock).mockReturnValue(WALL + 9_000 - 1_500);
    expect(rideNowMs(s)).toBe(WALL + 7_500);
  });

  test('a time taken earlier (the press of STOP) is read on the same clock', () => {
    const s = store();
    anchorRideClock(s);
    mono.now += 5_000;
    const press = pressNow();
    mono.now += 15_000;
    (Date.now as jest.Mock).mockReturnValue(WALL - 3_600_000);
    expect(rideNowMs(s, press)).toBe(WALL + 5_000);
  });

  test('a press while the phone clock is the truth: what it showed then, or, set since, the time taken back', () => {
    const s = store();
    anchorRideClock(s);
    mono.now += 60_000;
    (Date.now as jest.Mock).mockReturnValue(WALL + 60_000);
    const press = pressNow();
    mono.now += 0.4;
    expect(rideNowMs(s, press)).toBe(WALL + 60_000);
    mono.now += 5_000;
    (Date.now as jest.Mock).mockReturnValue(WALL + 3_600_000);
    expect(rideNowMs(s, press)).toBeCloseTo(WALL + 3_600_000 - 5_000.4, 2);
    expect(rideNowMs(null, press)).toBeCloseTo(WALL + 3_600_000 - 5_000.4, 2);
  });

  // The clock of the boot counts less than at the start: the phone restarted and runs for 0.5 s.
  test('after a restart of the phone its clock is the truth while it is not behind the time counted', () => {
    const s = store();
    anchorRideClock(s);
    mono.now = 500;
    (Date.now as jest.Mock).mockReturnValue(WALL + 777);
    expect(rideNowMs(s)).toBe(WALL + 777);
  });

  test('after a restart with the clock set back: the time up to the last note and all since the phone runs (#875)', () => {
    const s = store();
    anchorRideClock(s);
    mono.now += 60_000;
    noteRideTime(s);
    mono.now = 30_000;
    (Date.now as jest.Mock).mockReturnValue(WALL - 3_600_000);
    expect(rideNowMs(s)).toBe(WALL + 90_000);
  });

  test('a damaged note is no note: the ride is counted from its start', () => {
    for (const last of ['nope', {}, [], { countedMs: null, monoMs: 1, run: null }, { countedMs: WALL - 1, monoMs: 1, run: null }, { countedMs: WALL + 5e9, monoMs: 1, run: 7 }]) {
      const s = store();
      s.set('ride_clock_anchor', JSON.stringify({ wallMs: WALL, monoMs: 1_000_000, run: null, last }));
      mono.now = 1_009_000;
      (Date.now as jest.Mock).mockReturnValue(WALL - 3_600_000);
      expect(rideNowMs(s)).toBe(WALL + 9_000);
      noteRideTime(s);
      expect(JSON.parse(s.getString('ride_clock_anchor')!)).toEqual({
        wallMs: WALL, monoMs: 1_000_000, run: null, last: { countedMs: WALL + 9_000, monoMs: 1_009_000, run: null },
      });
    }
  });

  test('another run without the clock of the boot keeps the time up to the last note', () => {
    mono.bootBased = false;
    const s = store();
    s.set('ride_clock_anchor', JSON.stringify({
      wallMs: WALL, monoMs: 1_000, run: 'another-run', last: { countedMs: WALL + 40_000, monoMs: 41_000, run: 'another-run' },
    }));
    (Date.now as jest.Mock).mockReturnValue(WALL - 3_600_000);
    expect(rideNowMs(s)).toBe(WALL + 40_000);
    noteRideTime(s);
    mono.now += 5_000;
    expect(rideNowMs(s)).toBe(WALL + 45_000);
  });

  test('a clock of one run of the app only is not read by another run', () => {
    mono.bootBased = false;
    const s = store();
    anchorRideClock(s);
    mono.now += 9_000;
    expect(rideNowMs(s)).toBe(WALL + 9_000);
    const other = store();
    other.set('ride_clock_anchor', JSON.stringify({ wallMs: WALL, monoMs: 1_000_000, run: 'another-run' }));
    (Date.now as jest.Mock).mockReturnValue(WALL + 1);
    expect(rideNowMs(other)).toBe(WALL + 1);
  });

  test('a damaged anchor is no anchor', () => {
    const s = store();
    s.set('ride_clock_anchor', '{nope');
    expect(rideNowMs(s)).toBe(WALL);
  });
});
