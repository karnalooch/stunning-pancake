/** The reader of GPX files (#933). Only made-up lines, near 0°, 0°. */
import { performance } from 'node:perf_hooks';
import {
  MAX_GPX_BYTES,
  MAX_ROUTE_POINTS,
  MAX_SIMPLIFY_WORK,
  readGpxRoute,
  toSegment,
  type RoutePoint,
} from '../../src/ride/gpxRoute';

/** About one metre in degrees at the equator. */
const M = 1 / 111_320;

const trkpt = ({ lat, lon }: RoutePoint) => `<trkpt lat="${lat}" lon="${lon}"><ele>1</ele></trkpt>`;
const gpx = (inner: string) => `<?xml version="1.0"?><gpx version="1.1">${inner}</gpx>`;
const track = (...segments: RoutePoint[][]) =>
  gpx(`<trk>${segments.map((s) => `<trkseg>${s.map(trkpt).join('')}</trkseg>`).join('')}</trk>`);
/** East along the equator, `step` metres apart. */
const straight = (count: number, step = 20, from = 0) =>
  Array.from({ length: count }, (_, i) => ({ lat: 0, lon: (from + i * step) * M }));
/** A saw with teeth `high` metres tall: a corner at every point. */
const saw = (count: number, high = 40) =>
  Array.from({ length: count }, (_, i) => ({ lat: (i % 2) * high * M, lon: i * 30 * M }));

function route(text: string) {
  const reading = readGpxRoute(text);
  if (!('route' in reading)) throw new Error(reading.refusal);
  return reading.route;
}
const refusal = (text: string) => {
  const reading = readGpxRoute(text);
  return 'refusal' in reading ? reading.refusal : 'accepted';
};

test('segments stay apart and a straight stretch keeps only its ends', () => {
  const found = route(track(straight(10), straight(10, 20, 5_000)));
  expect(found.segments.map((s) => s.length)).toEqual([2, 2]);
  expect(found.segments[1]![0]!.lon).toBeCloseTo(5_000 * M, 8);
});

test('prefixes of namespaces, comments, CDATA, a BOM, single quotes and extensions', () => {
  const text = `\ufeff<?xml version="1.0"?><!-- <trk> --><g:gpx xmlns:g="x" creator="a>b">
    <g:metadata><g:name>file</g:name></g:metadata>
    <g:wpt lat="1" lon="1"><g:name>a waypoint</g:name></g:wpt>
    <g:trk><g:name><![CDATA[Loop <1>]]> &amp; back&#33;</g:name><g:trkseg>
      <g:trkpt lon='${0 * M}' lat='0'/><!-- <g:trkpt lat="5" lon="5"/> -->
      <g:trkpt lat="0" lon="${100 * M}"><g:extensions><g:trkpt lat="9" lon="9"/></g:extensions></g:trkpt>
    </g:trkseg></g:trk></g:gpx>`;
  const found = route(text);
  expect(found.name).toBe('Loop <1> & back!');
  expect(found.segments).toEqual([[{ lat: 0, lon: 0 }, { lat: 0, lon: 100 * M }]]);
});

test('the name: of the track, else of the file, else none; never long', () => {
  const two = `<trkseg>${straight(2).map(trkpt).join('')}</trkseg>`;
  expect(route(gpx(`<metadata><name>file</name></metadata><trk>${two}</trk>`)).name).toBe('file');
  expect(route(gpx(`<trk>${two}</trk>`)).name).toBeNull();
  expect(route(gpx(`<trk><name>${'a'.repeat(500)}</name>${two}</trk>`)).name).toBe('a'.repeat(80));
});

test('a planned route is taken only with close points', () => {
  const rte = (points: RoutePoint[]) =>
    gpx(`<rte>${points.map((p) => `<rtept lat="${p.lat}" lon="${p.lon}"/>`).join('')}</rte>`);
  expect(route(rte(straight(5, 199))).segments[0]).toHaveLength(2);
  expect(refusal(rte(straight(5, 210)))).toBe('sparseRoute');
  // With a track in the file the planned route is not looked at.
  const both = `<rte><rtept lat="1" lon="1"/><rtept lat="2" lon="2"/></rte><trk><trkseg>${straight(2).map(trkpt).join('')}</trkseg></trk>`;
  expect(route(gpx(both)).segments[0]![1]!.lat).toBe(0);
});

test.each([
  ['', 'notGpx'],
  ['not a file', 'notGpx'],
  ['<kml><trk/></kml>', 'notGpx'],
  [gpx(''), 'noTrack'],
  [gpx('<trk><trkseg><trkpt lat="0" lon="0"/></trkseg></trk>'), 'noTrack'],
  [gpx('<trk><trkseg><trkpt lat="0" lon="0"/><trkpt lat="0" lon="0"/></trkseg></trk>'), 'noTrack'],
  [gpx('<wpt lat="0" lon="0"/>'), 'noTrack'],
  ['<gpx><trk><trkseg><trkpt lat="0" lon="0"/>', 'notGpx'],
  [`<gpx>${'<a>'.repeat(100)}`, 'notGpx'],
  ['<gpx><!-- never ends', 'notGpx'],
  ['<gpx a="never ends></gpx>', 'notGpx'],
  ['\ufffd\ufffd<\u0000g\u0000p\u0000x\u0000', 'encoding'],
])('%p is refused: %s', (text, code) => {
  expect(refusal(text)).toBe(code);
});

