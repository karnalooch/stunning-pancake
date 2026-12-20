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

/** Centre and zoom that show the whole route on a map of the given size (Web Mercator). */
export function fitRoute(
  route: [number, number][],
  width: number,
  height: number,
): { center: [number, number]; zoom: number } {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [lon, lat] of route) {
    const x = (lon + 180) / 360;
    const y = 0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  const scale = Math.min(
    (width - 2 * FIT_MARGIN.side) / (right - left),
    (height - FIT_MARGIN.top - FIT_MARGIN.bottom) / (bottom - top),
  );
  // One place gives an endless scale: the closest view then.
  const zoom = Math.min(FIT_MAX_ZOOM, Math.max(0, Math.log2(scale / MAP_WORLD)));
  const shift = (FIT_MARGIN.bottom - FIT_MARGIN.top) / 2 / (MAP_WORLD * 2 ** zoom);
  const y = (top + bottom) / 2 + shift;
  return {
    center: [
      ((left + right) / 2) * 360 - 180,
      (Math.atan(Math.sinh(2 * Math.PI * (0.5 - y))) * 180) / Math.PI,
    ],
    zoom,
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
