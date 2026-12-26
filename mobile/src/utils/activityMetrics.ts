export function formatDurationSeconds(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value < 0) return '—';
  const total = Math.round(value);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
}

/**
 * The part of the ride time that goes with the recorded distance. Null when the phone did
 * not record a part of the ride and nobody knows for how long: an average would be false.
 */
export function recordedSeconds(
  rideS: number | null | undefined,
  gapM: number,
  gapS: number | undefined,
): number | null {
  if (rideS == null || !(gapM > 0)) return rideS ?? null;
  return gapS !== undefined && gapS < rideS ? rideS - gapS : null;
}

export function averageSpeedKmh(
  distanceMeters: number | null | undefined,
  durationSeconds: number | null | undefined,
): number | null {
  const distance = Number(distanceMeters);
  const duration = Number(durationSeconds);
  if (!Number.isFinite(distance) || distance < 0 || !Number.isFinite(duration) || duration <= 0) {
    return null;
  }
  return (distance / 1000) / (duration / 3600);
}

/** Side of the whole world on the map at zoom 0, in points. */
const MAP_WORLD = 512;
/** Room around the route; more at the bottom, where the source of the map is written. */
const FIT_MARGIN = { side: 28, top: 28, bottom: 52 };
const FIT_MAX_ZOOM = 16;
/** Room around a route drawn without a map: no source is written under it. */
const LINE_MARGIN = { side: 28, top: 28, bottom: 28 };
/** The parts of that line: how long the shortest may be, in points, and how many are enough. */
const LINE_STEP = 2;
const LINE_MAX_STEP = 12;
const LINE_MAX_PARTS = 400;

/** Place on the whole world drawn as a square with the side 1 (Web Mercator). */
function onWorld([lon, lat]: [number, number]): [number, number] {
  return [(lon + 180) / 360, 0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI)];
}

/** Centre and zoom that show the whole route on a map of the given size (Web Mercator). */
export function fitRoute(
  route: [number, number][],
  width: number,
  height: number,
  margin = FIT_MARGIN,
): { center: [number, number]; zoom: number } {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const point of route) {
    const [x, y] = onWorld(point);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  const scale = Math.min(
    (width - 2 * margin.side) / (right - left),
    (height - margin.top - margin.bottom) / (bottom - top),
  );
  // One place gives an endless scale: the closest view then.
  const zoom = Math.min(FIT_MAX_ZOOM, Math.max(0, Math.log2(scale / MAP_WORLD)));
  const shift = (margin.bottom - margin.top) / 2 / (MAP_WORLD * 2 ** zoom);
  const y = (top + bottom) / 2 + shift;
  return {
    center: [
      ((left + right) / 2) * 360 - 180,
      (Math.atan(Math.sinh(2 * Math.PI * (0.5 - y))) * 180) / Math.PI,
    ],
    zoom,
  };
}

type TilePoint = [number, number];

/**
 * The whole route as straight parts on a tile of the given size, few enough to draw each as a
 * view. A part that lies on one already there, as in the next lap, is left out; a route that
 * still has too many gets longer parts.
 */
export function routeOnTile(route: [number, number][], width: number, height: number): [TilePoint, TilePoint][] {
  if (!route.length) return [];
  const { center, zoom } = fitRoute(route, width, height, LINE_MARGIN);
  const [middleX, middleY] = onWorld(center);
  const scale = MAP_WORLD * 2 ** zoom;
  const points = route.map((point): TilePoint => {
    const [x, y] = onWorld(point);
    return [(x - middleX) * scale + width / 2, (y - middleY) * scale + height / 2];
  });
  let parts: [TilePoint, TilePoint][] = [];
  for (let step = LINE_STEP; step <= LINE_MAX_STEP; step *= 1.5) {
    parts = partsOf(points, step);
    if (parts.length <= LINE_MAX_PARTS) break;
  }
  return parts;
}

function partsOf(points: TilePoint[], step: number): [TilePoint, TilePoint][] {
  const place = ([x, y]: TilePoint) => `${Math.round(x / step)}:${Math.round(y / step)}`;
  const drawn = new Set<string>();
  const parts: [TilePoint, TilePoint][] = [];
  let from = points[0]!;
  points.forEach((to, i) => {
    const last = i === points.length - 1;
    if (!last && Math.hypot(to[0] - from[0], to[1] - from[1]) < step) return;
    const key = [place(from), place(to)].sort().join(' ');
    if (!drawn.has(key)) {
      drawn.add(key);
      parts.push([from, to]);
    }
    from = to;
  });
  return parts;
}

export function routeViewport(route: [number, number][]): {
  center: [number, number] | null;
  zoom: number;
} {
  if (route.length === 0) return { center: null, zoom: 13 };

  let minLon = route[0]![0];
  let maxLon = route[0]![0];
  let minLat = route[0]![1];
  let maxLat = route[0]![1];

  for (const [lon, lat] of route) {
    minLon = Math.min(minLon, lon);
    maxLon = Math.max(maxLon, lon);
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
  }

  const span = Math.max(maxLon - minLon, maxLat - minLat);
  const zoom =
    span <= 0.002 ? 16 :
    span <= 0.005 ? 15 :
    span <= 0.015 ? 14 :
    span <= 0.04 ? 13 :
    span <= 0.1 ? 12 :
    span <= 0.25 ? 11 : 10;

  return {
    center: [(minLon + maxLon) / 2, (minLat + maxLat) / 2],
    zoom,
  };
}
