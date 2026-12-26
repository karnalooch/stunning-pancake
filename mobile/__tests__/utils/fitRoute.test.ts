/** The map of a saved ride shows the whole route (#540). */
import { fitRoute, routeOnTile } from '../../src/utils/activityMetrics';

/** Where a place lies on a Web Mercator map of 512-point tiles, from its top left corner. */
function onMap(place: [number, number], view: ReturnType<typeof fitRoute>, width: number, height: number) {
  const world = 512 * 2 ** view.zoom;
  const x = (lon: number) => ((lon + 180) / 360) * world;
  const y = (lat: number) => {
    const rad = (lat * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * world;
  };
  return [x(place[0]) - x(view.center[0]) + width / 2, y(place[1]) - y(view.center[1]) + height / 2] as const;
}

test.each<[string, [number, number][]]>([
  ['a loop', [[21, 52], [21.03, 52.02], [21.01, 52.04]]],
  ['a long way east', [[17, 51], [23, 51.01]]],
  ['a long way north', [[21, 49], [21.02, 54]]],
  ['a short ride', [[21, 52], [21.001, 52.001]]],
  ['south of the equator', [[-58.4, -34.6], [-58.3, -34.7]]],
])('%s fits with room around it', (_name, route) => {
  for (const [width, height] of [[285, 280], [320, 232], [404, 280]] as const) {
    const view = fitRoute(route, width, height);
    for (const place of route) {
      const [x, y] = onMap(place, view, width, height);
      expect(x).toBeGreaterThanOrEqual(27.9);
      expect(x).toBeLessThanOrEqual(width - 27.9);
      expect(y).toBeGreaterThanOrEqual(27.9);
      expect(y).toBeLessThanOrEqual(height - 51.9); // above the source of the map
    }
  }
});

test('a ride in one place: the closest view, no broken numbers', () => {
  const view = fitRoute([[21, 52], [21, 52]], 320, 280);
  expect(view.zoom).toBe(16);
  expect(view.center[0]).toBeCloseTo(21, 6);
  expect(view.center[1]).toBeCloseTo(52, 3);
});

describe('the route drawn without a map', () => {
  type Parts = ReturnType<typeof routeOnTile>;
  const inside = (parts: Parts) =>
    parts.flat().every(([x, y]) => x >= 27.9 && x <= 320 - 27.9 && y >= 27.9 && y <= 150 - 27.9);
  const spread = (parts: Parts, axis: 0 | 1) => {
    const values = parts.flat().map((point) => point[axis]);
    return Math.max(...values) - Math.min(...values);
  };

  test('the whole of it, north at the top and east on the right', () => {
    const parts = routeOnTile([[21, 52], [21.1, 52.02]], 320, 150);
    expect(parts).toHaveLength(1);
    const [start, end] = parts[0]!;
    expect(start[0]).toBeCloseTo(28);
    expect(end[0]).toBeCloseTo(292);
    expect(end[1]).toBeLessThan(start[1]);
    expect(inside(parts)).toBe(true);
  });

  test('a winding ride: one line from the first place to the last, close to every place', () => {
    const ride = Array.from({ length: 5000 }, (_, i): [number, number] => [21 + i / 1e5, 52 + Math.sin(i / 300) / 200]);
    const parts = routeOnTile(ride, 320, 150);
    expect(parts.length).toBeLessThanOrEqual(400);
    parts.slice(1).forEach(([from], i) => expect(from).toEqual(parts[i]![1]));
    expect(spread(parts, 0)).toBeCloseTo(264);
    expect(inside(parts)).toBe(true);
  });

  test('many laps: few parts and still the whole loop', () => {
    const laps = Array.from({ length: 20_000 }, (_, i): [number, number] => [
      21 + Math.cos(i / 20) / 100 + Math.sin(i * 7) / 20_000,
      52 + Math.sin(i / 20) / 200,
    ]);
    const parts = routeOnTile(laps, 320, 150);
    expect(parts.length).toBeLessThanOrEqual(400);
    expect(parts.length).toBeGreaterThan(20);
    expect(spread(parts, 1)).toBeGreaterThan(90);
    expect(inside(parts)).toBe(true);
  });

  test('one place is a dot in the middle; nothing gives nothing', () => {
    const parts = routeOnTile([[21, 52], [21, 52]], 320, 150);
    expect(parts).toHaveLength(1);
    for (const [x, y] of parts[0]!) {
      expect(x).toBeCloseTo(160);
      expect(y).toBeCloseTo(75);
    }
    expect(routeOnTile([], 320, 150)).toEqual([]);
  });
});
