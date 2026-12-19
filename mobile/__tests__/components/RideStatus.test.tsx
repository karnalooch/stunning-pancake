/** Status bar of the ride screen (#502): quiet while all works, one change for the worse is said once. */
import React from 'react';
import { AccessibilityInfo, AppState, StyleSheet } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 360, height: 800, scale: 2, fontScale: mockFontScale }),
}));
let mockAccuracy: number | null = 6;
const mockLevel = jest.fn(async () => 0.82);
let mockLevelEvent: (event: { batteryLevel: number }) => void = () => undefined;
jest.mock('expo-location', () => ({
  getLastKnownPositionAsync: async () => (mockAccuracy == null ? null : { coords: { accuracy: mockAccuracy } }),
}));
jest.mock('expo-battery', () => ({
  getBatteryLevelAsync: () => mockLevel(),
  addBatteryLevelListener: (listener: typeof mockLevelEvent) => {
    mockLevelEvent = listener;
    return { remove: () => undefined };
  },
}));

import { RideStatus } from '../../src/components/ride/alpine/RideStatus';
import { RIDE_STATUS_ORDER, rideStatusItems, type RideFacts } from '../../src/components/ride/alpine/rideStatusItems';
import { gpsQuality } from '../../src/hooks/useGpsQuality';
import { useI18n } from '../../src/i18n/useI18n';

type Props = React.ComponentProps<typeof RideStatus>;
const RIDING: Props = {
  isPaused: false,
  isStopping: false,
  gpsSignal: true,
  unsent: false,
  unsentPoints: 3,
  shown: true,
  night: false,
};

