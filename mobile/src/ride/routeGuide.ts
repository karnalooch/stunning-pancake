/**
 * Where the rider is against the route (#933): distance from the line, progress along it,
 * what is left to the end, on or off it. Pure: the screen feeds it positions (A0-2).
 */
import { M_PER_DEGREE, metresBetween, toSegment, type GuideRoute, type RoutePoint } from './gpxRoute';

export const OFF_ROUTE_M = 50;
export const BACK_ON_ROUTE_M = 30;
/** New positions in a row beyond the threshold before the rider is told. */
export const OFF_ROUTE_POSITIONS = 3;
const MAX_ACCURACY_M = 50;
/** Progress is searched near the last one first: a loop and a way back pass the same road. */
const WINDOW_BEHIND_M = 100;
const WINDOW_AHEAD_M = 500;
/** Places this close to the nearest one count as the same; the earliest one ahead is taken. */
const SAME_PLACE_M = 15;

type Edge = { a: RoutePoint; b: RoutePoint; startM: number; lengthM: number };
/** The box around some edges in a row, so that far ones need no measuring one by one. */
type Box = { from: number; to: number; south: number; north: number; west: number; east: number; mPerLon: number };
export type PreparedRoute = { edges: Edge[]; totalM: number; boxes: Box[] };
const BOX_EDGES = 50;
/** For rounding: a box is left out only when it is surely too far. */
const BOX_SPARE_M = 1;

export type GuideSample = { lat: number; lon: number; accuracyM: number | null };
export type GuideState = {
  off: boolean;
  farCount: number;
  /** The first position after the start or a return may be an old one. */
  skip: boolean;
  last: RoutePoint | null;
  alongM: number | null;
  remainingM: number | null;
  /** How far from the line the last judged position was. */
  distanceM: number | null;
};
export type GuideEvent = 'left' | 'returned' | null;

export function prepareRoute({ segments }: GuideRoute): PreparedRoute {
  const edges: Edge[] = [];
  let totalM = 0;
  for (const points of segments) {
    for (let i = 1; i < points.length; i += 1) {
      const a = points[i - 1]!;
      const b = points[i]!;
      const lengthM = metresBetween(a, b);
      edges.push({ a, b, startM: totalM, lengthM });
      totalM += lengthM;
    }
  }
  const boxes: Box[] = [];
  for (let from = 0; from < edges.length; from += BOX_EDGES) {
    const box: Box = { from, to: from, south: 90, north: -90, west: 180, east: -180, mPerLon: M_PER_DEGREE };
    for (; box.to < edges.length && box.to < from + BOX_EDGES; box.to += 1) {
      const { a, b } = edges[box.to]!;
      // Over the 180th meridian the edge lies outside of its own ends.
      const over = Math.abs(a.lon - b.lon) > 180;
      box.south = Math.min(box.south, a.lat, b.lat);
      box.north = Math.max(box.north, a.lat, b.lat);
      box.west = over ? -180 : Math.min(box.west, a.lon, b.lon);
      box.east = over ? 180 : Math.max(box.east, a.lon, b.lon);
      // As `toSegment` measures: by the latitude of the beginning of the edge.
      box.mPerLon = Math.min(box.mPerLon, M_PER_DEGREE * Math.cos((a.lat * Math.PI) / 180));
    }
    boxes.push(box);
  }
  return { edges, totalM, boxes };
}

/** No edge of the box is nearer than this. */
function atLeastM({ south, north, west, east, mPerLon }: Box, p: RoutePoint): number {
  const lat = Math.max(0, south - p.lat, p.lat - north);
  const around = (lon: number) => Math.min(Math.abs(p.lon - lon), 360 - Math.abs(p.lon - lon));
  const lon = p.lon >= west && p.lon <= east ? 0 : Math.min(around(west), around(east));
  return Math.hypot(lat * M_PER_DEGREE, lon * mPerLon) - BOX_SPARE_M;
}

export const initialGuideState = (): GuideState => ({
  off: false,
  farCount: 0,
  skip: true,
  last: null,
  alongM: null,
  remainingM: null,
  distanceM: null,
});

/** A pause or time in the background: the count starts again, what was told stays told. */
export const resetContinuity = (state: GuideState): GuideState => ({ ...state, farCount: 0, skip: true });

