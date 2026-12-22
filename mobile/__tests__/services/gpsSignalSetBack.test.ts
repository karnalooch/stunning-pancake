/* eslint-env jest */
/** The GPS label after the phone clock was set back (#696). */
import { currentSpeedMs, noteRecordedPosition, resetGpsSignal } from '../../src/services/gpsSignal';

jest.mock('expo-location', () => ({ getLastKnownPositionAsync: jest.fn(async () => null) }));

const START = 1_700_000_000_000;
let now = START;
const at = (ms: number) => ({
  coords: { latitude: 52, longitude: 21, accuracy: 5, speed: 5 },
  timestamp: ms,
});

beforeEach(() => {
  now = START;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  resetGpsSignal();
});
afterEach(() => jest.restoreAllMocks());

test('a single old position is not a signal, three in order are', () => {
  noteRecordedPosition(at(START));
  now += 1000;
  expect(currentSpeedMs()).toBe(5);
  now = START + 40_000;
  expect(currentSpeedMs()).toBe(0);
  // The phone clock is set back by a minute: the positions carry its time.
  now = START - 20_000;
  noteRecordedPosition(at(now));
  expect(currentSpeedMs()).toBe(0);
  now += 1000;
  noteRecordedPosition(at(now));
  expect(currentSpeedMs()).toBe(0);
  now += 1000;
  noteRecordedPosition(at(now));
  expect(currentSpeedMs()).toBe(5);
});