let tree: TestRenderer.ReactTestRenderer;
let toState: (state: string) => void;
let announce: jest.SpyInstance;
const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const show = async (props: Partial<Props> = {}) => {
  await act(async () => {
    tree = TestRenderer.create(<RideStatus {...RIDING} {...props} />);
  });
  await pass(0);
};
const update = async (props: Partial<Props>) => {
  await act(async () => tree.update(<RideStatus {...RIDING} {...props} />));
  await pass(0);
};
const spoken = () => tree.root.findAllByProps({ testID: 'ride-status' })[0]!.props.accessibilityLabel as string;
const item = (id: string) => tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === `ride-status-${id}`)[0];
const stands = (id: string) => StyleSheet.flatten(item(id)!.props.style).borderWidth === 2;
const icons = (id: string) => item(id)!.findAllByType('Image' as never).length;
const said = () => announce.mock.calls.map(([text]) => text as string);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 19, 9, 5, 0) });
  mockFontScale = 1;
  mockAccuracy = 6;
  mockLevel.mockReset().mockResolvedValue(0.82);
  act(() => useI18n.getState().setLocale('pl'));
  announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
  announce.mockClear(); // the preset has already mocked it
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    const before = toState;
    toState = (state) => {
      before?.(state);
      (listener as (s: string) => void)(state);
    };
    return { remove: () => undefined } as never;
  });
});
afterEach(() => {
  act(() => tree?.unmount());
  toState = () => undefined;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('all works: every item in the fixed order, nothing stands out, nothing is announced', async () => {
  await show();
  expect(spoken()).toBe('Zapis trwa. GPS dobry. Wysyłka działa. Bateria 82%. Godzina 09:05. Bluetooth: brak czujników');
  expect(['gps', 'sending', 'battery', 'clock', 'bluetooth'].map(stands)).toEqual([false, false, false, false, false]);
  expect(icons('bluetooth')).toBe(1);
  await pass(120_000);
  expect(spoken()).toContain('Godzina 09:07');
  expect(said()).toEqual([]);
});

test('a large text: only the recording and problems stay above the numbers, nothing is lost', async () => {
  mockFontScale = 2;
  mockLevel.mockResolvedValue(0.1);
  await show({ children: 'liczby' });
  const more = () => tree.root.findAllByProps({ testID: 'ride-status-more' })[0]!.props.accessibilityLabel as string;
  expect(spoken()).toBe('Zapis trwa. Słaba bateria 10%');
  expect(more()).toBe('GPS dobry. Wysyłka działa. Godzina 09:05. Bluetooth: brak czujników');
  const parts = tree.toJSON() as unknown as (string | { props: { testID?: string } })[];
  expect(parts.map((part) => (typeof part === 'string' ? part : (part.props.testID ?? 'reszta')))).toEqual([
    'ride-status',
    'liczby',
    'reszta',
  ]);
  mockFontScale = 1;
  await update({ children: 'liczby' });
  expect(spoken()).toContain('Wysyłka działa');
  expect(tree.root.findAllByProps({ testID: 'ride-status-more' })).toEqual([]);
});

test('the order of the items comes from one list', () => {
  const facts: RideFacts = {
    isPaused: false, isStopping: false, gps: 'good', unsent: false, unsentPoints: 0, batteryPct: 50, clock: '10:00',
  };
  const { t } = useI18n.getState();
  expect(rideStatusItems(facts, t).map(({ id }) => id)).toEqual(RIDE_STATUS_ORDER);
  expect(rideStatusItems(facts, t, ['clock', 'gps']).map(({ id }) => id)).toEqual(['clock', 'gps']);
});

test('GPS gets worse and better: a word, an icon and a frame, each change said once', async () => {
  await show();
  mockAccuracy = 24;
  await pass(5_000);
  expect(spoken()).toContain('Słaby GPS');
  expect([stands('gps'), icons('gps')]).toEqual([true, 1]);
  mockAccuracy = 15; // between the limits: no flicker
  await pass(20_000);
  expect(spoken()).toContain('Słaby GPS');
  mockAccuracy = 8;
  await pass(5_000);
  expect([stands('gps'), icons('gps')]).toEqual([false, 0]);
  await update({ gpsSignal: false });
  expect(spoken()).toContain('Brak GPS');
  await update({ gpsSignal: true });
  expect(said()).toEqual(['Słaby GPS', 'GPS dobry', 'Brak GPS', 'GPS dobry']);
});

test.each([
  [6, null, 'good'],
  [12, 'weak', 'good'],
  [15, 'good', 'good'],
  [15, null, 'weak'],
  [20, 'good', 'weak'],
  [36, null, 'weak'],
] as const)('accuracy %s m after %s is %s', (accuracy, before, expected) => {
  expect(gpsQuality(accuracy, before)).toBe(expected);
});

test('after the start GPS is looked for; only after half a minute it is missing', async () => {
  await show({ gpsSignal: false });
  expect(spoken()).toContain('Szukam GPS');
  expect(stands('gps')).toBe(false);
  await pass(30_000);
  expect(spoken()).toContain('Brak GPS');
  expect(stands('gps')).toBe(true);
  expect(said()).toEqual(['Brak GPS']);
});

test('a phone that does not give the accuracy: GPS works, without a word about quality', async () => {
  mockAccuracy = null;
  await show();
  expect(spoken()).toContain('GPS działa');
});

test('a pause and the end of the ride say nothing about GPS', async () => {
  await show({ isPaused: true, gpsSignal: false });
  expect(spoken()).toMatch(/^Pauza\. Wysyłka działa/);
  await pass(60_000);
  await update({ isStopping: true, gpsSignal: false });
  expect(spoken()).toMatch(/^Kończę jazdę…\. Wysyłanie…\. Bateria/);
  expect(said()).toEqual([]);
});

test.each([
  ['pl', 0, 'Jazda czeka na wysłanie'],
  ['pl', 1, 'Czeka 1 punkt'],
  ['pl', 3, 'Czekają 3 punkty'],
  ['pl', 12, 'Czeka 12 punktów'],
  ['pl', 128, 'Czeka 128 punktów'],
  ['en', 1, '1 point waiting'],
  ['en', 128, '128 points waiting'],
] as const)('%s: points that really wait (%s)', async (locale, unsentPoints, text) => {
  act(() => useI18n.getState().setLocale(locale));
  await show({ unsentPoints });
  expect(spoken()).not.toContain(text); // points on their way are no problem
  await update({ unsent: true, unsentPoints });
  expect(spoken()).toContain(text);
  expect([stands('sending'), icons('sending')]).toEqual([true, 1]);
  expect(said()).toEqual([]); // the message with the button is read aloud by itself
  await update({ unsentPoints: 0 });
  expect(said()).toEqual([locale === 'pl' ? 'Wysyłka działa' : 'Sending works']);
});

describe('battery (Android reports only "low" and "fine again")', () => {
  test('the level is read again while the screen is shown', async () => {
    await show();
    mockLevel.mockResolvedValue(0.76);
    await pass(30_000);
    expect(spoken()).toContain('Bateria 76%');
    expect(said()).toEqual([]);
  });

  test('and at once after a return from the background, where nothing is read', async () => {
    await show();
    act(() => toState('background'));
    mockLevel.mockClear().mockResolvedValue(0.1);
    await pass(600_000);
    expect(mockLevel).not.toHaveBeenCalled();
    await act(async () => toState('active'));
    await pass(0);
    expect(spoken()).toContain('Słaba bateria 10%');
    expect(stands('battery')).toBe(true);
    expect(said()).toEqual(['Słaba bateria 10%']);
  });

  test('an event is used at once; an unknown level is a dash', async () => {
    await show();
    await act(async () => mockLevelEvent({ batteryLevel: 0.14 }));
    expect(spoken()).toContain('Słaba bateria 14%');
    await act(async () => mockLevelEvent({ batteryLevel: -1 }));
    expect(spoken()).toContain('Bateria —');
  });

  test('a screen that is not shown reads nothing', async () => {
    await show({ shown: false });
    await pass(60_000);
    expect(mockLevel).not.toHaveBeenCalled();
  });
});
