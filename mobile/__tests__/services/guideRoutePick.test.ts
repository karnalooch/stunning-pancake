/** Picking a GPX file (#933): what is checked before it is read and before it is kept. */
import { MAX_GPX_BYTES } from '../../src/ride/gpxRoute';
import { getGpsSessionEpoch, setActiveGpsOwner } from '../../src/services/gpsOwner';
import { pickGuideRoute } from '../../src/services/guideRoutePick';

let mockEnabled = true;
jest.mock('../../src/ride/routeGuideSwitch', () => ({
  get ROUTE_GUIDE_ENABLED() {
    return mockEnabled;
  },
}));
const mockPick = jest.fn();
jest.mock('expo-file-system', () => ({ File: { pickFileAsync: () => mockPick() } }));
const mockOpenRide = jest.fn();
jest.mock('../../src/services/GpsSyncManager', () => ({ getOpenRideState: () => mockOpenRide() }));
const mockSave = jest.fn();
jest.mock('../../src/services/guideRouteStore', () => ({
  saveGuideRoute: (...args: unknown[]) => mockSave(...args),
}));

const GPX = '<gpx><trk><name>made up</name><trkseg><trkpt lat="0" lon="0"/><trkpt lat="0" lon="0.001"/></trkseg></trk></gpx>';
const text = jest.fn();
const file = (size: unknown = GPX.length) => ({ size, text });

beforeEach(() => {
  jest.clearAllMocks();
  mockEnabled = true;
  mockOpenRide.mockReturnValue(null);
  mockPick.mockResolvedValue(file());
  text.mockResolvedValue(GPX);
  mockSave.mockResolvedValue('saved');
  setActiveGpsOwner(null);
  setActiveGpsOwner(1);
});

test('a good file is kept for the session in which it was picked', async () => {
  const session = { owner: 1, epoch: getGpsSessionEpoch() };
  await expect(pickGuideRoute()).resolves.toBe('saved');
  expect(mockSave).toHaveBeenCalledWith(
    { name: 'made up', segments: [[{ lat: 0, lon: 0 }, { lat: 0, lon: 0.001 }]] },
    session,
  );
});

test.each(['active', 'paused', 'unknown'])('no picking with a ride %s, whoever it belongs to', async (state) => {
  mockOpenRide.mockReturnValue(state);
  await expect(pickGuideRoute()).resolves.toBe('rideOpen');
  expect(mockPick).not.toHaveBeenCalled();
});

test('nobody signed in: no picking', async () => {
  setActiveGpsOwner(null);
  await expect(pickGuideRoute()).resolves.toBe('noAccount');
  expect(mockPick).not.toHaveBeenCalled();
});

test('switched off: nothing happens', async () => {
  mockEnabled = false;
  await expect(pickGuideRoute()).resolves.toBe('disabled');
  expect(mockPick).not.toHaveBeenCalled();
  expect(mockOpenRide).not.toHaveBeenCalled();
});

test.each([
  ['the rider closes the window', Object.assign(new Error('The file picker was cancelled by the user'), { code: 'ERR_PICKER_CANCELLED' }), 'cancelled'],
  ['the window fails', new Error('content://made-up/secret.gpx'), 'unreadable'],
])('%s', async (_what, error, result) => {
  mockPick.mockRejectedValue(error);
  await expect(pickGuideRoute()).resolves.toBe(result);
  expect(mockSave).not.toHaveBeenCalled();
});

test.each<[unknown, string]>([
  [0, 'unreadable'],
  [null, 'unreadable'],
  [undefined, 'unreadable'],
  [NaN, 'unreadable'],
  [MAX_GPX_BYTES + 1, 'tooBig'],
])('a size of %p: refused without reading', async (size, result) => {
  mockPick.mockResolvedValue({ size, text });
  await expect(pickGuideRoute()).resolves.toBe(result);
  expect(text).not.toHaveBeenCalled();
});

test('a file longer than it said is refused after reading', async () => {
  text.mockResolvedValue(GPX + ' '.repeat(MAX_GPX_BYTES));
  await expect(pickGuideRoute()).resolves.toBe('tooBig');
  expect(mockSave).not.toHaveBeenCalled();
});

test('a file that cannot be read or is no GPX leaves the kept route alone', async () => {
  text.mockRejectedValueOnce(new Error('gone'));
  await expect(pickGuideRoute()).resolves.toBe('unreadable');
  text.mockResolvedValueOnce('<html/>');
  await expect(pickGuideRoute()).resolves.toBe('notGpx');
  expect(mockSave).not.toHaveBeenCalled();
});

test.each([
  ['signs out', () => setActiveGpsOwner(null)],
  ['another account signs in', () => setActiveGpsOwner(2)],
])('the rider %s while picking: not kept', async (_what, change) => {
  mockPick.mockImplementation(async () => {
    change();
    return file();
  });
  await expect(pickGuideRoute()).resolves.toBe('sessionChanged');
  expect(mockSave).not.toHaveBeenCalled();
});

test('a ride started while picking: not kept', async () => {
  mockOpenRide.mockReturnValueOnce(null).mockReturnValue('active');
  await expect(pickGuideRoute()).resolves.toBe('rideOpen');
  expect(mockSave).not.toHaveBeenCalled();
});
