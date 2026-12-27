/**
 * Reads a GPX file into the line a rider follows (#933). Its own small reader: one pass over
 * the text, no XML library. A file is taken whole or refused with a code; nothing of its
 * content goes into an error.
 */

export type RoutePoint = { lat: number; lon: number };
/** Segments stay apart: the gap between two of them is not a way anybody rides. */
export type GuideRoute = { name: string | null; segments: RoutePoint[][] };

export type GpxRefusal =
  | 'tooBig'
  | 'encoding'
  | 'notGpx'
  | 'noTrack'
  | 'badCoordinates'
  | 'sparseRoute'
  | 'tooComplex';

/** `work` counts the distances measured while the line was simplified. */
export type GpxReading = { route: GuideRoute; work: number } | { refusal: GpxRefusal; work: number };

export const MAX_GPX_BYTES = 5 * 1024 * 1024;
export const MAX_ROUTE_POINTS = 5_000;
export const MAX_NAME_LENGTH = 80;
/** A planned route (`rtept`) with wider gaps only names turns: a straight line between them is no road. */
const MAX_ROUTE_POINT_GAP_M = 200;
/** How far the simplified line may be from the file; the second one only when the first leaves too much. */
const TOLERANCES_M = [5, 10];
/** Bounds the time of a hostile file (not timed on a phone); a long ordinary track needs far less. */
export const MAX_SIMPLIFY_WORK = 5_000_000;
/**
 * A long segment is simplified in pieces of this many points. A line with teeth of one height
 * makes Douglas–Peucker cut one point at a time: in pieces that stays cheap.
 */
const PIECE_POINTS = 500;
const MAX_DEPTH = 64;
export const M_PER_DEGREE = 111_320;

export function isRoutePoint(lat: unknown, lon: unknown): boolean {
  return (
    typeof lat === 'number' && typeof lon === 'number' && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
  );
}

/** Distance from `p` to the piece of line from `a` to `b`, and how far along it the closest place is. */
export function toSegment(p: RoutePoint, a: RoutePoint, b: RoutePoint): { distanceM: number; share: number } {
  const kx = M_PER_DEGREE * Math.cos((a.lat * Math.PI) / 180);
  const east = (lon: number) => ((((lon - a.lon + 540) % 360) + 360) % 360) - 180;
  const bx = east(b.lon) * kx;
  const by = (b.lat - a.lat) * M_PER_DEGREE;
  const px = east(p.lon) * kx;
  const py = (p.lat - a.lat) * M_PER_DEGREE;
  const length2 = bx * bx + by * by;
  const share = length2 === 0 ? 0 : Math.max(0, Math.min(1, (px * bx + py * by) / length2));
  return { distanceM: Math.hypot(px - share * bx, py - share * by), share };
}

export const metresBetween = (a: RoutePoint, b: RoutePoint) => toSegment(b, a, a).distanceM;

class Refused extends Error {
  constructor(readonly refusal: GpxRefusal) {
    super(refusal);
  }
}

