/* eslint-env jest */
/** The speed on the screen after the rider stops: the silent phone is asked soon. */
import { AppState } from 'react-native';
import * as Location from 'expo-location';
import { currentSpeedMs, noteRecordedPosition, resetGpsSignal } from '../../src/services/gpsSignal';

jest.mock('expo-location', () => ({ getLastKnownPositionAsync: jest.fn() }));

const START = 1_700_000_000_000;
const ask = jest.mocked(Location.getLastKnownPositionAsync);
const at = (ms: number, speed: number) => ({
  coords: { latitude: 52, longitude: 21, accuracy: 5, speed, altitude: null, altitudeAccuracy: null, heading: null },
  timestamp: ms,
});
let now = START;

beforeEach(() => {
  now = START;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  ask.mockReset();
  ask.mockImplementation(async () => at(now, 0));
  resetGpsSignal();
});
afterEach(() => jest.restoreAllMocks());

test.each<[string, number, number]>([
  ['active', 1_500, 1_501],
  ['inactive', 1_500, 1_501],
  ['background', 10_000, 10_001],
])('app %s: the phone is asked only after %i ms of silence', async (state, quiet, after) => {
  AppState.currentState = state as typeof AppState.currentState;
  noteRecordedPosition(at(now, 5));
  now = START + quiet;
  expect(currentSpeedMs()).toBe(5);
  expect(ask).not.toHaveBeenCalled();
  now = START + after;
  currentSpeedMs();
  expect(ask).toHaveBeenCalledTimes(1);
  await Promise.resolve();
  await Promise.resolve();
  expect(currentSpeedMs()).toBe(0);
});