test.each([
  'lat="91" lon="0"',
  'lat="0" lon="181"',
  'lat="NaN" lon="0"',
  'lat="Infinity" lon="0"',
  'lat="1e999" lon="0"',
  'lat="0x1" lon="0"',
  'lat="" lon="0"',
  'lat="1,5" lon="0"',
  'lon="0"',
])('a point with %s refuses the whole file', (attributes) => {
  const good = straight(3).map(trkpt).join('');
  expect(refusal(gpx(`<trk><trkseg>${good}<trkpt ${attributes}/></trkseg></trk>`))).toBe('badCoordinates');
});

test('a longer text than a file may be is refused without being read', () => {
  expect(refusal(track(straight(2)) + ' '.repeat(MAX_GPX_BYTES))).toBe('tooBig');
});

/** The farthest any point of `from` is from the line `to`. */
const deviationM = (from: RoutePoint[], to: RoutePoint[]) =>
  Math.max(...from.map((p) => Math.min(...to.slice(1).map((b, i) => toSegment(p, to[i]!, b).distanceM))));

test('the simplified line stays within 10 m of the file and keeps the corners', () => {
  const wavy = Array.from({ length: 3_000 }, (_, i) => ({
    lat: (200 * Math.sin(i / 60) + (i % 3) * 1.5) * M,
    lon: (i * 8 + (i > 1_500 ? -2 * (i - 1_500) * 8 : 0)) * M,
  }));
  const [simple] = route(track(wavy)).segments;
  expect(simple!.length).toBeLessThan(wavy.length / 4);
  expect(deviationM(wavy, simple!)).toBeLessThanOrEqual(10);
  expect(route(track(saw(100))).segments[0]).toHaveLength(100);
});

test('too many corners for the limit of points: refused, not flattened', () => {
  expect(route(track(saw(MAX_ROUTE_POINTS))).segments[0]).toHaveLength(MAX_ROUTE_POINTS);
  expect(refusal(track(saw(MAX_ROUTE_POINTS + 1)))).toBe('tooComplex');
});

test('the work of simplifying is limited, also for a line made to be slow', () => {
  // Teeth of one height: every cut takes off one point.
  const comb = saw(60_000);
  const reading = readGpxRoute(track(comb));
  expect(reading).toMatchObject({ refusal: 'tooComplex' });
  expect(reading.work).toBeGreaterThan(MAX_SIMPLIFY_WORK);
  expect(reading.work).toBeLessThan(MAX_SIMPLIFY_WORK + comb.length);
});

test('an ordinary track: four times the points cost about four times the work', () => {
  const wavy = (count: number) =>
    Array.from({ length: count }, (_, i) => ({ lat: 100 * Math.sin(i / 25) * M, lon: i * 8 * M }));
  const [small, large] = [2_000, 8_000].map((n) => readGpxRoute(track(wavy(n))).work);
  expect(large! / small!).toBeLessThan(7);
});

/** The best of three, so that a pause of the machine does not decide. */
function cost(text: string): number {
  return Math.min(
    ...[1, 2, 3].map(() => {
      const start = performance.now();
      readGpxRoute(text);
      return performance.now() - start;
    }),
  );
}

test.each<[string, (n: number) => string]>([
  ['comments', (n) => `<gpx>${'<!---->'.repeat(n)}</gpx>`],
  ['text with no tags', (n) => `<gpx>${'a '.repeat(n * 4)}</gpx>`],
  ['a long attribute', (n) => `<gpx><trk><trkseg><trkpt ${'a'.repeat(n * 4)}></trkpt></trkseg></trk></gpx>`],
  ['spaces in a tag', (n) => `<gpx><trk><trkseg><trkpt ${' '.repeat(n * 4)}x/></trkseg></trk></gpx>`],
  ['a long name', (n) => `<gpx><trk><name>${'&amp; '.repeat(n)}</name></trk></gpx>`],
  ['a long number', (n) => `<gpx><trk><trkseg><trkpt lat="${'1'.repeat(n * 4)}x" lon="0"/></trkseg></trk></gpx>`],
  ['unclosed brackets', (n) => `<gpx>${'<a '.repeat(n)}`],
])('reading stays linear: %s', (_what, hostile) => {
  const n = 20_000;
  // Eight times the text: 8× when linear, 64× when quadratic.
  expect(cost(hostile(8 * n))).toBeLessThan(30 * Math.max(cost(hostile(n)), 2));
});
