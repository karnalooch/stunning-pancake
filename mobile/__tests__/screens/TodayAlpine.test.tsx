import React from 'react';
import { StyleSheet } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
let mockFocus: () => void = () => undefined;
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect: () => void) => {
    const { useEffect } = jest.requireActual('react');
    useEffect(() => {
      mockFocus = effect;
      effect();
    }, [effect]);
  },
}));
jest.mock('../../src/components/DevEnvironmentBanner', () => ({ DevEnvironmentBanner: () => null }));
jest.mock('../../src/hooks/useMotionPolicy', () => ({ useMotionPolicy: () => ({ allowSpriteAnim: false }) }));
let mockNotice: Record<string, unknown> | null = null;
const mockDismiss = jest.fn();
jest.mock('../../src/hooks/usePlatformNotices', () => ({
  usePlatformNotices: () => ({ notice: mockNotice, dismiss: mockDismiss }),
}));
let mockStats: Record<string, unknown>;
jest.mock('../../src/hooks/useRiderStats', () => ({ useRiderStats: () => mockStats }));
jest.mock('../../src/services/HapticService', () => ({ HapticService: { trigger: jest.fn() } }));

import { useI18n } from '../../src/i18n/useI18n';
import { AlpineTabBar } from '../../src/navigation/AlpineTabBar';
import { ALPINE_START } from '../../src/theme/alpineIvoryParts';
import { TodayAlpine } from '../../src/screens/alpine/TodayAlpine';

const RIDE = { id: 7, type: 'BIKE', distance: 12400, duration: 2730, start_time: '2026-07-01T08:00:00Z' };

function ui(element: React.ReactElement) {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(element);
  });
  const text = () =>
    tree.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join('')).join('|');
  const has = (testID: string) => tree.root.findAllByProps({ testID }).length > 0;
  const press = (testID: string) => act(() => tree.root.findAllByProps({ testID })[0]!.props.onPress());
  return { tree, text, has, press };
}

function today(overrides: Partial<React.ComponentProps<typeof TodayAlpine>> = {}) {
  const props = {
    tenantId: null,
    isRecording: false,
    liveSpeed: 24.36,
    liveDistance: 3.2,
    onOpenStartRide: jest.fn(),
    onGoToRide: jest.fn(),
    onOpenSettings: jest.fn(),
    onOpenHistory: jest.fn(),
    ...overrides,
  };
  return { props, ...ui(<TodayAlpine {...props} />) };
}

let refresh: jest.Mock;
beforeEach(() => {
  refresh = jest.fn();
  mockStats = { items: [RIDE], latest: RIDE, loading: false, offline: false, error: false, refresh };
  mockNotice = null;
});

