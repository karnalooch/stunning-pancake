import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/hooks/useMotionPolicy', () => ({ useMotionPolicy: () => ({ allowSpriteAnim: false }) }));
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: () => undefined } }));
const mockShare = jest.fn();
jest.mock('../../src/services/gpxExport', () => ({
  shareRideGpx: (ride: unknown, wanted: () => boolean) => mockShare(ride, wanted),
}));
let mockSeen = false;
jest.mock('../../src/services/RiderPreferencesService', () => ({
  RiderPreferencesService: {
    isHapticsEnabled: () => false,
    isGpxWarningSeen: () => mockSeen,
    setGpxWarningSeen: () => {
      mockSeen = true;
    },
  },
}));

import { useI18n } from '../../src/i18n/useI18n';
import { GpxExport } from '../../src/screens/alpine/GpxExport';

const RIDE = { id: 7, start_time: '2026-12-19T10:00:00Z' };
let tree: TestRenderer.ReactTestRenderer;
const has = (testID: string) => tree.root.findAllByProps({ testID }).length > 0;
const press = (testID: string) =>
  act(async () => void tree.root.findAll((n) => n.props.testID === testID && n.props.onPress)[0]!.props.onPress());
const text = () => tree.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join('')).join('|');

beforeEach(() => {
  mockSeen = false;
  mockShare.mockReset().mockResolvedValue('shared');
  act(() => useI18n.getState().setLocale('pl'));
  act(() => {
    tree = TestRenderer.create(<GpxExport ride={RIDE} />);
  });
});
afterEach(() => act(() => tree.unmount()));

test('before the first file it says what it shows; nothing is made until the rider agrees', async () => {
  await press('gpx-export');
  expect(text()).toContain('Plik pokazuje dokładną trasę');
  expect(text()).toContain('Plik pokazuje też, gdzie zaczynasz i kończysz jazdę.');
  await press('gpx-export-cancel');
  expect(mockShare).not.toHaveBeenCalled();

  await press('gpx-export');
  await press('gpx-export-confirm');
  expect(mockShare).toHaveBeenCalledTimes(1);
  expect(has('gpx-export')).toBe(true);

  await press('gpx-export');
  expect(has('gpx-export-warning')).toBe(false);
  expect(mockShare).toHaveBeenCalledTimes(2);
});

test('while the file is prepared there is nothing to press twice', async () => {
  mockSeen = true;
  let done!: (result: string) => void;
  mockShare.mockReturnValue(new Promise((resolve) => (done = resolve)));
  await press('gpx-export');
  expect(has('gpx-export-working')).toBe(true);
  expect(has('gpx-export')).toBe(false);
  await act(async () => done('shared'));
  expect(has('gpx-export')).toBe(true);
});

test.each([
  ['offline', 'wymaga internetu'],
  ['unfinished', 'nie jest jeszcze w całości wysłana'],
  ['noRoute', 'nie ma trasy'],
  ['timesGone', '30 dni'],
  ['failed', 'Spróbuj jeszcze raz za chwilę'],
])('%s is said, and it can be tried again', async (result, said) => {
  mockSeen = true;
  mockShare.mockResolvedValue(result);
  await press('gpx-export');
  expect(text()).toContain(said);
  mockShare.mockResolvedValue('shared');
  await press('gpx-export');
  expect(has('gpx-export-failure')).toBe(false);
});

test('after leaving the ride the file is no longer wanted', async () => {
  mockSeen = true;
  let done!: (result: string) => void;
  mockShare.mockReturnValue(new Promise((resolve) => (done = resolve)));
  await press('gpx-export');
  const wanted = mockShare.mock.calls[0][1] as () => boolean;
  expect(wanted()).toBe(true);
  act(() => tree.unmount());
  expect(wanted()).toBe(false);
  await act(async () => done('cancelled'));
  act(() => {
    tree = TestRenderer.create(<GpxExport ride={RIDE} />);
  });
});
