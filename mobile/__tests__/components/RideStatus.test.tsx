/** Status bar of the ride screen (#502): quiet while all works, one change for the worse is said once. */
import React from 'react';
import { AccessibilityInfo, AppState, Image, StyleSheet, Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

let mockFontScale = 1;
let mockWidth = 360;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 800, scale: 2, fontScale: mockFontScale }),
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
import {
  RIDE_PROBLEM_ORDER,
  RIDE_STATUS_ORDER,
  leadingProblem,
  rideStatusItems,
  type RideFacts,
} from '../../src/components/ride/alpine/rideStatusItems';
import { gpsQuality } from '../../src/hooks/useGpsQuality';
import { useI18n } from '../../src/i18n/useI18n';
import { RIDE_STATUS_ICONS } from '../../src/presentation/alpine/icons';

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
/** The words on the screen; null when the bar shows icons only. */
const problem = () => {
  const box = item('problem');
  return box ? (box.findAllByType(Text).map((n) => n.props.children).join('|') as string) : null;
};
const icon = (id: string) => item(id)?.findAllByType(Image)[0]?.props.source as unknown;
const ICONS = RIDE_STATUS_ICONS;
const said = () => announce.mock.calls.map(([text]) => text as string);

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 19, 9, 5, 0) });
  mockFontScale = 1;
  mockWidth = 360;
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

test('all works: icons without words, full names for a screen reader, nothing is announced', async () => {
  await show();
  expect(spoken()).toBe('Zapis trwa. GPS dobry. Wysyłka działa. Bluetooth: brak czujników. Bateria 82%. Godzina 09:05');
  expect(problem()).toBeNull();
  expect(tree.root.findAllByType(Text).map((n) => n.props.children)).toEqual(['82%', '09:05']);
  expect(['recording', 'gps', 'sending', 'bluetooth', 'battery'].map(icon)).toEqual([
    ICONS['ride-recording'], ICONS['gps-good'], ICONS['send-ok'], ICONS['bluetooth-none'], ICONS['battery-full'],
  ]);
  // Crossed out and faint: it cannot pass for a working connection.
  expect(StyleSheet.flatten(item('bluetooth')!.findAllByType(Image)[0]!.props.style).opacity).toBeLessThan(1);
  await pass(120_000);
  expect(spoken()).toContain('Godzina 09:07');
  expect(said()).toEqual([]);
});

test('the order of the items comes from one list', () => {
  const facts: RideFacts = {
    isPaused: false, isStopping: false, gps: 'good', unsent: false, unsentPoints: 0, batteryPct: 50, clock: '10:00',
  };
  const { t } = useI18n.getState();
  expect(rideStatusItems(facts, t).map(({ id }) => id)).toEqual(RIDE_STATUS_ORDER);
  expect(rideStatusItems(facts, t, ['clock', 'gps']).map(({ id }) => id)).toEqual(['clock', 'gps']);
});

test('several problems: only the first has words, the others keep their icon with another shape', async () => {
  mockAccuracy = 24;
  mockLevel.mockResolvedValue(0.1);
  await show({ unsent: true, unsentPoints: 128 });
  expect(problem()).toBe('Słaba bateria 10%');
  expect([icon('gps'), icon('sending')]).toEqual([ICONS['gps-weak'], ICONS['send-waiting']]);
  expect(icon('recording')).toBe(ICONS['ride-recording']);
  expect(spoken()).toContain('Słaby GPS. Czeka 128 punktów. Bluetooth: brak czujników. Słaba bateria 10%');
  await update({ isPaused: true, unsent: true, unsentPoints: 128 });
  expect(problem()).toBe('Pauza');
  await update({ isStopping: true });
  expect(problem()).toBe('Kończę jazdę…');
});

/** What stands next to the words: the first stays the longest when there is too little room. */
const beside = () =>
  item('right')!
    .findAll((n) => typeof n.type === 'string' && /^ride-status-/.test(n.props.testID ?? ''))
    .map((n) => [n.props.testID.slice('ride-status-'.length), ...n.findAllByType(Text).map((x) => x.props.children)])
    .filter(([id]) => id !== 'right');

test('the battery level keeps its number next to another problem and goes away after the rest', async () => {
  mockLevel.mockResolvedValue(0.1);
  await show({ gpsSignal: false, unsent: true, unsentPoints: 128 });
  await pass(30_000);
  expect(problem()).toBe('Brak GPS');
  expect(beside()).toEqual([['battery', '10%'], ['sending'], ['clock', '09:05']]);
  expect(icon('battery')).toBe(ICONS['battery-low']);
});

test('a warning about GPS next to a low battery stays the longest', async () => {
  mockAccuracy = 24;
  mockLevel.mockResolvedValue(0.1);
  await show({ unsent: true, unsentPoints: 128 });
  expect(problem()).toBe('Słaba bateria 10%'); // the level is in the words
  expect(beside()).toEqual([['gps'], ['sending'], ['clock', '09:05']]);
});

