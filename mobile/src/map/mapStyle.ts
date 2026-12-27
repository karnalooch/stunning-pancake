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

// eslint-disable-next-line @typescript-eslint/no-require-imports
export const MAP_STYLE_4VELO = require('../../assets/map/4velo-ride-v1.json') as object;

// eslint-disable-next-line @typescript-eslint/no-require-imports
export const MAP_STYLE_4VELO_NIGHT = require('../../assets/map/4velo-ride-night-v1.json') as object;

/** A configured style is used as it is, by day and by night. */
export function resolveRideMapStyle(night = false): string | object {
  const configured = process.env.EXPO_PUBLIC_MAP_STYLE_URL?.trim();
  return configured || (night ? MAP_STYLE_4VELO_NIGHT : MAP_STYLE_4VELO);
}
