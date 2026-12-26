/** Standing has to be proven, from fresh positions; everything else counts as moving (#719, P1). */
import { expireMotion, FRESH_MS, resumeMotion, trackMotion, UNKNOWN_MOTION, type MotionTrack } from '../../src/ride/rideMotion';

const EDGE = 5 / 3.6; // 5 km/h
type Look = { north?: number; speed?: number | null; accuracy?: number | null; distance?: number; taken?: number };

let track: MotionTrack;
beforeEach(() => {
  track = UNKNOWN_MOTION;
});

/** One look at second `s`; `taken`: the time the position itself carries. */
function look(s: number, { north = 0, speed = 0, accuracy = 5, distance = 0, taken = s }: Look = {}): boolean {
  const coords = { latitude: 52 + (north / 6371e3) * (180 / Math.PI), longitude: 21, accuracy, speed };
  track = trackMotion(track, { coords, timestamp: 1_700_000_000_000 + taken * 1000 }, distance, s * 1000);
  return track.standing;
}
/** Every 2 s from `from` to `to`; what was answered each time. */
function looks(from: number, to: number, at: (s: number) => Look = () => ({})): boolean[] {
  const answers: boolean[] = [];
  for (let s = from; s <= to; s += 2) answers.push(look(s, at(s)));
  return answers;
}
const stand = () => expect(looks(0, 10).at(-1)).toBe(true);

test('standing needs 8 s of fresh readings; the first one may be old and does not count', () => {
  expect(looks(0, 12)).toEqual([false, false, false, false, false, true, true]);
});

test.each<[string, (s: number) => Look]>([
  ['riding, although the distance stays at 0', (s) => ({ north: s * 4, speed: 4 })],
  ['riding, and the phone does not know the speed (0 on Android)', (s) => ({ north: s * 4, speed: 0 })],
  ['the distance grows, although the position stays', (s) => ({ distance: s * 4 })],
  ['at 5 km/h on one spot', () => ({ speed: EDGE })],
  ['walking', (s) => ({ north: s, speed: 1 })],
  ['a rough position', () => ({ accuracy: 21 })],
  ['no accuracy', () => ({ accuracy: null })],
  ['no speed', () => ({ speed: null })],
  ['an invalid speed (-1 on iOS)', () => ({ speed: -1 })],
  ['the phone repeats one old position', () => ({ taken: 0 })],
])('never standing: %s', (_name, at) => {
  expect(looks(0, 40, at)).not.toContain(true);
});

test('less than 6 m in 8 s is standing, 6 m is not', () => {
  expect(looks(0, 20, (s) => ({ distance: s * 0.7 })).at(-1)).toBe(true); // 5.6 m
  track = UNKNOWN_MOTION;
  expect(looks(0, 20, (s) => ({ distance: s * 0.76 })).at(-1)).toBe(false); // 6.1 m
});

test('from standing: 5 km/h has to last 3 s', () => {
  stand();
  expect(look(12, { speed: EDGE })).toBe(true);
  expect(look(14)).toBe(true); // one wrong speed is not riding
  expect(look(16, { speed: EDGE })).toBe(true);
  expect(look(18, { speed: EDGE })).toBe(true);
  expect(look(20, { speed: EDGE })).toBe(false);
});

test('from standing: a bicycle pushed slowly still stands, riding without a known speed does not', () => {
  stand();
  expect(looks(12, 30, (s) => ({ north: s - 10, speed: 1 }))).not.toContain(false);
  track = UNKNOWN_MOTION;
  stand();
  expect(looks(12, 18, (s) => ({ north: (s - 10) * 3, speed: 0 })).at(-1)).toBe(false);
});

test('without fresh readings nothing is known, whatever was before', () => {
  stand();
  const now = 10_000;
  expect(expireMotion(track, now + FRESH_MS).standing).toBe(true);
  expect(expireMotion(track, now + FRESH_MS + 1).standing).toBe(false);
  // The same, when the phone has nothing, only the old position or a rough one.
  for (const position of [null, { taken: 10 }, { accuracy: 60, taken: 16 }]) {
    track = UNKNOWN_MOTION;
    stand();
    if (position) expect(look(16, position)).toBe(false);
    else expect(trackMotion(track, null, 0, 16_000).standing).toBe(false);
  }
});

test('the first position after a gap begins anew: 8 s of what follows it are needed', () => {
  stand();
  expect(looks(130, 140, () => ({ north: 700 }))).toEqual([false, false, false, false, false, true]);
});

test('a position from much later than the last one begins anew also when the clock of the app stood still', () => {
  stand();
  expect(look(12, { taken: 80 })).toBe(false);
  expect(look(14, { taken: 82 })).toBe(false);
});

describe('after a break in looking, as with the screen off', () => {
  const back = (s: number) => {
    track = resumeMotion(track, s * 1000);
    return track.standing;
  };

  test('standing goes on, through the first position and until there are 8 s of new ones', () => {
    stand();
    expect(back(40)).toBe(true);
    expect(looks(40, 60)).not.toContain(false);
  });

  test('also when the first position is one from the middle of the break, and with a GPS that wandered', () => {
    stand();
    back(40);
    expect(look(40, { taken: 25, north: 9 })).toBe(true);
    expect(looks(42, 60, () => ({ north: 15 }))).not.toContain(false);
  });

  test('a riding speed ends it with the first new position', () => {
    stand();
    back(40);
    expect(look(40, { north: 150, speed: 6 })).toBe(false);
    expect(looks(42, 60, (s) => ({ north: 150 + (s - 40) * 6, speed: 6 }))).not.toContain(true);
  });

  test('riding without a known speed (0 on Android) ends it when 8 s of the way are known', () => {
    stand();
    back(40);
    expect(looks(40, 50, (s) => ({ north: 150 + (s - 40) * 4, speed: 0 })).at(-1)).toBe(false);
  });

  test('moving off later ends it as always', () => {
    stand();
    back(40);
    looks(40, 44);
    expect(looks(46, 50, () => ({ speed: 6 })).at(-1)).toBe(false);
  });

  test('a phone still silent for 5 s after it: nothing is known', () => {
    stand();
    back(40);
    expect(expireMotion(track, 40_000 + FRESH_MS).standing).toBe(true);
    expect(expireMotion(track, 40_000 + FRESH_MS + 1).standing).toBe(false);
    expect(look(46, { taken: 10 })).toBe(false); // only the old position again
  });

  test('who was not standing has to prove it from the beginning; a short break changes nothing', () => {
    looks(0, 6);
    expect(back(40)).toBe(false);
    expect(looks(40, 50)).toEqual([false, false, false, false, false, true]);
    const before = track;
    expect(resumeMotion(track, 53_000)).toBe(before);
  });
});

test('the phone clock set back: nothing is known until 8 s of the new time', () => {
  stand();
  expect(looks(12, 22, (s) => ({ taken: s - 3600 }))).toEqual([false, false, false, false, false, true]);
});
