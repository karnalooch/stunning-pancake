/* eslint-env jest */
/** The climb of a ride out of noisy GPS altitudes (#500). All tracks here are made up. */
import { countElevation, ELEVATION, type AltitudeSample, type ElevationState } from '../../src/services/rideElevation';

const M = (metres: number) => (metres / 6_371_000) * (180 / Math.PI);
interface Place { north: number; east?: number; altitude: number | null; accuracyM?: number; altitudeAccuracy?: number | null }
const at = ({ north, east = 0, altitude, accuracyM = 4, altitudeAccuracy }: Place): AltitudeSample => ({
  lat: 52 + M(north), lon: 21 + M(east) / Math.cos((52 * Math.PI) / 180), accuracyM, altitude, altitudeAccuracy,
});

function gainOf(track: Place[]): number {
  let gain = 0;
  let state: ElevationState | undefined;
  for (const place of track) ({ gainM: gain, state } = countElevation(gain, state, at(place)));
  return gain;
}

/** The same numbers in every run. */
function randomFrom(seed: number): () => number {
  let x = seed;
  const uniform = () => {
    x = (x * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return (x + 1) / 4_294_967_297;
  };
  return () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
}
/** GPS error: it wanders slowly by `size` metres, with `jitter` on top. A position every 2 s. */
function wander(normal: () => number, size: number, seconds: number, jitter: number): () => number {
  const keep = Math.exp(-2 / seconds);
  let error = normal() * size;
  return () => {
    error = error * keep + normal() * size * Math.sqrt(1 - keep * keep);
    return error + normal() * jitter;
  };
}
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const track = (points: number, place: (i: number) => Place) => Array.from({ length: points }, (_, i) => place(i));
/** 25 km/h along a road of the given altitude. */
const road = (seed: number, km: number, altitude: (metres: number) => number) => {
  const error = wander(randomFrom(seed), 1, 60, 0.5);
  return track(Math.round((km * 1000) / 14), (i) => ({ north: i * 14, altitude: altitude(i * 14) + error() }));
};
const rawSum = (places: Place[]) =>
  places.reduce((sum, p, i) => sum + (i ? Math.max(0, p.altitude! - places[i - 1]!.altitude!) : 0), 0);

describe('noise is not a climb', () => {
  test.each(SEEDS)('an hour of standing (%i)', (seed) => {
    const normal = randomFrom(seed);
    const [x, y, up] = [wander(normal, 3, 120, 1), wander(normal, 3, 120, 1), wander(normal, 3, 120, 1)];
    const places = track(1800, () => ({ north: x(), east: y(), altitude: 180 + up(), accuracyM: 5 }));
    expect(rawSum(places)).toBeGreaterThan(500);
    expect(gainOf(places)).toBeLessThan(2);
  });

  test.each(SEEDS)('half an hour of walking about a flat (%i)', (seed) => {
    const normal = randomFrom(seed);
    // As on a phone indoors: an error of 22 m, and steps all shorter than it.
    const [x, y, up] = [wander(normal, 8, 200, 2), wander(normal, 8, 200, 2), wander(normal, 5, 90, 1.5)];
    const places = track(900, () => ({ north: x(), east: y(), altitude: 180 + up(), accuracyM: 22, altitudeAccuracy: 15 }));
    expect(rawSum(places)).toBeGreaterThan(500);
    expect(gainOf(places)).toBeLessThan(6);
  });

  test.each(SEEDS)('10 km of a flat road (%i)', (seed) => {
    const places = road(seed, 10, () => 180);
    expect(rawSum(places)).toBeGreaterThan(150);
    expect(gainOf(places)).toBeLessThan(12);
  });
});

describe('a climb is counted', () => {
  test.each([
    ['5%', 1], ['2%', 2.5], ['1%', 5], ['0.5%', 10],
  ])('50 m up evenly, %s', (_slope, km) => {
    for (const seed of SEEDS) {
      // Flat before and after it.
      const gain = gainOf(road(seed, km + 1, (m) => 180 + 50 * Math.min(1, Math.max(0, (m - 500) / (km * 1000)))));
      expect(gain).toBeGreaterThan(45);
      expect(gain).toBeLessThan(60);
    }
  });

  test('ten hills of 20 m', () => {
    for (const seed of SEEDS) {
      const gain = gainOf(road(seed, 10, (m) => 190 - 10 * Math.cos((2 * Math.PI * m) / 1000)));
      expect(gain).toBeGreaterThan(175);
      expect(gain).toBeLessThan(210);
    }
  });

  test('a descent adds nothing', () => {
    for (const seed of SEEDS) expect(gainOf(road(seed, 5, (m) => 300 - m / 50))).toBeLessThan(6);
  });

  test('with a poor altitude a long climb is still there', () => {
    const places = road(1, 6, (m) => 180 + 50 * Math.min(1, m / 5000)).map((p) => ({ ...p, altitudeAccuracy: 60 }));
    expect(gainOf(places)).toBeGreaterThan(42);
    expect(gainOf(places)).toBeLessThan(55);
  });
});

describe('the worse the phone knows, the more way it takes', () => {
  test('the error of the position', () => {
    const steps = (accuracyM: number) => {
      let state: ElevationState | undefined;
      const places = new Set<number>();
      for (let i = 0; i <= 100; i += 1) {
        ({ state } = countElevation(0, state, at({ north: i * 11, altitude: 180, accuracyM })));
        places.add(state!.lat);
      }
      return places.size - 1;
    };
    // 1100 m with a position every 11 m: a look at the altitude every 33, 33, 55 and 110 m.
    expect([steps(4), steps(15), steps(25), steps(50)]).toEqual([33, 33, 20, 10]);
  });

  test('the error of the altitude', () => {
    // Hills of 16 m every 400 m.
    const gain = (altitudeAccuracy: number | null | undefined) =>
      gainOf(track(700, (i) => ({ north: i * 14, altitude: 180 + 8 * Math.sin((2 * Math.PI * i * 14) / 400), altitudeAccuracy })));
    expect(gain(10)).toBeGreaterThan(100);
    expect(gain(3)).toBe(gain(10));
    expect(gain(null)).toBe(gain(10));
    expect(gain(undefined)).toBe(gain(10));
    expect(gain(40)).toBeLessThan(10);
  });
});

describe('wild values', () => {
  const flat = (change: (i: number) => number | null) =>
    track(400, (i) => ({ north: i * 14, altitude: change(i) === null ? null : 180 + change(i)! }));
  test.each([15, 18, 20, -18])('a jump of %i m is left out', (jump) => {
    expect(gainOf(flat((i) => (i === 200 ? jump : 0)))).toBe(0);
    expect(gainOf(flat((i) => (i >= 200 && i < 204 ? jump : 0)))).toBeLessThan(1);
    expect(gainOf(flat((i) => (i >= 200 ? jump : 0)))).toBeLessThan(1);
    expect(gainOf(flat((i) => (i === 0 ? jump : 0)))).toBe(0);
  });

  test.each([0, null, undefined, NaN])('180, %p, 180: an unknown altitude is passed over', (unknown) => {
    expect(gainOf([180, unknown, 180].map((altitude, i) => ({ north: i * 100, altitude: altitude as number })))).toBe(0);
    const often = track(400, (i) => ({ north: i * 14, altitude: i % 3 ? 180 : (unknown as number) }));
    expect(gainOf(often)).toBe(0);
    expect(gainOf(track(50, (i) => ({ north: i * 14, altitude: unknown as number })))).toBe(0);
  });
});

test.each([
  null, 7, 'x', {}, [], { lat: 52, lon: 21 }, { lat: 52, lon: 21, recent: [] }, { lat: 52, lon: 21, recent: ['a'] },
  { lat: null, lon: 21, recent: [180] }, { lat: 52, lon: 21, recent: [180, 180, 180], median: 180, smooth: null, turn: 1 },
])('a damaged state %j begins anew and keeps the metres', (damaged) => {
  expect(countElevation(12, damaged, at({ north: 5, altitude: 180 }))).toEqual({
    gainM: 12, state: { lat: expect.any(Number), lon: expect.any(Number), recent: [180] },
  });
});

test('the state stays small', () => {
  let state: ElevationState | undefined;
  for (const place of road(1, 5, () => 180)) ({ state } = countElevation(0, state, at(place)));
  expect(state!.recent).toHaveLength(ELEVATION.MEDIAN_OF);
  expect(JSON.stringify(state).length).toBeLessThan(350);
});
