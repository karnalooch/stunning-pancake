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
jest.mock('../../src/hooks/useMotionPolicy', () => ({ useMotionPolicy: () => ({ allowSpriteAnim: false }) }));
const mockRefreshProgress = jest.fn();
jest.mock('../../src/hooks/useGameProgress', () => ({
  useGameProgress: () => ({
    progression: { streakDays: 4 },
    level: 5,
    xpBar: { current: 128, max: 500, pct: 25.6 },
    refresh: mockRefreshProgress,
  }),
}));
let mockStats: Record<string, unknown>;
jest.mock('../../src/hooks/useRiderStats', () => ({ useRiderStats: () => mockStats }));
const mockWaiting = jest.fn((_owner: number): number | null => null);
jest.mock('../../src/services/GpsSyncManager', () => ({
  lastMomentOfWaitingRides: (owner: number) => mockWaiting(owner),
}));
jest.mock('../../src/services/gpsOwner', () => ({
  getActiveGpsOwner: () => 1,
  subscribeActiveGpsOwner: () => () => undefined,
}));
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: jest.fn() } }));

import { useI18n } from '../../src/i18n/useI18n';
import { YouAlpine } from '../../src/screens/alpine/YouAlpine';

const USER = { username: 'zawodnik', email: 'zawodnik@example.com', tenant_name: 'Łódź' };
const RIDES = [
  { id: 1, type: 'BIKE', distance: 100400, end_time: '2026-07-01T09:00:00Z' },
  { id: 2, type: 'BIKE', distance: 30600, end_time: '2026-07-02T09:00:00Z' },
];
const refresh = jest.fn();
let opened: TestRenderer.ReactTestRenderer | undefined;

function you(stats: Record<string, unknown> = {}, user: React.ComponentProps<typeof YouAlpine>['user'] = USER) {
  mockStats = { items: RIDES, loading: false, offline: false, error: false, noConnection: false, refresh, ...stats };
  const props = { user, onOpenSettings: jest.fn(), onOpenHistory: jest.fn() };
  act(() => opened?.unmount());
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = opened = TestRenderer.create(<YouAlpine {...props} />);
  });
  const found = (testID: string) => tree.root.findAllByProps({ testID });
  return {
    props,
    text: () => tree.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join('')).join('|'),
    has: (testID: string) => found(testID).length > 0,
    label: (testID: string) => found(testID).find((n) => n.props.accessibilityLabel)?.props.accessibilityLabel,
    press: (testID: string) => act(() => found(testID).find((n) => n.props.onPress)!.props.onPress()),
  };
}

beforeEach(() => {
  act(() => opened?.unmount());
  opened = undefined;
  jest.clearAllMocks();
  act(() => useI18n.getState().setLocale('pl'));
});

test('account, results, history and progress', () => {
  const { text, label, press, props } = you();
  expect(label('you-account')).toBe('zawodnik, zawodnik@example.com, Łódź');
  expect(text()).toContain('131,0 km|dystans|2|aktywności');
  expect(label('you-progress')).toBe(
    'Poziom 5, 128 / 500 XP. Dni z rzędu w aplikacji: 4. Liczone tylko w tym telefonie.',
  );
  press('you-history');
  press('you-screen-settings');
  expect(props.onOpenHistory).toHaveBeenCalledTimes(1);
  expect(props.onOpenSettings).toHaveBeenCalledTimes(1);
});

test('only what is known about the account', () => {
  expect(you({}, { username: 'zawodnik' }).label('you-account')).toBe('zawodnik');
  expect(you({}, null).has('you-account')).toBe(false);
});

test('no ride yet: no zeros', () => {
  const { text, has } = you({ items: [] });
  expect(text()).toContain('Wyniki pojawią się po pierwszej jeździe.');
  expect(has('rider-results')).toBe(false);
});

test('a ride still going on is not counted', () => {
  const { text } = you({ items: [...RIDES, { id: 3, type: 'BIKE', distance: 5000, end_time: null }] });
  expect(text()).toContain('131,0 km|dystans|2|aktywności');
});

test('loading keeps the rest of the screen', () => {
  const { text, has } = you({ items: [], loading: true });
  expect(text()).toContain('Pobieranie wyników…');
  expect(text()).not.toContain('po pierwszej jeździe');
  expect([has('you-account'), has('you-history'), has('you-progress')]).toEqual([true, true, true]);
});

