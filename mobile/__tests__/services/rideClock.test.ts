/* eslint-env jest */
/** The ride's own clock (#772): the start plus what the monotonic clock counted. */
const mono = { now: 1_000_000, bootBased: true };
jest.mock('../../src/services/monotonicClock', () => ({
  monotonicNowMs: () => mono.now,
  monotonicIsBootBased: () => mono.bootBased,
}));

import { anchorRideClock, rideNowMs } from '../../src/services/rideClock';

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
    mono.now += 20_000;
    expect(rideNowMs(s, 1_000_000 + 5_000)).toBe(WALL + 5_000);
  });

  test('after a restart of the phone (the clock counts less) the phone clock is used', () => {
    const s = store();
    anchorRideClock(s);
    mono.now = 500;
    (Date.now as jest.Mock).mockReturnValue(WALL + 777);
    expect(rideNowMs(s)).toBe(WALL + 777);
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
