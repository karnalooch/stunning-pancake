/**
 * 4VELO MapLibre style authority.
 *
 * Default runtime style is a repository-owned Maputnik-editable fork of
 * OpenFreeMap Liberty. A deployment may override it with an explicitly
 * configured compliant style URL without changing application code.
 */

export const DEFAULT_RIDE_MAP_ZOOM = 15;

/** The two levels of the map of the ride screen (#719). */
export const RIDE_MAP_ZOOM = { near: 16, far: 15 } as const;
/** How far two fingers may go (#964). */
export const RIDE_MAP_ZOOM_RANGE = { min: 12, max: 18 } as const;

export const OPENFREEMAP_LIBERTY_STYLE_URL =
  'https://tiles.openfreemap.org/styles/liberty';

export const RIDE_ROUTE_COLOR = '#1F4E5F';
export const RIDE_ROUTE_CASING_COLOR = '#FBF3E2';
export const RIDE_ROUTE_NIGHT_COLOR = '#FFE0A6';
export const RIDE_ROUTE_NIGHT_CASING_COLOR = '#14181B';
export const RIDE_ROUTE_START_COLOR = '#456127';
export const RIDE_ROUTE_END_COLOR = '#8E2921';
/** The route from a file (#933), under the line ridden and unlike it. */
export const RIDE_GUIDE_COLOR = '#8A3FA0';
export const RIDE_GUIDE_NIGHT_COLOR = '#7FC8FF';
/** The rider while the way they go is not known: a dot in the blue of the arrow. */
export const RIDE_POSITION_COLOR = '#3B82F6';
export const RIDE_POSITION_RING_COLOR = '#FFFFFF';

// eslint-disable-next-line @typescript-eslint/no-require-imports
export const MAP_STYLE_4VELO = require('../../assets/map/4velo-ride-v1.json') as object;

// eslint-disable-next-line @typescript-eslint/no-require-imports
export const MAP_STYLE_4VELO_NIGHT = require('../../assets/map/4velo-ride-night-v1.json') as object;

/**
 * The map of the ride screen leans, and buildings standing on it would cover the way (#964): they lie
 * flat there at every zoom.
 */
function withFlatBuildings(style: object): object {
  const { layers } = style as { layers: { id: string; maxzoom?: number }[] };
  return {
    ...style,
    layers: layers
      .filter(({ id }) => id !== 'building-3d')
      .map((layer) => {
        if (layer.id !== 'building') return layer;
        const { maxzoom: _maxzoom, ...always } = layer;
        return always;
      }),
  };
}
export const RIDE_SCREEN_STYLE = withFlatBuildings(MAP_STYLE_4VELO);
export const RIDE_SCREEN_STYLE_NIGHT = withFlatBuildings(MAP_STYLE_4VELO_NIGHT);

/** A configured style is used as it is, by day and by night. */
export function resolveRideMapStyle(night = false, rideScreen = false): string | object {
  const configured = process.env.EXPO_PUBLIC_MAP_STYLE_URL?.trim();
  if (configured) return configured;
  if (rideScreen) return night ? RIDE_SCREEN_STYLE_NIGHT : RIDE_SCREEN_STYLE;
  return night ? MAP_STYLE_4VELO_NIGHT : MAP_STYLE_4VELO;
}