test('an error can be tried again', () => {
  const { text, press } = you({ items: [], error: true });
  expect(text()).toContain('Nie udało się pobrać wyników|Spróbuj jeszcze raz za chwilę.');
  press('rider-results-retry');
  expect(refresh).toHaveBeenCalledTimes(1);
});

test('no connection and nothing on the phone', () => {
  const { text } = you({ items: [], error: true, noConnection: true });
  expect(text()).toContain('Brak połączenia z serwerem|Wyniki pojawią się, gdy wróci internet.');
  expect(text()).not.toContain('Nie udało się pobrać wyników');
});

test('no connection: results kept on the phone, and it says so', () => {
  const { has, text } = you({ offline: true, noConnection: true });
  expect([has('you-offline'), has('rider-results')]).toEqual([true, true]);
  expect(text()).toContain('Brak połączenia z serwerem|Pokazujemy jazdy zapisane w telefonie.');
  expect(text()).not.toContain('policzone');
});

test('the server failed: saved data, not "no connection"; a ride waiting to be sent is mentioned', () => {
  mockWaiting.mockReturnValue(1);
  const { text } = you({ offline: true, noConnection: false });
  expect(text()).toContain('Zapisane dane|');
  expect(text()).toContain('Jazdy, które czekają na wysłanie, nie są jeszcze policzone.');
  expect(text()).not.toContain('Brak połączenia');
  mockWaiting.mockImplementation(() => {
    throw new Error('store');
  });
  expect(you({ offline: true }).text()).not.toContain('policzone');
  mockWaiting.mockReset().mockReturnValue(null);
});

test('the server answered, but a ride still waits to be sent: results without it, and it says so', () => {
  mockWaiting.mockReturnValue(1);
  const waits = 'Jazdy, które czekają na wysłanie, nie są jeszcze policzone.';
  for (const items of [RIDES, []]) {
    const { text, has } = you({ items });
    expect(has('you-offline-waiting')).toBe(true);
    expect(text()).toContain(waits);
    expect(text()).not.toMatch(/Zapisane dane|Brak połączenia/);
  }
  expect(you({ loading: true }).text()).toContain(waits); // refreshing, the results are still there
  for (const none of [{ loading: true }, { error: true }]) {
    expect(you({ items: [], ...none }).text()).not.toContain(waits);
  }
  mockWaiting.mockReset().mockReturnValue(null);
  expect(you().text()).not.toContain(waits);
});

test('during a ride the open tab does not read the queue every second', () => {
  mockStats = { items: RIDES, loading: false, offline: false, error: false, noConnection: false, refresh };
  const view = (sendingOverdue: boolean) => (
    <YouAlpine user={USER} sendingOverdue={sendingOverdue} onOpenSettings={jest.fn()} onOpenHistory={jest.fn()} />
  );
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(view(false));
  });
  const waits = () => tree.root.findAllByProps({ testID: 'you-offline-waiting' }).length > 0;
  const tenSeconds = (sendingOverdue: boolean) => {
    for (let s = 0; s < 10; s += 1) act(() => tree.update(view(sendingOverdue)));
  };
  tenSeconds(false);
  expect([mockWaiting.mock.calls.length, waits()]).toEqual([1, false]);

  mockWaiting.mockReturnValue(1);
  tenSeconds(true); // the sending state changed once
  expect([mockWaiting.mock.calls.length, waits()]).toEqual([2, true]);
  expect(refresh).not.toHaveBeenCalled();

  mockWaiting.mockReturnValue(null);
  tenSeconds(false); // sent: the results are loaded again, now with that ride
  expect([mockWaiting.mock.calls.length, waits()]).toEqual([3, false]);
  expect(refresh).toHaveBeenCalledTimes(1);

  act(() => mockFocus());
  expect(mockWaiting).toHaveBeenCalledTimes(4);
  act(() => tree.unmount());
});

test('coming back to the tab loads again, the first opening does not do it twice', () => {
  you();
  expect(refresh).not.toHaveBeenCalled();
  act(() => mockFocus());
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(mockRefreshProgress).toHaveBeenCalledTimes(1);
});
