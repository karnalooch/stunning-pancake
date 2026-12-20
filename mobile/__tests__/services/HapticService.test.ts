const mockImpact = jest.fn(async () => undefined);
const mockNotify = jest.fn(async () => undefined);
jest.mock('expo-haptics', () => ({
  impactAsync: () => mockImpact(),
  notificationAsync: () => mockNotify(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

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

test('start and resume, pause and end differ by the number of pulses', () => {
  jest.useFakeTimers();
  const pulses = (pattern: HapticPattern) => {
    mockImpact.mockClear();
    HapticService.trigger(pattern);
    jest.runAllTimers();
    return mockImpact.mock.calls.length;
  };
  expect((['ride_start', 'ride_resume', 'ride_pause', 'ride_end', 'ride_warning'] as const).map(pulses)).toEqual([1, 1, 2, 3, 4]);
  jest.useRealTimers();
});

test('a preference that cannot be read never breaks a ride button', () => {
  jest.spyOn(RiderPreferencesService, 'isHapticsEnabled').mockImplementation(() => {
    throw new Error('storage');
  });
  expect(all).not.toThrow();
  expect(calls()).toEqual([4, 3]);
});
