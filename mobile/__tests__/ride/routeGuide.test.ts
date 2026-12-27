/** On the route or off it (#933). Only made-up lines, near 0°, 0°. */
import * as gpxRoute from '../../src/ride/gpxRoute';
import {
  guideStep,
  initialGuideState,
  prepareRoute,
  resetContinuity,
  type GuideEvent,
  type GuideState,
} from '../../src/ride/routeGuide';

const M = 1 / 111_320;
/** A place `east` and `north` metres from the start. */
const at = (east: number, north = 0) => ({ lat: north * M, lon: east * M });
const line = (...places: [number, number][]) => places.map(([e, n]) => at(e, n));
const prepared = (...segments: ReturnType<typeof line>[]) => prepareRoute({ name: null, segments });

const straight = prepared(line([0, 0], [2_000, 0]));

function ride(route = straight, accuracyM: number | null = 5) {
  let state: GuideState = initialGuideState();
  const events: GuideEvent[] = [];
  const to = (east: number, north = 0, own = accuracyM, paused = false) => {
    const step = guideStep(route, state, { ...at(east, north), accuracyM: own }, paused);
    state = step.state;
    if (step.event) events.push(step.event);
    return state;
  };
  return { to, events, state: () => state, back: () => (state = resetContinuity(state)) };
}

test('three new positions beyond 50 m: one signal; back under 30 m: one signal', () => {
  const r = ride();
  r.to(0); // the first one may be old
  r.to(100);
  r.to(120, 60);
  r.to(140, 60);
  expect(r.events).toEqual([]);
  r.to(160, 60);
  r.to(180, 90);
  r.to(200, 90);
  expect(r.events).toEqual(['left']);
  r.to(220, 40); // between the thresholds: still off
  expect(r.events).toEqual(['left']);
  r.to(240, 10);
  r.to(260, 0);
  expect(r.events).toEqual(['left', 'returned']);
});

test('one jump, a repeated position and the first position count for nothing', () => {
  const r = ride();
  r.to(0, 500);
  r.to(100);
  r.to(120, 80);
  r.to(140);
  r.to(160, 80);
  r.to(160, 80);
  r.to(160, 80);
  r.to(180, 80);
  expect(r.events).toEqual([]);
});

test('the accuracy is taken off the distance; a poor or unknown one is not counted', () => {
  const r = ride(straight, 20);
  r.to(0);
  for (const east of [100, 120, 140, 160]) r.to(east, 65);
  expect(r.events).toEqual([]);
  for (const east of [180, 200, 220]) r.to(east, 300, null);
  for (const east of [240, 260, 280]) r.to(east, 300, 60);
  expect(r.events).toEqual([]);
  for (const east of [300, 320, 340]) r.to(east, 80);
  expect(r.events).toEqual(['left']);
  r.to(360, 0, 60);
  expect(r.events).toEqual(['left']);
});

test.each([0, -1])('an accuracy of %p is unknown: not counted, neither off nor back', (unknown) => {
  const r = ride();
  r.to(0);
  for (const east of [100, 120, 140]) r.to(east, 300, unknown);
  expect(r.events).toEqual([]);
  expect(r.state().remainingM).toBeNull();
  for (const east of [160, 180, 200]) r.to(east, 80);
  r.to(220, 0, unknown);
  expect(r.events).toEqual(['left']);
});

test('a pause is silent and starts the count again; so does a return from the background', () => {
  const r = ride();
  r.to(0);
  r.to(100, 80);
  r.to(120, 80);
  for (const east of [140, 160, 180]) r.to(east, 80, 5, true);
  r.to(200, 80); // the first after the pause
  r.to(220, 80);
  r.to(240, 80);
  expect(r.events).toEqual([]);
  r.back();
  r.to(260, 80);
  r.to(280, 80);
  r.to(300, 80);
  expect(r.events).toEqual([]);
  r.to(320, 80);
  expect(r.events).toEqual(['left']);
  r.back();
  r.to(340, 0);
  expect(r.state().off).toBe(true);
});

test('what is left to the end, kept while away from the line', () => {
  const r = ride();
  r.to(0);
  expect(r.to(500).remainingM).toBeCloseTo(1_500, 0);
  expect(r.to(600, 200).remainingM).toBeCloseTo(1_500, 0);
});

