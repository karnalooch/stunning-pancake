const mockImpact = jest.fn(async () => undefined);
const mockNotify = jest.fn(async () => undefined);
jest.mock('expo-haptics', () => ({
  impactAsync: () => mockImpact(),
  notificationAsync: () => mockNotify(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

import { Platform, Vibration } from 'react-native';
import { HapticService, type HapticPattern } from '../../src/services/HapticService';
import { RiderPreferencesService } from '../../src/services/RiderPreferencesService';

const all = () => {
  HapticService.trigger('tab_switch');
  HapticService.light();
  HapticService.medium();
  HapticService.heavy();
  HapticService.success();
  HapticService.warning();
  HapticService.errorNotify();
};
const calls = () => [mockImpact.mock.calls.length, mockNotify.mock.calls.length];

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

test('the switch in Settings decides', () => {
  RiderPreferencesService.setHapticsEnabled(false);
  all();
  expect(calls()).toEqual([0, 0]);
  RiderPreferencesService.setHapticsEnabled(true);
  all();
  expect(calls()).toEqual([4, 3]);
});

test('start and resume, pause, end and back on the route differ by the number of pulses', () => {
  jest.useFakeTimers();
  const pulses = (pattern: HapticPattern) => {
    mockImpact.mockClear();
    HapticService.trigger(pattern);
    jest.runAllTimers();
    return mockImpact.mock.calls.length;
  };
  jest.replaceProperty(Platform, 'OS', 'ios');
  expect((['ride_start', 'ride_resume', 'ride_pause', 'ride_end', 'ride_warning'] as const).map(pulses)).toEqual([1, 1, 2, 3, 4]);
  // Five: no ride pattern, and not the four of leaving the route.
  expect((['route_left', 'route_back'] as const).map(pulses)).toEqual([4, 5]);
  jest.useRealTimers();
});

describe('Android', () => {
  const vibrate = jest.mocked(Vibration.vibrate);
  beforeEach(() => void jest.replaceProperty(Platform, 'OS', 'android'));

  test.each<[HapticPattern, number[]]>([
    ['ride_pause', [0, 43, 137, 43]],
    ['ride_end', [0, 61, 119, 61, 119, 61]],
    ['ride_warning', [0, 43, 57, 43, 307, 43, 57, 43]],
    ['route_left', [0, 61, 239, 61, 239, 61, 239, 61]],
    ['route_back', [0, 43, 77, 43, 77, 43, 77, 43, 77, 43]],
    ['button_press', [0, 20, 30, 43]],
    ['achievement_unlock', [0, 61, 39, 61]],
    ['level_up', [0, 20, 60, 43, 37, 61]],
    ['error', [0, 61, 19, 61]],
    ['coin_collect', [0, 20, 40, 20, 40, 20]],
    ['scanline_glitch', [0, 20, 20, 20, 30, 20, 20, 20, 50, 20]],
  ])('%s is handed over whole, without timers that stop with the screen locked', (pattern, whole) => {
    const timer = jest.spyOn(globalThis, 'setTimeout');
    HapticService.trigger(pattern);
    expect(vibrate.mock.calls).toEqual([[whole]]);
    expect(timer).not.toHaveBeenCalled();
    expect(calls()).toEqual([0, 0]);
  });

  test('one pulse stays as it was, the switch still decides, a failure stays quiet', () => {
    HapticService.trigger('ride_start');
    expect([calls(), vibrate.mock.calls.length]).toEqual([[1, 0], 0]);
    RiderPreferencesService.setHapticsEnabled(false);
    HapticService.trigger('ride_warning');
    expect(vibrate).not.toHaveBeenCalled();
    RiderPreferencesService.setHapticsEnabled(true);
    vibrate.mockImplementationOnce(() => {
      throw new Error('no motor');
    });
    expect(() => HapticService.trigger('ride_warning')).not.toThrow();
  });
});

test('a preference that cannot be read never breaks a ride button', () => {
  jest.spyOn(RiderPreferencesService, 'isHapticsEnabled').mockImplementation(() => {
    throw new Error('storage');
  });
  expect(all).not.toThrow();
  expect(calls()).toEqual([4, 3]);
});
