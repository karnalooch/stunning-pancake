export function formatDurationSeconds(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value < 0) return '—';
  const total = Math.round(value);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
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

/** A tile of the map at zoom 0, in points. */
const MAP_WORLD = 512;
const FIT_MARGIN = 28;
const FIT_MAX_ZOOM = 16;

/** Centre and zoom that show the whole route on a map of the given size (Web Mercator). */
export function fitRoute(
  route: [number, number][],
  width: number,
  height: number,
): { center: [number, number]; zoom: number } {
  const xs = route.map(([lon]) => (lon + 180) / 360);
  const ys = route.map(([, lat]) => 0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI));
  const range = (values: number[]) =>
    values.reduce(([min, max], value) => [Math.min(min, value), Math.max(max, value)], [Infinity, -Infinity]);
  const [left, right] = range(xs) as [number, number];
  const [top, bottom] = range(ys) as [number, number];
  const scale = Math.min(
    (width - 2 * FIT_MARGIN) / (right - left),
    (height - 2 * FIT_MARGIN) / (bottom - top),
  );
  const midY = (top + bottom) / 2;
  return {
    center: [
      ((left + right) / 2) * 360 - 180,
      (Math.atan(Math.sinh(2 * Math.PI * (0.5 - midY))) * 180) / Math.PI,
    ],
    // Standing in one place divides by zero: the closest view then.
    zoom: Math.min(FIT_MAX_ZOOM, Math.max(0, Math.log2(scale / MAP_WORLD))),
  };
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
