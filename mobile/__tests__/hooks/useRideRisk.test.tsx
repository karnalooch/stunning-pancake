/** The note before the start: only what the phone said, and fresh after the settings. */
import React from 'react';
import { AppState, Platform } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

const mockForeground = jest.fn();
const mockBackground = jest.fn();
const mockSaving = jest.fn();
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: () => mockForeground(),
  getBackgroundPermissionsAsync: () => mockBackground(),
}));
jest.mock('expo-battery', () => ({ isBatteryOptimizationEnabledAsync: () => mockSaving() }));
jest.mock('expo-notifications', () => ({}));

import { useRideRisk } from '../../src/hooks/useRideRisk';

const os = Platform.OS;
let risk: ReturnType<typeof useRideRisk>;
let tree: TestRenderer.ReactTestRenderer;
let comeBack: (() => void) | undefined;

const settle = () =>
  act(async () => {
    for (let i = 0; i < 5; i += 1) await new Promise((r) => setImmediate(r));
  });
async function open() {
  const Probe = () => {
    risk = useRideRisk();
    return null;
  };
  await act(async () => void (tree = TestRenderer.create(<Probe />)));
  await settle();
}

beforeEach(() => {
  Platform.OS = 'android';
  mockForeground.mockReset().mockResolvedValue({ status: 'granted' });
  mockBackground.mockReset().mockResolvedValue({ status: 'granted' });
  mockSaving.mockReset().mockResolvedValue(false);
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: (s: string) => void) => {
    comeBack = () => cb('active');
    return { remove: () => (comeBack = undefined) };
  }) as never);
});
afterEach(() => {
  act(() => tree.unmount());
  expect(comeBack).toBeUndefined();
  Platform.OS = os;
  jest.restoreAllMocks();
});

test.each<[string, () => void, typeof risk]>([
  ['all is well', () => undefined, null],
  ['battery saving', () => mockSaving.mockResolvedValue(true), 'battery'],
  ['location refused', () => mockForeground.mockResolvedValue({ status: 'denied' }), 'location'],
  ['location only while the app is open', () => mockBackground.mockResolvedValue({ status: 'denied' }), 'location'],
  ['only an approximate location', () => {
    mockForeground.mockResolvedValue({ status: 'granted', android: { accuracy: 'coarse' } });
    mockSaving.mockResolvedValue(true);
  }, 'approximate'],
  ['the same on iOS', () => {
    Platform.OS = 'ios';
    mockForeground.mockResolvedValue({ status: 'granted', ios: { scope: 'always', accuracy: 'reduced' } });
  }, 'approximate'],
  ['approximate and refused in the background', () => {
    mockForeground.mockResolvedValue({ status: 'granted', android: { accuracy: 'coarse' } });
    mockBackground.mockResolvedValue({ status: 'denied' });
  }, 'location'],
  ['a precise location', () => {
    mockForeground.mockResolvedValue({ status: 'granted', android: { accuracy: 'fine' } });
  }, null],
  ['the phone has not asked yet', () => {
    mockForeground.mockResolvedValue({ status: 'undetermined', android: { accuracy: 'none' } });
    mockBackground.mockResolvedValue({ status: 'undetermined' });
  }, null],
  ['nothing can be read', () => {
    mockBackground.mockRejectedValue(new Error('x'));
    mockSaving.mockRejectedValue(new Error('x'));
  }, null],
  ['iOS, where battery saving is another thing', () => {
    Platform.OS = 'ios';
    mockSaving.mockResolvedValue(true);
  }, null],
])('%s', async (_name, setup, expected) => {
  setup();
  await open();
  expect(risk).toBe(expected);
});

test('back from the settings: checked again', async () => {
  mockSaving.mockResolvedValue(true);
  await open();
  expect(risk).toBe('battery');
  mockSaving.mockResolvedValue(false);
  await act(async () => comeBack!());
  await settle();
  expect(risk).toBeNull();
});