test.each([
  ['pl', 9999, 'Czeka 9999 pkt', 'Czeka 9999 punktów'],
  ['en', 9999, '9999 pts waiting', '9999 points waiting'],
  ['pl', 0, 'Jazda czeka', 'Jazda czeka'],
] as const)('%s, a narrow screen and a large text: short words, the full ones for a screen reader (%s)', async (locale, unsentPoints, short, full) => {
  mockWidth = 320;
  mockFontScale = 2;
  act(() => useI18n.getState().setLocale(locale));
  await show({ unsent: true, unsentPoints });
  expect(problem()).toBe(short);
  expect(spoken()).toContain(full);
});

test('the order of the problems comes from one list', () => {
  const { t } = useI18n.getState();
  const bad: RideFacts = {
    isPaused: true, isStopping: true, gps: 'none', unsent: true, unsentPoints: 2, batteryPct: 5, clock: '10:00',
  };
  const lead = (facts: Partial<RideFacts>) => leadingProblem(rideStatusItems({ ...bad, ...facts }, t))?.problem?.kind;
  const riding = { isStopping: false, isPaused: false };
  const fine = { ...riding, batteryPct: 80 };
  expect([
    lead({}),
    lead({ isStopping: false }),
    lead(riding),
    lead({ ...riding, gps: 'weak' }),
    lead({ ...fine, gps: 'weak' }),
    lead({ ...fine, gps: 'searching' }),
    lead({ ...fine, gps: 'searching', unsent: false }),
  ]).toEqual(RIDE_PROBLEM_ORDER);
  expect(lead({ ...fine, gps: 'good', unsent: false })).toBeUndefined();
});

test.each([1, 2])('words do not move the fields below: the same height at text x%s', async (fontScale) => {
  mockFontScale = fontScale;
  // The bar has no height of its own: its padding and the tallest child make it.
  const heights = () =>
    (['recording', 'problem', 'right'] as const).flatMap((id) => {
      const box = item(id);
      return box ? [StyleSheet.flatten(box.props.style).height] : [];
    });
  await show();
  const quiet = new Set(heights());
  expect(quiet.size).toBe(1);
  mockAccuracy = 24;
  mockLevel.mockResolvedValue(0.1);
  for (const props of [{ gpsSignal: false }, { isPaused: true }, { unsent: true }, { isStopping: true }]) {
    await update(props);
    await pass(60_000);
    expect(problem()).not.toBeNull();
    expect(new Set(heights())).toEqual(quiet);
    for (const text of tree.root.findAllByType(Text)) expect(text.props.maxFontSizeMultiplier).toBeLessThanOrEqual(1.4);
  }
});

test('GPS gets worse and better: words and another shape, each change said once', async () => {
  await show();
  mockAccuracy = 24;
  await pass(5_000);
  expect(spoken()).toContain('Słaby GPS');
  expect([problem(), icon('problem')]).toEqual(['Słaby GPS', ICONS['gps-weak']]);
  mockAccuracy = 15; // between the limits: no flicker
  await pass(20_000);
  expect(spoken()).toContain('Słaby GPS');
  mockAccuracy = 8;
  await pass(5_000);
  expect([problem(), icon('gps')]).toEqual([null, ICONS['gps-good']]);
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
  expect([problem(), icon('problem')]).toEqual(['Szukam GPS', ICONS['gps-searching']]);
  await pass(30_000);
  expect(spoken()).toContain('Brak GPS');
  expect([problem(), icon('problem')]).toEqual(['Brak GPS', ICONS['gps-none']]);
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
  expect(spoken()).toMatch(/^Kończę jazdę…\. Wysyłanie…\. Bluetooth/);
  expect(said()).toEqual([]);
});

test.each([
  ['pl', 0, 'Jazda czeka'],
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
  expect([problem(), icon('problem')]).toEqual([text, ICONS['send-waiting']]);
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
    expect([problem(), icon('problem')]).toEqual(['Słaba bateria 10%', ICONS['battery-low']]);
    expect(said()).toEqual(['Słaba bateria 10%']);
  });

  test('an event is used at once; an unknown level is a dash', async () => {
    await show();
    await act(async () => mockLevelEvent({ batteryLevel: 0.14 }));
    expect(spoken()).toContain('Słaba bateria 14%');
    await act(async () => mockLevelEvent({ batteryLevel: -1 }));
    expect(spoken()).toContain('Bateria —');
    expect(item('battery')!.findAllByType(Text).map((n) => n.props.children)).toEqual(['—']); // no made-up number
  });

  test('a screen that is not shown reads nothing', async () => {
    await show({ shown: false });
    await pass(60_000);
    expect(mockLevel).not.toHaveBeenCalled();
  });
});
