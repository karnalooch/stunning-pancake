/** The GPX file of a ride (#517): made only on request, temporary, and only when others can take it. */
const mockFiles = new Map<string, string>();
jest.mock('expo-file-system', () => {
  class Directory {
    uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join('/');
    }
    get exists() {
      return mockFiles.has(`${this.uri}/`);
    }
    create() {
      mockFiles.set(`${this.uri}/`, '');
    }
    delete() {
      for (const key of [...mockFiles.keys()]) if (key.startsWith(`${this.uri}/`)) mockFiles.delete(key);
    }
  }
  class File {
    uri: string;
    name: string;
    constructor(dir: Directory, name: string) {
      this.uri = `${dir.uri}/${name}`;
      this.name = name;
    }
    create() {
      mockFiles.set(this.uri, '');
    }
    write(text: string) {
      mockFiles.set(this.uri, text);
    }
  }
  return { Directory, File, Paths: { cache: 'cache' } };
});
const mockShare = jest.fn();
const mockAvailable = jest.fn();
jest.mock('expo-sharing', () => ({
  isAvailableAsync: () => mockAvailable(),
  shareAsync: (uri: string, options: unknown) => mockShare(uri, options),
}));
const mockGet = jest.fn();
jest.mock('../../src/services/apiClient', () => ({
  api: { get: (url: string, config: unknown) => mockGet(url, config) },
}));

import { AuthAppError, NetworkAppError } from '../../src/services/appError';
import { setActiveGpsOwner } from '../../src/services/gpsOwner';
import { clearGpxExports, gpxFileName, shareRideGpx } from '../../src/services/gpxExport';

const RIDE = { id: 7, start_time: '2026-12-19T10:00:00Z' };
const GPX = '<gpx><trk><trkseg><trkpt lat="52" lon="21"><time>2026-12-19T10:00:00.000Z</time></trkpt></trkseg></trk></gpx>';
const FILE = 'cache/gpx-export/4velo-2026-12-19.gpx';
const share = (wanted = () => true) => shareRideGpx(RIDE, wanted);
const files = () => [...mockFiles.keys()].filter((key) => !key.endsWith('/'));

beforeEach(() => {
  mockFiles.clear();
  mockShare.mockReset().mockResolvedValue(undefined);
  mockAvailable.mockReset().mockResolvedValue(true);
  mockGet.mockReset().mockResolvedValue({ status: 200, data: GPX });
});

test('asks for recorded times and shares the file as GPX', async () => {
  expect(await share()).toBe('shared');
  const [url, config] = mockGet.mock.calls[0];
  expect(url).toBe('/api/activities/sessions/7/gpx/');
  expect(config.params).toEqual({ timed: 1 });
  expect(mockFiles.get(FILE)).toBe(GPX);
  expect(mockShare).toHaveBeenCalledWith(FILE, expect.objectContaining({ mimeType: 'application/gpx+xml' }));
});

// Exactly what `timed_segments_to_gpx` of the server writes (backend/activities/gpx_export.py).
const SERVER_FILE = [
  "<?xml version='1.0' encoding='UTF-8'?>\n",
  '<gpx version="1.1" creator="4VELO" xmlns="http://www.topografix.com/GPX/1/1">',
  '<metadata><name>4VELO 2026-12-19</name><time>2026-12-19T10:00:00.000Z</time></metadata>',
  '<trk><name>4VELO 2026-12-19</name><type>cycling</type><trkseg>',
  '<trkpt lat="52.000000" lon="21.000000"><ele>112.3</ele><time>2026-12-19T10:00:00.000Z</time></trkpt>',
  '<trkpt lat="52.000000" lon="21.001000"><ele>-1.5</ele><time>2026-12-19T10:00:02.000Z</time></trkpt>',
  '</trkseg></trk></gpx>',
].join('');

test('a file of the server with altitude at every point is taken', async () => {
  mockGet.mockResolvedValue({ status: 200, data: SERVER_FILE });
  expect(await share()).toBe('shared');
  expect(mockFiles.get(FILE)).toBe(SERVER_FILE);
});

test('altitude without a time is still a bare route', async () => {
  mockGet.mockResolvedValue({ status: 200, data: SERVER_FILE.replace(/(<\/ele>)<time>[^<]*<\/time>/g, '$1') });
  expect(await share()).toBe('failed');
});

test('the account changed while the file was prepared: no file and no window', async () => {
  setActiveGpsOwner(1);
  mockAvailable.mockImplementation(async () => {
    setActiveGpsOwner(2);
    return true;
  });
  expect(await share()).toBe('cancelled');
  setActiveGpsOwner(null);
  expect([files(), mockShare.mock.calls]).toEqual([[], []]);
});

test('the file name is a date, nothing else', () => {
  expect(gpxFileName(RIDE.start_time)).toBe('4velo-2026-12-19.gpx');
  expect(gpxFileName('x')).toBe('4velo.gpx');
});

test('the file goes at the next export and at the next start', async () => {
  await share();
  expect(files()).toEqual([FILE]);
  mockGet.mockResolvedValue({ status: 410, data: { code: 'point_times_gone' } });
  expect(await share()).toBe('timesGone');
  expect(files()).toEqual([]);
  mockGet.mockResolvedValue({ status: 200, data: GPX });
  await share();
  clearGpxExports();
  expect(files()).toEqual([]);
});

test.each([
  [409, { code: 'ride_not_finished' }, 'unfinished'],
  [404, { code: 'no_route' }, 'noRoute'],
  [410, { code: 'point_times_gone' }, 'timesGone'],
  [404, { detail: 'Not found.' }, 'failed'], // a ride that is not there
  [404, '<html>', 'failed'],
])('server answer %s %j: %s, no file', async (status, data, result) => {
  mockGet.mockResolvedValue({ status, data });
  expect(await share()).toBe(result);
  expect([files(), mockShare.mock.calls]).toEqual([[], []]);
});

test('a server that does not give the times yet: the bare route is not passed off as a ride', async () => {
  mockGet.mockResolvedValue({
    status: 200,
    data: '<gpx><metadata><time>2026-12-19T10:00:00Z</time></metadata><trk><trkseg><trkpt lat="52" lon="21"/></trkseg></trk></gpx>',
  });
  expect(await share()).toBe('failed');
  expect(files()).toEqual([]);
});

test.each([
  [new NetworkAppError('x'), 'offline'],
  [new NetworkAppError('x', { status: 503 }), 'failed'],
  [new AuthAppError('x'), 'failed'],
])('error of the client %#: %s', async (error, result) => {
  mockGet.mockRejectedValue(error);
  expect(await share()).toBe(result);
});

test('the rider left the screen while it was loading: no file and no window', async () => {
  expect(await share(() => false)).toBe('cancelled');
  expect([files(), mockShare.mock.calls]).toEqual([[], []]);
});

test('sharing that fails leaves no file behind', async () => {
  mockShare.mockRejectedValue(new Error('x'));
  expect(await share()).toBe('failed');
  expect(files()).toEqual([]);
  mockAvailable.mockResolvedValue(false);
  expect(await share()).toBe('failed');
});
