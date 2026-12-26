/**
 * New views of the ride screen (#719), switched on in PRs of their own.
 *
 * The configurable grid stays off until P8a, the map until P8b.
 */
export const RIDE_GRID_ENABLED: boolean = false;

/**
 * This version of the app can draw a map on the ride screen. It is not the rider's own switch of
 * maps: with maps switched off, or after a crash of the map, its screen still shows.
 */
export const RIDE_MAP_ENABLED: boolean = false;
