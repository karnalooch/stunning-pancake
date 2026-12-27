/** The line behind the rider on the ride map (#719, P6b). All places are made up. */
import {
  EMPTY_TRAIL,
  MAX_TRAIL_POINTS,
  readTrail,
  type RideTrail,
  type TrailPoint,
  type TrailReading,
} from '../../src/ride/rideTrail';

/** About `m` metres north of the start of the made-up ride. */
const at = (m: number): TrailPoint => [21, 52 + m / 111_320];

function rider() {
  let trail: RideTrail = EMPTY_TRAIL;
  let now = 1_000;
  const read = (coord: TrailPoint | null, reading: Partial<TrailReading> = {}, afterMs = 2_000) => {
    now += afterMs;
    return (trail = readTrail(trail, { coord, paused: false, gpsSignal: true, ...reading }, now));
  };
  /** The segments as metres north. */
  const line = () => trail.segments.map((segment) => segment.map(([, lat]) => Math.round((lat - 52) * 111_320)));
  return { read, line, get: () => trail };
}

test('the first position waits for a GPS signal; a later loss of it takes nothing away', () => {
  const { read, line } = rider();
  const old = at(0);
  expect(read(old, { gpsSignal: false }).position).toBeNull();
  // The same reading, now with a signal.
  expect(read(old).position).toEqual(old);
  expect(read(at(10), { gpsSignal: false }).position).toEqual(at(10));
  expect(line()).toEqual([[10]]);
});

test('a point stored before the start of the app places the map and is no part of the line', () => {
  const { read, line } = rider();
  const old = at(0);
  read(old, { gpsSignal: false });
  expect(read(old).position).toEqual(old);
  read(at(100));
  read(at(110));
  expect(line()).toEqual([[100, 110]]);
});

test('on a pause the last point of the ride is enough and draws no line', () => {
  const { read, line } = rider();
  expect(read(at(0), { paused: true, gpsSignal: false }).position).toEqual(at(0));
  expect(line()).toEqual([]);
  // After the resume the screen still holds that point.
  read(at(0));
  read(at(40));
  read(at(50));
  expect(line()).toEqual([[40, 50]]);
});

test('the same value in a new array moves nothing and stays in the segment', () => {
  const { read, line } = rider();
  const first = read(at(0));
  const second = read(at(0));
  expect(second.position).toBe(first.position);
  expect(second.segments).toBe(first.segments);
  // Standing for a minute is read all the time, so it is no gap.
  for (let i = 0; i < 30; i += 1) read(at(0));
  read(at(20));
  expect(line()).toEqual([[0, 20]]);
});

test('a render without a new reading does not count as one', () => {
  const { read, line } = rider();
  const coord = at(0);
  read(coord);
  read(coord, {}, 5_000);
  read(at(20), {}, 2_000);
  expect(line()).toEqual([[0], [20]]);
});

test.each([
  [6_000, [[0, 20]]],
  [6_001, [[0], [20]]],
])('a reading %i ms after the last one', (afterMs, segments) => {
  const { read, line } = rider();
  read(at(0));
  read(at(20), {}, afterMs);
  expect(line()).toEqual(segments);
});

test('after 20 s in the background the old value, then a new one 100 m on, make two segments', () => {
  const { read, line } = rider();
  read(at(0));
  read(at(30));
  read(at(30), {}, 20_000);
  read(at(130));
  read(at(140));
  expect(line()).toEqual([[0, 30], [130, 140]]);
});

test('a jump of more than 150 m ends the segment', () => {
  const { read, line } = rider();
  read(at(0));
  read(at(149));
  read(at(300));
  expect(line()).toEqual([[0, 149], [300]]);
});

test('a pause ends the segment also without a reading during it', () => {
  const { read, line } = rider();
  const coord = at(10);
  read(at(0));
  read(coord);
  read(coord, { paused: true });
  read(coord);
  read(at(20));
  expect(line()).toEqual([[0, 10], [20]]);
});

test('no position for a while keeps the map where it was and ends the segment', () => {
  const { read, line } = rider();
  read(at(0));
  expect(read(null).position).toEqual(at(0));
  read(at(0));
  read(at(20));
  expect(line()).toEqual([[0], [20]]);
});

test('at the limit every other point goes, and both ends of each segment stay', () => {
  const { read, line } = rider();
  for (let i = 0; i < 100; i += 1) read(at(i));
  read(at(100), { paused: true });
  const ends = () => line().map((segment) => [segment[0], segment.at(-1)]);
  for (let i = 0; i < MAX_TRAIL_POINTS; i += 1) read(at(1_000 + i));
  expect(line().flat().length).toBeLessThanOrEqual(MAX_TRAIL_POINTS);
  expect(line().flat().length).toBeGreaterThan(MAX_TRAIL_POINTS / 2 - 10);
  expect(ends()).toEqual([[0, 99], [1_000, 999 + MAX_TRAIL_POINTS]]);
});

test('with segments too short to thin, the oldest go', () => {
  const { read, get } = rider();
  for (let i = 0; i < MAX_TRAIL_POINTS + 5; i += 1) read(at(i * 200));
  expect(get().segments).toHaveLength(MAX_TRAIL_POINTS);
  expect(get().segments.at(-1)).toEqual([at((MAX_TRAIL_POINTS + 4) * 200)]);
});
