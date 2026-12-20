/** The map of a saved ride shows the whole route (#540). */
import { fitRoute } from '../../src/utils/activityMetrics';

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
