/** Tab "Klub": the city and the rider's own results, and nothing the home server does not have (#515). */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
const mockFocused = new Set<() => void>();
const mockFocus = () => mockFocused.forEach((effect) => effect());
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect: () => void) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(() => {
      mockFocused.add(effect);
      effect();
      return () => void mockFocused.delete(effect);
    }, [effect]);
  },
}));
jest.mock('../../src/components/DevEnvironmentBanner', () => ({ DevEnvironmentBanner: () => null }));
// The event section has its own tests (ClubEvent.test.tsx).
jest.mock('../../src/screens/alpine/ClubEvent', () => ({ ClubEvent: () => null }));
jest.mock('../../src/hooks/useMotionPolicy', () => ({ useMotionPolicy: () => ({ allowSpriteAnim: false }) }));
let mockStats: Record<string, unknown>;
jest.mock('../../src/hooks/useRiderStats', () => ({ useRiderStats: () => mockStats }));
jest.mock('../../src/services/GpsSyncManager', () => ({ lastMomentOfWaitingRides: () => 1 }));
jest.mock('../../src/services/gpsOwner', () => ({
  getActiveGpsOwner: () => 1,
  subscribeActiveGpsOwner: () => () => undefined,
}));
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: jest.fn() } }));

import { useI18n } from '../../src/i18n/useI18n';
import { ClubAlpine } from '../../src/screens/alpine/ClubAlpine';

const RIDES = [
  { id: 1, distance: 100400, end_time: '2026-07-01T09:00:00Z' },
  { id: 2, distance: 30600, end_time: '2026-07-02T09:00:00Z' },
];
const refresh = jest.fn();
const props = { city: 'Łódź', onOpenSettings: jest.fn(), onOpenStartRide: jest.fn() };

let tree: TestRenderer.ReactTestRenderer | undefined;
const close = () => {
  act(() => tree?.unmount());
  tree = undefined;
};
function club(stats: Record<string, unknown> = {}, extra: Partial<React.ComponentProps<typeof ClubAlpine>> = {}) {
  close();
  mockStats = { items: RIDES, loading: false, offline: false, error: false, noConnection: false, refresh, ...stats };
  act(() => {
    tree = TestRenderer.create(<ClubAlpine {...props} {...extra} />);
  });
  return tree!.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join('')).join('|');
}
const found = (testID: string) => tree!.root.findAllByProps({ testID });
const press = (testID: string) => act(() => found(testID).find((n) => n.props.onPress)!.props.onPress());

beforeEach(() => {
  jest.clearAllMocks();
  act(() => useI18n.getState().setLocale('pl'));
});
afterEach(close);

test('the city and the results, without a word about a ranking that is not there', () => {
  const text = club();
  expect(text).toContain('Twoje miasto|Łódź|Twoje wyniki|131,0 km|dystans|2|aktywności');
  expect(text).not.toMatch(/ranking/i);
  press('club-screen-settings');
  expect(props.onOpenSettings).toHaveBeenCalledTimes(1);
});

test.each([undefined, null, ' '])('no city in the account (%j): no empty section', (city) => {
  expect(club({}, { city })).not.toContain('Twoje miasto');
});

test('no ride yet: leads to one, unless a ride is being recorded', () => {
  expect(club({ items: [] })).toContain('Wyniki pojawią się po pierwszej jeździe.');
  press('club-start-ride');
  expect(props.onOpenStartRide).toHaveBeenCalledTimes(1);
  club({ items: [] }, { onOpenStartRide: undefined });
  expect(found('club-start-ride')).toEqual([]);
});

test.each<[string, Record<string, unknown>, string]>([
  ['loading', { items: [], loading: true }, 'Pobieranie wyników…'],
  ['an error', { items: [], error: true }, 'Nie udało się pobrać wyników'],
  ['no connection', { items: [], error: true, noConnection: true }, 'Brak połączenia z serwerem|Wyniki pojawią się, gdy wróci internet.'],
  ['rides from the phone', { offline: true }, 'Zapisane dane|'],
])('%s: the city and the note stay', (_name, stats, message) => {
  const text = club(stats);
  for (const part of [message, 'Łódź']) expect(text).toContain(part);
});

test.each([360, 384])('%i dp with 150%% text: city, results and the way to a ride, nothing cut off', (width) => {
  const dimensions = jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width, height: 780, scale: 3, fontScale: 1.5 });
  expect(club({ items: [] })).toContain('Łódź');
  for (const node of tree!.root.findAllByType('Text' as never)) {
    expect(node.props.numberOfLines).toBeUndefined();
    expect(node.props.allowFontScaling).not.toBe(false);
  }
  expect(found('club-start-ride').length).toBeGreaterThan(0);
  dimensions.mockRestore();
});

test('a retry and coming back load again', () => {
  club({ items: [], error: true });
  press('rider-results-retry');
  act(() => mockFocus());
  expect(refresh).toHaveBeenCalledTimes(2);
});