/** The index of the first edge that reaches `alongM`. */
function firstEdge(edges: Edge[], alongM: number): number {
  let low = 0;
  let high = edges.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (edges[middle]!.startM + edges[middle]!.lengthM < alongM) low = middle + 1;
    else high = middle;
  }
  return low;
}

type Place = { distanceM: number; alongM: number };

/**
 * Of the places about as near as the nearest one, the first at or ahead of `from`: on a way
 * there and back the progress then does not run backwards after the turn.
 */
function choose(places: Place[], from: number): Place {
  const nearest = places.reduce((best, x) => (x.distanceM < best.distanceM ? x : best));
  const close = places.filter((x) => x.distanceM <= nearest.distanceM + SAME_PLACE_M);
  const first = close.find((x) => x.alongM >= from) ?? nearest;
  // Of the edges around that place, the closest one.
  return close
    .filter((x) => x.alongM >= first.alongM && x.alongM <= first.alongM + SAME_PLACE_M)
    .reduce((best, x) => (x.distanceM < best.distanceM ? x : best), first);
}

/** The place on the route for the position: near the progress so far, else anywhere. */
function place(route: PreparedRoute, p: RoutePoint, alongM: number | null): Place {
  const measure = ({ a, b, startM, lengthM }: Edge): Place => {
    const { distanceM, share } = toSegment(p, a, b);
    return { distanceM, alongM: startM + share * lengthM };
  };
  if (alongM !== null) {
    const near: Place[] = [];
    for (let i = firstEdge(route.edges, alongM - WINDOW_BEHIND_M); i < route.edges.length; i += 1) {
      if (route.edges[i]!.startM > alongM + WINDOW_AHEAD_M) break;
      near.push(measure(route.edges[i]!));
    }
    const found = near.length > 0 ? choose(near, alongM) : null;
    if (found && found.distanceM <= OFF_ROUTE_M) return found;
  }
  // The whole route: the nearest box first, then only those `choose` could take a place from.
  const { boxes } = route;
  const measured = (box: Box) => route.edges.slice(box.from, box.to).map(measure);
  const nearestOf = (places: Place[], sofar: number) => places.reduce((m, x) => Math.min(m, x.distanceM), sofar);
  const bounds = boxes.map((box) => atLeastM(box, p));
  let first = 0;
  bounds.forEach((bound, i) => {
    if (bound < bounds[first]!) first = i;
  });
  const firstPlaces = measured(boxes[first]!);
  let nearestM = nearestOf(firstPlaces, Infinity);
  const places: Place[] = [];
  boxes.forEach((box, i) => {
    if (i !== first && bounds[i]! > nearestM + SAME_PLACE_M) return;
    const here = i === first ? firstPlaces : measured(box);
    nearestM = nearestOf(here, nearestM);
    places.push(...here);
  });
  return choose(places, alongM ?? 0);
}

export function guideStep(
  route: PreparedRoute,
  state: GuideState,
  { lat, lon, accuracyM }: GuideSample,
  paused = false,
): { state: GuideState; event: GuideEvent } {
  if (paused) return { state: resetContinuity(state), event: null };
  const same = state.last !== null && state.last.lat === lat && state.last.lon === lon;
  if (same || route.edges.length === 0) return { state, event: null };
  const next: GuideState = { ...state, last: { lat, lon } };
  if (state.skip) return { state: { ...next, skip: false }, event: null };
  // A poor position tells neither that the rider left nor that they came back.
  // Android says 0 when it does not know the accuracy.
  if (accuracyM === null || !(accuracyM > 0 && accuracyM <= MAX_ACCURACY_M)) return { state: next, event: null };
  const found = place(route, { lat, lon }, state.alongM);
  const on = found.distanceM < BACK_ON_ROUTE_M;
  const far = found.distanceM - accuracyM > OFF_ROUTE_M;
  next.distanceM = found.distanceM;
  // Away from the line there is no progress along it: the last one is kept.
  if (found.distanceM <= OFF_ROUTE_M) {
    next.alongM = found.alongM;
    next.remainingM = Math.max(0, route.totalM - found.alongM);
  }
  if (state.off) {
    return on ? { state: { ...next, off: false, farCount: 0 }, event: 'returned' } : { state: next, event: null };
  }
  next.farCount = far ? state.farCount + 1 : 0;
  if (next.farCount < OFF_ROUTE_POSITIONS) return { state: next, event: null };
  return { state: { ...next, off: true, farCount: 0 }, event: 'left' };
}