const NUMBER = /^\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?\s*$/;
const ATTRIBUTE = /\s*([^\s=/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/y;
const ENTITY = /&(amp|lt|gt|quot|apos|#\d{1,7}|#x[0-9a-fA-F]{1,6});/g;
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const unescape = (text: string) =>
  text.replace(ENTITY, (whole, name: string) => {
    if (name[0] !== '#') return NAMED[name]!;
    const code = name[1] === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });

function cleanName(raw: string): string | null {
  // eslint-disable-next-line no-control-regex
  const name = raw.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim();
  return name ? Array.from(name.slice(0, 2 * MAX_NAME_LENGTH)).slice(0, MAX_NAME_LENGTH).join('') : null;
}

/** Where the tag that starts at `from` ends; a `>` inside a quoted value is not the end. */
function tagEnd(text: string, from: number): number {
  let quote = '';
  for (let i = from; i < text.length; i += 1) {
    const c = text[i];
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '>') return i;
    else if (c === '<') break;
  }
  throw new Refused('notGpx');
}

function after(text: string, end: string, from: number): number {
  const at = text.indexOf(end, from);
  if (at < 0) throw new Refused('notGpx');
  return at;
}

function pointOf(tag: string, from: number): RoutePoint {
  let lat: number | undefined;
  let lon: number | undefined;
  ATTRIBUTE.lastIndex = from;
  for (let found = ATTRIBUTE.exec(tag); found; found = ATTRIBUTE.exec(tag)) {
    const [, name, double, single] = found;
    if (name !== 'lat' && name !== 'lon') continue;
    const value = double ?? single ?? '';
    const number = NUMBER.test(value) ? Number(value) : NaN;
    if (name === 'lat') lat = number;
    else lon = number;
  }
  if (!isRoutePoint(lat, lon)) throw new Refused('badCoordinates');
  return { lat: lat!, lon: lon! };
}

type Found = { track: RoutePoint[][]; planned: RoutePoint[][]; name: string | null };

function scan(text: string): Found {
  const track: RoutePoint[][] = [];
  const planned: RoutePoint[][] = [];
  let trackName: string | null = null;
  let fileName: string | null = null;
  const open: string[] = [];
  /** Set while inside a <name> that counts; text and CDATA are collected into it. */
  let name: string[] | null = null;
  let rooted = false;
  let i = 0;
  while (i < text.length) {
    const start = text.indexOf('<', i);
    if (name && open[open.length - 1] === 'name') name.push(unescape(text.slice(i, start < 0 ? undefined : start)));
    if (start < 0) break;
    if (text.startsWith('<!--', start)) {
      i = after(text, '-->', start + 4) + 3;
    } else if (text.startsWith('<![CDATA[', start)) {
      const end = after(text, ']]>', start + 9);
      if (name) name.push(text.slice(start + 9, end));
      i = end + 3;
    } else if (text.startsWith('<?', start)) {
      i = after(text, '?>', start + 2) + 2;
    } else if (text.startsWith('<!', start)) {
      i = tagEnd(text, start + 2) + 1;
    } else {
      const end = tagEnd(text, start + 1);
      const closing = text[start + 1] === '/';
      const tag = text.slice(start + (closing ? 2 : 1), end);
      i = end + 1;
      let length = 0;
      while (length < tag.length && !' \t\r\n/'.includes(tag[length]!)) length += 1;
      const local = tag.slice(tag.lastIndexOf(':', length) + 1, length);
      if (closing) {
        if (open.pop() !== local) throw new Refused('notGpx');
        if (local === 'name' && name) {
          const value = cleanName(name.join(''));
          if (open[open.length - 1] === 'metadata') fileName ??= value;
          else trackName ??= value;
          name = null;
        }
        continue;
      }
      if (!rooted && local !== 'gpx') throw new Refused('notGpx');
      rooted = true;
      const parent = open[open.length - 1];
      if (local === 'trkseg' && parent === 'trk') track.push([]);
      else if (local === 'rte' && parent === 'gpx') planned.push([]);
      else if (local === 'trkpt' && parent === 'trkseg' && open[open.length - 2] === 'trk') {
        track[track.length - 1]?.push(pointOf(tag, length));
      }
      else if (local === 'rtept' && parent === 'rte') planned[planned.length - 1]?.push(pointOf(tag, length));
      if (tag.endsWith('/')) continue;
      if (local === 'name' && (parent === 'trk' || parent === 'rte' || parent === 'metadata')) name = [];
      open.push(local);
      if (open.length > MAX_DEPTH) throw new Refused('notGpx');
    }
  }
  // A file cut off in the middle would give a shorter route without a word.
  if (!rooted || open.length > 0) throw new Refused('notGpx');
  return { track, planned, name: trackName ?? fileName };
}

/** Douglas–Peucker without recursion: keeps the corners, every dropped point stays near the line. */
function simplify(points: RoutePoint[], toleranceM: number, spent: { work: number }): RoutePoint[] {
  const keep = new Uint8Array(points.length);
  const spans: [number, number][] = [];
  for (let from = 0; from < points.length - 1; from += PIECE_POINTS) {
    const to = Math.min(from + PIECE_POINTS, points.length - 1);
    keep[from] = 1;
    keep[to] = 1;
    spans.push([from, to]);
  }
  for (let span = spans.pop(); span; span = spans.pop()) {
    const [from, to] = span;
    spent.work += to - from - 1;
    if (spent.work > MAX_SIMPLIFY_WORK) throw new Refused('tooComplex');
    let worst = toleranceM;
    let at = -1;
    for (let i = from + 1; i < to; i += 1) {
      const { distanceM } = toSegment(points[i]!, points[from]!, points[to]!);
      if (distanceM > worst) {
        worst = distanceM;
        at = i;
      }
    }
    if (at < 0) continue;
    keep[at] = 1;
    spans.push([from, at], [at, to]);
  }
  return points.filter((_, i) => keep[i]);
}

function lineOf({ track, planned }: Found, spent: { work: number }): RoutePoint[][] {
  const distinct = (points: RoutePoint[]) =>
    points.filter((p, i) => i === 0 || p.lat !== points[i - 1]!.lat || p.lon !== points[i - 1]!.lon);
  const usable = (segments: RoutePoint[][]) => segments.map(distinct).filter((s) => s.length > 1);
  let segments = usable(track);
  if (segments.length === 0 && track.every((s) => s.length === 0)) {
    segments = usable(planned);
    const sparse = segments.some((s) => s.some((p, i) => i > 0 && metresBetween(s[i - 1]!, p) > MAX_ROUTE_POINT_GAP_M));
    if (sparse) throw new Refused('sparseRoute');
  }
  if (segments.length === 0) throw new Refused('noTrack');
  for (const tolerance of TOLERANCES_M) {
    const simple = segments.map((s) => simplify(s, tolerance, spent));
    if (simple.reduce((n, s) => n + s.length, 0) <= MAX_ROUTE_POINTS) return simple;
  }
  throw new Refused('tooComplex');
}

export function readGpxRoute(text: string): GpxReading {
  const spent = { work: 0 };
  try {
    // Never more characters than the file had bytes, so a longer text means a longer file.
    if (text.length > MAX_GPX_BYTES) throw new Refused('tooBig');
    // The phone reads a file as UTF-8; UTF-16 then comes out full of these.
    if (text.includes('\u0000') || text.startsWith('\ufffd')) throw new Refused('encoding');
    const found = scan(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
    return { route: { name: found.name, segments: lineOf(found, spent) }, work: spent.work };
  } catch (error) {
    // Anything unforeseen is a file we cannot read; its message could quote the file.
    return { refusal: error instanceof Refused ? error.refusal : 'notGpx', work: spent.work };
  }
}