describe('Today', () => {
  test('last ride, start and settings', () => {
    const { text, press, props } = today();
    expect(text()).toContain('Gotowy na jazdę?');
    expect(text()).toContain('12,4 km');
    press('home-open-start-ride');
    press('home-settings');
    press('home-last-ride');
    expect(props.onOpenStartRide).toHaveBeenCalledTimes(1);
    expect(props.onOpenSettings).toHaveBeenCalledTimes(1);
    expect(text()).not.toContain('Ustawienia'); // an icon; its name is checked in SettingsButton.test
    expect(props.onOpenHistory).toHaveBeenCalledTimes(1);
  });

  test('no rides: says so, invents nothing', () => {
    mockStats = { ...mockStats, latest: null };
    const { text, has } = today();
    expect(has('home-first-use-empty')).toBe(true);
    expect(has('home-last-ride')).toBe(false);
    expect(text()).not.toMatch(/\d/);
  });

  test('loading is not shown as "no rides"', () => {
    mockStats = { ...mockStats, latest: null, loading: true };
    const { text, has } = today();
    expect(has('home-first-use-empty')).toBe(false);
    expect(text()).toContain('Ładowanie');
  });

  test('an error offers a retry', () => {
    mockStats = { ...mockStats, latest: null, error: true };
    const { has, press } = today();
    expect(has('home-first-use-empty')).toBe(false);
    press('home-stats-retry');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  test('opened without coverage: loads again once, when the server confirms the account', () => {
    const { tree, props } = today({ accountConfirmed: false });
    expect(refresh).not.toHaveBeenCalled();
    for (let i = 0; i < 2; i += 1) act(() => tree.update(<TodayAlpine {...props} accountConfirmed />));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  test('a retry shows loading at once, with nothing to press twice', () => {
    mockStats = { ...mockStats, latest: null, error: true, loading: true };
    const { text, has } = today();
    expect(text()).toContain('Ładowanie');
    expect(has('home-stats-retry')).toBe(false);
  });

  test('without coverage the saved ride stays', () => {
    mockStats = { ...mockStats, offline: true, noConnection: true };
    const { has, text } = today();
    expect(has('home-stats-offline')).toBe(true);
    expect(text()).toContain('Brak połączenia z serwerem');
    expect(has('home-last-ride')).toBe(true);
  });

  test('a ride in progress replaces the start button', () => {
    const { text, has, press, props } = today({ isRecording: true });
    expect(has('home-open-start-ride')).toBe(false);
    expect(text()).toContain('24,4 km/h');
    expect(text()).toContain('3,2 km');
    press('home-go-to-ride');
    expect(props.onGoToRide).toHaveBeenCalledTimes(1);
  });

  test('messages: unsent ride, result of the last ride, notice of the operator', () => {
    const onGpsRecoveryPress = jest.fn();
    const onDismissRideEdgeMessage = jest.fn();
    mockNotice = {
      id: 5, severity: 'info', dismissible: true,
      title_pl: 'Przerwa', title_en: 'Break', body_pl: 'W nocy', body_en: 'At night',
    };
    const { text, press, tree } = today({
      gpsRecoveryVisible: true,
      onGpsRecoveryPress,
      rideEdgeMessage: { title: 'Wysłano', message: 'Jazda jest na serwerze', variant: 'success' },
      onDismissRideEdgeMessage,
    });
    expect(text()).toContain('Przerwa');
    expect(text()).not.toContain('At night');
    press('gps-recovery');
    expect(onGpsRecoveryPress).toHaveBeenCalledTimes(1);
    const close = tree.root.findAll((n) => n.props.label === 'Zamknij');
    expect(close).toHaveLength(2);
    for (const link of close) act(() => link.props.onPress());
    expect(onDismissRideEdgeMessage).toHaveBeenCalledTimes(1);
    expect(mockDismiss).toHaveBeenCalledWith(5);
  });

  test('a critical notice is an alert, in the language of the app; without closing when the operator says so', () => {
    mockNotice = {
      id: 5, severity: 'critical', dismissible: false,
      title_pl: 'Przerwa', title_en: 'Break', body_pl: 'W nocy', body_en: 'At night',
    };
    act(() => useI18n.getState().toggleLocale());
    const first = today();
    expect(first.text()).toContain('Break|At night');
    expect(first.text()).not.toContain('Close');
    expect(first.tree.root.findAllByProps({ accessibilityRole: 'alert' }).length).toBeGreaterThan(0);
    mockNotice = { ...mockNotice, dismissible: true };
    const { tree } = today();
    expect(tree.root.findAllByProps({ accessibilityLabel: 'Close: Break' }).length).toBeGreaterThan(0);
    act(() => useI18n.getState().toggleLocale());
  });

  test('coming back to Today loads the history again, the first visit does not', () => {
    today();
    expect(refresh).not.toHaveBeenCalled();
    act(() => mockFocus());
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  test('English', () => {
    act(() => useI18n.getState().toggleLocale());
    const { text } = today();
    expect(text()).toContain('Ready to ride?');
    expect(text()).toContain('12.4 km');
    act(() => useI18n.getState().toggleLocale());
  });
});

describe('tab bar', () => {
  const routes = ['Today', 'Discover', 'StartRide', 'Club', 'You', 'Tracking'].map((name) => ({ key: name, name }));
  const bar = (index = 0, defaultPrevented = false) => {
    const navigation = { emit: jest.fn(() => ({ defaultPrevented })), navigate: jest.fn() };
    const props = { state: { index, routes }, navigation, insets: { top: 0, bottom: 30, left: 0, right: 0 } };
    return { navigation, ...ui(<AlpineTabBar {...(props as unknown as BottomTabBarProps)} />) };
  };

  test('five tabs in order, without the ride screen; 48 dp, named, the open one marked', () => {
    const { tree } = bar(1);
    const tabs = tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button');
    expect(tabs.map((n) => n.props.testID)).toEqual(['tab-today', 'tab-discover', 'tab-start-ride', 'tab-club', 'tab-you']);
    expect(tabs.map((n) => n.props.accessibilityLabel)).toEqual(['Dzisiaj', 'Odkrywaj', 'Start', 'Klub', 'Ty']);
    expect(tabs.map((n) => n.props.accessibilityState.selected)).toEqual([false, true, false, false, false]);
    for (const tab of tabs) expect(StyleSheet.flatten(tab.props.style).minHeight).toBeGreaterThanOrEqual(48);
  });

  test('Start is olive, with a dark label and triangle, and outlined when open', () => {
    const start = (index: number) =>
      bar(index).tree.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'tab-start-ride')[0]!;
    const tab = start(0);
    expect(StyleSheet.flatten(tab.findByType('Text' as never).props.style).color).toBe(ALPINE_START.ink);
    expect(StyleSheet.flatten(tab.findByType('Image' as never).props.style).tintColor).toBe(ALPINE_START.ink);
    expect(StyleSheet.flatten(tab.props.style).borderColor).toBe('transparent');
    const open = routes.findIndex((route) => route.name === 'StartRide');
    expect(StyleSheet.flatten(start(open).props.style).borderColor).toBe(ALPINE_START.ink);
  });

  test('switches the tab once, and not when it is open or the press was prevented', () => {
    const other = bar();
    other.press('tab-club');
    expect(other.navigation.emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'Club', canPreventDefault: true });
    expect(other.navigation.navigate).toHaveBeenCalledWith('Club');
    const same = bar();
    same.press('tab-today');
    expect(same.navigation.emit).toHaveBeenCalled();
    expect(same.navigation.navigate).not.toHaveBeenCalled();
    const prevented = bar(0, true);
    prevented.press('tab-club');
    expect(prevented.navigation.navigate).not.toHaveBeenCalled();
  });
});
