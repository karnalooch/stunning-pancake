/**
 * Local GPS export unit tests (ADR 011 §16 / DS-014).
 */

import {
  buildGeoJsonLineString,
  buildGpx11,
  saveLocalRideSnapshot,
} from '../../src/services/gpsLocalExport';
import type { GpsPoint } from '../../src/services/gpsSyncStorage';

const samplePoints = (): GpsPoint[] => [
  {
    device_id: 'dev-1',
    user_id: 1,
    activity_id: 99,
    lat: 52.2297,
    lon: 21.0122,
    altitude_m: 110,
    speed_ms: 2,
    accuracy_m: 5,
    timestamp: 1_700_000_000_000,
    seq: 1,
  },
  {
    device_id: 'dev-1',
    user_id: 1,
    activity_id: 99,
    lat: 52.2301,
    lon: 21.0128,
    altitude_m: 112,
    speed_ms: 3,
    accuracy_m: 4,
    timestamp: 1_700_000_030_000,
    seq: 2,
  },
];

describe('gpsLocalExport', () => {
  test('buildGpx11 emits GPX 1.1 with ordered trkpts', () => {
    const gpx = buildGpx11(samplePoints(), { trackName: 'Test Ride' });
    expect(gpx).toContain('<?xml version="1.0"');
    expect(gpx).toContain('xmlns="http://www.topografix.com/GPX/1/1"');
    expect(gpx).toContain('<name>Test Ride</name>');
    expect(gpx).toContain('lat="52.229700"');
    expect(gpx).toContain('lat="52.230100"');
    expect(gpx).toMatch(/<trkpt[\s\S]*<\/trkpt>/);
  });

  test('buildGpx11 rejects fewer than two points', () => {
    const first = samplePoints()[0];
    expect(first).toBeDefined();
    if (!first) return;
    expect(() => buildGpx11([first])).toThrow(/at least two/);
  });

  test('buildGeoJsonLineString sorts by timestamp', () => {
    const pts = samplePoints().reverse();
    const raw = buildGeoJsonLineString(pts);
    const geo = JSON.parse(raw) as {
      geometry: { coordinates: number[][] };
      properties: { point_count: number };
    };
    expect(geo.properties.point_count).toBe(2);
    expect(geo.geometry.coordinates[0]?.[0]).toBeCloseTo(21.0122, 4);
    expect(geo.geometry.coordinates[1]?.[0]).toBeCloseTo(21.0128, 4);
  });

  test('a point without a known altitude has none in the files', () => {
    const points = samplePoints().map((p, i) => (i === 0 ? { ...p, altitude_m: null } : p));
    expect(buildGpx11(points).match(/<ele>.*<\/ele>/g)).toEqual(['<ele>112.0</ele>']);
    const geo = JSON.parse(buildGeoJsonLineString(points)) as {
      geometry: { coordinates: number[][] };
    };
    expect(geo.geometry.coordinates.map((c) => c.length)).toEqual([2, 3]);
  });

  test('automatic local snapshot persistence is disabled for DS-014', async () => {
    await expect(saveLocalRideSnapshot(99, samplePoints())).resolves.toBeNull();
  });
});