test('a loop: at the start the whole way is left, not nothing', () => {
  const loop = prepared(line([0, 0], [500, 0], [500, 500], [0, 500], [0, 0]));
  const r = ride(loop);
  r.to(0, 1);
  expect(r.to(10, 0).remainingM).toBeCloseTo(1_990, 0);
  for (let e = 40; e <= 480; e += 40) r.to(e, 0);
  for (let n = 40; n <= 480; n += 40) r.to(500, n);
  for (let e = 460; e >= 0; e -= 40) r.to(e, 500);
  for (let n = 460; n >= 20; n -= 40) r.to(0, n);
  expect(r.state().remainingM).toBeCloseTo(20, 0);
});

test('there and back on the same road: the progress goes on after the turn', () => {
  const there = prepared(line([0, 0], [1_000, 0]).concat(line([0, 0])));
  const r = ride(there);
  r.to(0, 1);
  const left: number[] = [];
  for (let e = 40; e <= 1_000; e += 40) left.push(r.to(e).remainingM!);
  for (let e = 960; e >= 0; e -= 40) left.push(r.to(e).remainingM!);
  expect(left[0]).toBeCloseTo(1_960, 0);
  expect(left[left.length - 1]).toBeCloseTo(0, 0);
  expect(left.every((v, i) => i === 0 || v <= left[i - 1]! + 1)).toBe(true);
});

test('the gap between segments is no road', () => {
  const two = prepared(line([0, 0], [200, 0]), line([1_000, 0], [1_200, 0]));
  expect(two.totalM).toBeCloseTo(400, 0);
  const r = ride(two);
  r.to(0);
  for (const e of [500, 540, 580]) r.to(e);
  expect(r.events).toEqual(['left']);
  r.to(1_010);
  expect(r.events).toEqual(['left', 'returned']);
  expect(r.state().remainingM).toBeCloseTo(190, 0);
});

test('starting far from the route gives one signal after three positions', () => {
  const r = ride();
  for (const e of [0, 20, 40, 60, 80, 100]) r.to(e, 400);
  expect(r.events).toEqual(['left']);
  expect(r.state().remainingM).toBeNull();
});

describe('a long route is not measured edge by edge', () => {
  /** The same route in one box around the whole world: every edge is measured. */
  const inOneBox = (route: ReturnType<typeof prepared>) => ({
    ...route,
    boxes: [{ from: 0, to: route.edges.length, south: -90, north: 90, west: -180, east: 180, mPerLon: 0 }],
  });

  test('the answer is the same, also near the pole and over the 180th meridian', () => {
    let seed = 7;
    const chance = () => (seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647;
    const around = (lon: number) => ((lon + 540) % 360) - 180;
    for (const [lat0, lon0] of [[0, 0], [52, 179.99], [-70, -179.99], [88, 0]] as const) {
      let [lat, lon] = [lat0 as number, lon0 as number];
      const segments = [0, 1, 2].map(() =>
        Array.from({ length: 150 }, () => ({ lat: (lat += (chance() - 0.45) * 0.002), lon: around((lon += (chance() - 0.5) * 0.003)) })),
      );
      const route = prepareRoute({ name: null, segments });
      const whole = inOneBox(route);
      const places = segments.flat();
      let state = initialGuideState();
      for (let i = 0; i < 150; i += 1) {
        const near = places[Math.floor(chance() * places.length)]!;
        const off = (i % 3) * 0.01;
        const sample = { lat: near.lat + (chance() - 0.5) * off, lon: around(near.lon + (chance() - 0.5) * off), accuracyM: 5 };
        const step = guideStep(route, state, sample);
        expect(step).toEqual(guideStep(whole, state, sample));
        state = step.state;
      }
    }
  });

  test('off a route of 5000 points only a small part of it is measured', () => {
    const route = prepareRoute({
      name: null,
      segments: [Array.from({ length: 5_000 }, (_, i) => ({ lat: 1 + i * 0.0002, lon: 0.001 * Math.sin(i / 7) }))],
    });
    const measured = jest.spyOn(gpxRoute, 'toSegment');
    guideStep(route, { ...initialGuideState(), skip: false }, { lat: 1.5, lon: 0.005, accuracyM: 5 });
    expect(measured.mock.calls.length).toBeLessThan(500);
    expect(measured.mock.calls.length).toBeGreaterThan(0);
    measured.mockRestore();
  });
});
