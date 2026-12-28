/** The way the rider goes, read from the line of the ride (#964). All places are made up. */
import { NO_TRAVEL, readTravel, turnDeg, type Travel } from '../../src/ride/travelBearing';
import type { TrailPoint } from '../../src/ride/rideTrail';

const M = 1 / 111_320;
/** Metres east and north of a made-up place. */
const at = (east: number, north: number): TrailPoint => [21 + (east * M) / Math.cos((52 * Math.PI) / 180), 52 + north * M];
/** The directions told while the points come one by one. */
function ride(points: TrailPoint[], start: Travel = NO_TRAVEL) {
  let travel = start;
  const told = points.map((_, i) => (travel = readTravel(travel, points.slice(0, i + 1))).deg);
  return { travel, told };
}
const straight = (from: number, to: number, step = 5) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
/** Always the same "random" numbers. */
function random(seed: number) {
  let a = seed;
  return () => {
    a = (a * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return a / 4_294_967_296;
  };
}

test('not known at the start, then the way ridden', () => {
  const { told } = ride(straight(0, 60).map((n) => at(0, n)));
  expect(told.slice(0, 4)).toEqual([null, null, null, null]);
  expect(told.at(-1)).toBe(0);
  expect(ride(straight(0, 60).map((n) => at(n, 0))).travel.deg).toBe(90);
  expect(ride(straight(0, 60).map((n) => at(-n, -n))).travel.deg).toBe(225);
});

test('a corner is told within 35 m, a turn back within 45 m', () => {
  const north = straight(0, 60).map((n) => at(0, n));
  expect(ride([...north, ...straight(5, 35).map((n) => at(n, 60))]).travel.deg).toBe(90);
  expect(ride([...north, ...straight(5, 45).map((n) => at(0, 60 - n))]).travel.deg).toBe(180);
});

test('over north the direction goes the short way: 359 to 1 is 2 degrees', () => {
  expect(turnDeg(359, 1)).toBe(2);
  expect(turnDeg(1, 359)).toBe(-2);
  // A small change is not shown, also across north.
  const before: Travel = { deg: 359, at: at(0, 0) };
  expect(readTravel(before, straight(0, 60).map((n) => at(n * Math.tan(Math.PI / 180), n)))).toMatchObject({ deg: 359 });
});

test('a slow curve is told although each of its steps is small', () => {
  let place: [number, number] = [0, 0];
  const curve = Array.from({ length: 80 }, (_, i) => {
    const deg = (i * Math.PI) / 180;
    place = [place[0] + 5 * Math.sin(deg), place[1] + 5 * Math.cos(deg)];
    return at(...place);
  });
  const { deg } = ride(curve).travel;
  expect(deg).toBeGreaterThan(68);
  expect(deg).toBeLessThan(80);
});

test('5 minutes of GPS that wanders 10 m around a standing rider do not turn the map', () => {
  for (let seed = 1; seed <= 200; seed += 1) {
    const next = random(seed);
    const ridden = straight(0, 60).map((n) => at(0, n));
    const { travel } = ride(ridden);
    // Told at the stop itself: the wandering is around that place.
    const stopped: Travel = { deg: travel.deg, at: ridden.at(-1)! };
    const wander = Array.from({ length: 150 }, () => {
      const angle = next() * 2 * Math.PI;
      const m = 10 * Math.sqrt(next());
      return at(m * Math.cos(angle), 60 + m * Math.sin(angle));
    });
    let now = stopped;
    wander.forEach((_, i) => (now = readTravel(now, [...ridden, ...wander.slice(0, i + 1)])));
    expect([seed, now.deg]).toEqual([seed, 0]);
  }
});

test('the same wandering from the start of a ride tells no direction', () => {
  for (let seed = 1; seed <= 200; seed += 1) {
    const next = random(seed);
    const wander = Array.from({ length: 150 }, () => {
      const angle = next() * 2 * Math.PI;
      const m = 10 * Math.sqrt(next());
      return at(m * Math.cos(angle), m * Math.sin(angle));
    });
    expect([seed, ride(wander).travel]).toEqual([seed, NO_TRAVEL]);
  }
});

test('after a stop with wandering GPS the new way is told', () => {
  const next = random(7);
  const wander = Array.from({ length: 100 }, () => at(20 * next() - 10, 60 + 20 * next() - 10));
  const points = [...straight(0, 60).map((n) => at(0, n)), ...wander, ...straight(5, 60).map((n) => at(n, 60))];
  expect(ride(points).travel.deg).toBeGreaterThan(75);
  expect(ride(points).travel.deg).toBeLessThan(105);
});

test('without a new position, and at the beginning of a new segment, nothing changes', () => {
  const { travel } = ride(straight(0, 60).map((n) => at(0, n)));
  expect(readTravel(travel, undefined)).toBe(travel);
  expect(readTravel(travel, [])).toBe(travel);
  expect(readTravel(travel, [at(300, 60)])).toBe(travel);
  expect(readTravel(travel, [at(300, 60), at(320, 60)])).toBe(travel);
  expect(readTravel(travel, [at(300, 60), at(320, 60), at(330, 60)]).deg).toBe(90);
});
