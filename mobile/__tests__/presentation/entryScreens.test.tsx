/** Entry screens in the new look (WEJSCIE-01, #470): copy, touch targets, labels, refusal of location. */
import React from 'react';
import { AccessibilityInfo, Alert, StyleSheet } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { observable } from '@legendapp/state';
import * as Location from 'expo-location';

jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('react-native-unistyles', () => {
  const { grandPrixTheme } = jest.requireActual('../../src/theme/grandPrix');
  return {
    StyleSheet: { create: (s: unknown) => (typeof s === 'function' ? s(grandPrixTheme, {}) : s) },
    useUnistyles: () => ({ theme: grandPrixTheme }),
  };
});
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: { View }, FadeIn: {}, SlideInRight: {} };
});
jest.mock('../../src/hooks/useImmersiveTheme', () => ({ useImmersiveTheme: () => ({ enabled: false }) }));
jest.mock('../../src/components/scene/SceneBackground', () => ({ SceneBackground: () => 'OLD-LOOK' }));
jest.mock('../../src/components/sprites/CyclistSprite', () => ({ CyclistSprite: () => 'OLD-LOOK' }));
jest.mock('../../src/components/ui/CrestIcon', () => ({ CrestIcon: () => 'OLD-LOOK' }));
jest.mock('../../src/components/ui/DepartmentIcon', () => ({ DepartmentIcon: () => 'OLD-LOOK' }));
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'undetermined' })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'denied' })),
  requestBackgroundPermissionsAsync: jest.fn(async () => ({ status: 'denied' })),
}));
jest.mock('../../src/services/api', () => ({
  AuthService: { getPublicTenants: jest.fn(), updateProfile: jest.fn(async () => ({ id: 1, tenant_id: 'a' })) },
  DepartmentService: { getTree: jest.fn(), selfJoin: jest.fn(async () => ({})) },
  EventService: { list: jest.fn(async () => []), join: jest.fn() },
}));
// The crash screen tells the updates about it; they are off here, as in every build so far (#560).
let mockRide: string | null = null;
const mockEndRide = jest.fn();
jest.mock('../../src/services/GpsSyncManager', () => ({
  getOpenRideState: () => mockRide,
  endOpenRideOnPhone: () => mockEndRide(),
}));
jest.mock('../../src/services/gpsEncryptedStorage', () => ({ initializeGpsStorage: async () => ({}) }));

import { AuthScreen } from '../../src/bootstrap/AuthScreen';
import { ErrorBoundary } from '../../src/bootstrap/ErrorBoundary';
import type { AuthBanner } from '../../src/bootstrap/authBanner';
import type { AuthMode } from '../../src/bootstrap/useAuthSession';
import { useI18n } from '../../src/i18n/useI18n';
import { ALPINE_HERO, ALPINE_WELCOME_HERO } from '../../src/presentation/alpine/icons';
import { EntryHero } from '../../src/presentation/entry/parts';
import { LoadingScreen } from '../../src/presentation/entry/LoadingScreen';
import { usePresentation } from '../../src/presentation/usePresentation';
import { OnboardingScreen } from '../../src/screens/OnboardingScreen';
import { AuthService, DepartmentService } from '../../src/services/api';
import { asRideAction } from '../../src/services/rideActions';
import { __resetAppUpdateForTests } from '../../src/updates/appUpdate';

let tree: TestRenderer.ReactTestRenderer | undefined;
const unmount = () => act(() => tree?.unmount());
const render = async (element: React.ReactElement) => {
  unmount();
  await act(async () => {
    tree = TestRenderer.create(element);
  });
};
const text = () => JSON.stringify(tree!.toJSON());
const find = (testID: string) => tree!.root.findAllByProps({ testID })[0];
const press = (testID: string) => act(async () => find(testID)!.props.onPress());

type Json = { type: string; props: Record<string, unknown>; children: (Json | string)[] | null };
function hostNodes(node: Json | Json[] | string | null = tree!.toJSON() as Json): Json[] {
  if (!node || typeof node === 'string') return [];
  if (Array.isArray(node)) return node.flatMap((n) => hostNodes(n));
  return [node, ...(node.children ?? []).flatMap((child) => hostNodes(child as Json))];
}
/** Every control is 48 dp high and has a name; every text and field follows the system text size. */
function expectAccessible() {
  const nodes = hostNodes();
  const controls = nodes.filter((n) => n.props.accessibilityRole === 'button');
  expect(controls.length).toBeGreaterThan(0);
  for (const control of controls) {
    const style = StyleSheet.flatten(control.props.style as object) as { minHeight?: number };
    expect(control.props.accessibilityLabel).toBeTruthy();
    expect(style.minHeight).toBeGreaterThanOrEqual(48);
  }
  for (const input of nodes.filter((n) => n.type === 'TextInput')) {
    expect(input.props.accessibilityLabel).toBeTruthy();
    expect(input.props.allowFontScaling).not.toBe(false);
  }
  for (const node of nodes.filter((n) => n.type === 'Text')) {
    expect(node.props.allowFontScaling).not.toBe(false);
    expect(node.props.numberOfLines).toBeUndefined();
  }
  expect(text()).not.toContain('OLD-LOOK');
}

function authScreen(mode: AuthMode, options: { submitting?: boolean; banner?: AuthBanner } = {}) {
  const handlers = { onSubmit: jest.fn(), onModeChange: jest.fn(), onSocialLogin: jest.fn(), onDismissBanner: jest.fn() };
  const auth = observable({
    mode, email: '', username: '', password: '', confirmPassword: '', isSubmitting: options.submitting ?? false,
  });
  return { handlers, element: <AuthScreen auth={auth} colors={{}} banner={options.banner} {...handlers} /> };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockRide = null;
  __resetAppUpdateForTests();
  delete process.env.EXPO_PUBLIC_SOCIAL_LOGIN;
  usePresentation.setState({ presentation: 'alpine' });
  useI18n.getState().setLocale('pl');
  jest.mocked(AuthService.getPublicTenants).mockResolvedValue([
    { id: 'a', name: 'Łódź' }, { id: 'b', name: 'Toruń' },
  ] as never);
  jest.mocked(DepartmentService.getTree).mockResolvedValue([{ id: 1, name: 'Szosa Łódź', children: [] }] as never);
});
afterEach(() => {
  unmount();
  tree = undefined;
});

describe('welcome (#926)', () => {
  const heroSource = () => tree!.root.findByType(EntryHero).findByType('Image' as never).props.source;

  test('the slogan and the picture of two riders, in both languages', async () => {
    await render(authScreen('welcome').element);
    expect(text()).toContain('Odkrywaj i jedź razem z innymi.');
    expect(heroSource()).toBe(ALPINE_WELCOME_HERO);
    expect(tree!.root.findByType(EntryHero).props.label).toBe(
      'Dwóch kolarzy na alpejskiej drodze nad jeziorem',
    );
    await act(async () => useI18n.getState().setLocale('en'));
    expect(text()).toContain('Explore and ride together with others.');
  });

  test('other screens keep the earlier picture', async () => {
    await render(<EntryHero width={360} height={140} focusY={0.38} />);
    expect(heroSource()).toBe(ALPINE_HERO);
  });

  test.each([360, 384])('%i dp with 150%% text: everything is there and can grow', async (width) => {
    const dimensions = jest
      .spyOn(require('react-native'), 'useWindowDimensions')
      .mockReturnValue({ width, height: 780, scale: 3, fontScale: 1.5 });
    await render(authScreen('welcome').element);
    expect(text()).toContain('Odkrywaj i jedź razem z innymi.');
    expect(find('auth-welcome-register')).toBeDefined();
    expect(find('auth-welcome-login')).toBeDefined();
    expectAccessible();
    dimensions.mockRestore();
  });
});

describe('nobody is signed in and a ride on the phone was not ended', () => {
  const button = () => find('signed-out-end-ride-button');
  beforeEach(() => {
    mockRide = 'paused';
    mockEndRide.mockReset().mockImplementation(async () => {
      mockRide = null;
    });
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  });
  const hold = async (ms: number) => {
    jest.useFakeTimers({ doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
    await act(async () => button()!.props.onPressIn());
    await act(async () => jest.advanceTimersByTime(ms));
    if (button()) await act(async () => button()!.props.onPressOut());
    jest.useRealTimers();
  };

  test.each(['welcome', 'login', 'register'] as const)('%s: it can be ended by holding', async (mode) => {
    await render(authScreen(mode).element);
    expect(text()).toContain(
      'Jazda może się jeszcze nagrywać. Nie blokuje logowania. Po zakończeniu wyśle ją konto, które ją zaczęło.',
    );
    expectAccessible();
    await hold(899);
    expect(mockEndRide).not.toHaveBeenCalled();
    await hold(900);
    expect(mockEndRide).toHaveBeenCalledTimes(1);
    expect(button()).toBeUndefined();
    expect(text()).toContain('Jazda zakończona i zapisana w telefonie.');
    expect(text()).not.toContain('może się jeszcze nagrywać');
  });

  test('not saved: the ride can be ended again', async () => {
    mockEndRide.mockRejectedValueOnce(new Error('storage'));
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await render(authScreen('welcome').element);
    await hold(900);
    expect(text()).toContain('Nie udało się zakończyć jazdy. Spróbuj ponownie.');
    await hold(900);
    expect(mockEndRide).toHaveBeenCalledTimes(2);
  });

  describe('the rider goes to another screen meanwhile', () => {
    const open = async (mode: AuthMode) => {
      unmount();
      await render(authScreen(mode).element);
    };

    test('while it is being saved: the new screen says so, and then that the ride is ended', async () => {
      let done!: () => void;
      mockEndRide.mockReturnValue(new Promise<void>((resolve) => (done = resolve)));
      await open('welcome');
      await hold(900);
      await open('login');
      expect(text()).toContain('Kończę jazdę…');
      expect(button()!.props.disabled).toBe(true);
      await act(async () => {
        mockRide = null;
        done();
      });
      expect(text()).toContain('Jazda zakończona i zapisana w telefonie.');
      await open('register');
      expect(find('signed-out-end-ride')).toBeUndefined();
    });

    test('after a failed save: the new screen still says so, until something else is done with a ride', async () => {
      mockEndRide.mockRejectedValueOnce(new Error('storage'));
      jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      await open('welcome');
      await hold(900);
      await open('login');
      expect(text()).toContain('Nie udało się zakończyć jazdy. Spróbuj ponownie.');
      await act(async () => asRideAction(async () => undefined));
      expect(text()).not.toContain('Nie udało się');
      expect(text()).toContain('Przytrzymaj, aby zakończyć jazdę');
    });
  });

  test.each([null, 'unknown'])('no ride is known (%s): nothing about it', async (ride) => {
    mockRide = ride;
    await render(authScreen('welcome').element);
    expect(find('signed-out-end-ride')).toBeUndefined();
  });
});

describe('loading and crash', () => {
  test('one loading screen', async () => {
    await render(<LoadingScreen />);
    expect(text()).toContain('Ładowanie…');
    expect(text()).not.toMatch(/CYKLO|Siedlce|DEPLOY/i);
  });

  test.each([['pl', 'Coś poszło nie tak'], ['en', 'Something went wrong']] as const)(
    'a crash is explained in the language of the app (%s)',
    async (locale, title) => {
      useI18n.getState().setLocale(locale);
      const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const Broken = () => {
        throw new Error('boom at https://example.test/5');
      };
      await render(<ErrorBoundary><Broken /></ErrorBoundary>);
      expect(text()).toContain(title);
      // A short code instead of a technical text, which may carry an address or a position.
      expect(text()).toMatch(/(Kod błędu|Error code): E-[0-9A-F]{4}"/);
      expect(text()).not.toMatch(/boom|example/);
      expect(text()).not.toContain('CRITICAL ERROR');
      log.mockRestore();
    },
  );
});

describe('welcome, sign-in, registration', () => {
  test('welcome leads to both forms', async () => {
    const { element, handlers } = authScreen('welcome');
    await render(element);
    expectAccessible();
    await press('auth-welcome-register');
    await press('auth-welcome-login');
    expect(handlers.onModeChange.mock.calls).toEqual([['register'], ['login']]);
  });

  test('fields and actions keep their order', async () => {
    const order = () =>
      hostNodes().filter((n) => n.type === 'TextInput').map((n) => n.props.testID);
    await render(authScreen('login').element);
    expectAccessible();
    expect(order()).toEqual(['auth-email', 'auth-password']);
    await render(authScreen('register').element);
    expectAccessible();
    expect(order()).toEqual(['auth-username', 'auth-email', 'auth-password', 'auth-confirm-password']);
  });

  describe.each(['legacy', 'alpine'] as const)('Google and Facebook (%s look)', (look) => {
    const offered = () =>
      ['auth-social-google', 'auth-social-facebook'].filter((id) => find(id)).length +
      (text().includes('Lub kontynuuj przez') ? 1 : 0);

    test.each([
      ['login', undefined, 0], ['register', undefined, 0],
      ['login', 'false', 0], ['register', 'false', 0],
      ['login', 'true', 3], ['register', 'true', 3],
    ] as const)('%s with the build flag %s', async (mode, flag, count) => {
      usePresentation.setState({ presentation: look });
      if (flag) process.env.EXPO_PUBLIC_SOCIAL_LOGIN = flag;
      await render(authScreen(mode).element);
      expect(offered()).toBe(count);
      expect(find('auth-submit')).toBeDefined();
    });
  });

  test('social sign-in and the switch between forms still work', async () => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN = 'true';
    const { element, handlers } = authScreen('login');
    await render(element);
    await press('auth-social-google');
    await press('auth-social-facebook');
    await press('auth-switch-mode');
    expect(handlers.onSocialLogin.mock.calls).toEqual([['google'], ['facebook']]);
    expect(handlers.onModeChange).toHaveBeenCalledWith('register');
  });

  test('while connecting the form says so and is locked', async () => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN = 'true';
    await render(authScreen('login', { submitting: true }).element);
    expect(text()).toContain('Łączenie…');
    for (const id of ['auth-submit', 'auth-switch-mode', 'auth-social-google', 'auth-social-facebook']) {
      expect(find(id)!.props.disabled).toBe(true);
    }
  });

  test('a forgotten password is asked for from the sign-in form only', async () => {
    await render(authScreen('register').element);
    expect(find('auth-forgot-password')).toBeUndefined();
    const { element, handlers } = authScreen('login');
    await render(element);
    await press('auth-forgot-password');
    expect(handlers.onDismissBanner).toHaveBeenCalled();
    expect(find('reset-password-screen')).toBeDefined();
    expectAccessible();
    await act(async () => tree!.root.findAllByProps({ accessibilityLabel: 'Wróć' })[0]!.props.onPress());
    expect(find('auth-submit')).toBeDefined();
  });

  test.each(['login', 'register'] as const)('%s: privacy and contact, and back to the form', async (mode) => {
    await render(authScreen(mode).element);
    await press('auth-privacy');
    expect(find('privacy-screen')).toBeDefined();
    expect(find('auth-submit')).toBeUndefined();
    expectAccessible();
    await act(async () => tree!.root.findAllByProps({ accessibilityLabel: 'Wróć' })[0]!.props.onPress());
    expect(find('auth-submit')).toBeDefined();
  });

  test('a message without details is shown once', async () => {
    const title = 'Uzupełnij wszystkie pola';
    await render(authScreen('login', { banner: { title, message: title, variant: 'warning' } }).element);
    expect(hostNodes().filter((n) => n.type === 'Text' && n.children?.includes(title))).toHaveLength(1);
    expectAccessible();
  });
});

describe('onboarding', () => {
  const onLogout = jest.fn();
  const start = async (onFinish = jest.fn()) => {
    await render(<OnboardingScreen user={{ username: 'rider' }} onFinish={onFinish} onLogout={onLogout} />);
    return onFinish;
  };
  const toFinish = async () => {
    await act(async () => find('onboarding-city-search')!.props.onChangeText('łó'));
    expect(text()).not.toContain('Toruń');
    await act(async () => tree!.root.findAllByProps({ accessibilityLabel: 'Łódź' })[0]!.props.onPress());
    await press('onboarding-city-next');
    expect(text()).toContain('Wybierz ekipę');
    expectAccessible();
    await press('onboarding-department-skip');
  };

  test('city list can be loaded again after an error', async () => {
    jest.mocked(AuthService.getPublicTenants).mockRejectedValueOnce(new Error('offline'));
    await start();
    expect(text()).toContain('Nie udało się pobrać listy miast.');
    expect(find('onboarding-city-next')!.props.disabled).toBe(true);
    await press('onboarding-city-retry');
    expect(text()).toContain('Toruń');
    expectAccessible();
  });

  test('a city that was not saved keeps the rider here and can be sent again', async () => {
    jest.mocked(AuthService.updateProfile).mockRejectedValueOnce(new Error('offline'));
    await start();
    await act(async () => tree!.root.findAllByProps({ accessibilityLabel: 'Łódź' })[0]!.props.onPress());
    await press('onboarding-city-next');
    expect(text()).toContain('Nie udało się zapisać miasta. Spróbuj ponownie.');
    expect(text()).not.toContain('Wybierz ekipę');
    expectAccessible();
    await press('onboarding-logout');
    expect(onLogout).toHaveBeenCalledTimes(1);
    await press('onboarding-city-next');
    expect(text()).toContain('Wybierz ekipę');
    expect(AuthService.updateProfile).toHaveBeenLastCalledWith({ tenant_id: 'a' });
  });

  test('the chosen city is announced as selected', async () => {
    await start();
    await act(async () => tree!.root.findAllByProps({ accessibilityLabel: 'Łódź' })[0]!.props.onPress());
    const selected = hostNodes().filter(
      (n) => (n.props.accessibilityState as { selected?: boolean } | undefined)?.selected,
    );
    expect(selected.map((n) => n.props.accessibilityLabel)).toEqual(['Łódź']);
  });

  test('refused location: our own message, then the ride without GPS', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const onFinish = await start();
    await toFinish();
    expectAccessible();
    await press('onboarding-finish-join');
    expect(alert).not.toHaveBeenCalled();
    expect(find('onboarding-location-denied')).toBeDefined();
    expect(onFinish).not.toHaveBeenCalled();
    expectAccessible();

    await press('onboarding-location-denied-close');
    expect(find('onboarding-location-denied')).toBeUndefined();
    expect(onFinish).not.toHaveBeenCalled();

    await press('onboarding-finish-join');
    await press('onboarding-continue-without-gps');
    expect(onFinish).toHaveBeenCalledWith({ refreshProfile: true });
    expect(Location.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
  });

  test('the old look still asks with the system alert', async () => {
    usePresentation.setState({ presentation: 'legacy' });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    jest.mocked(AuthService.getPublicTenants).mockResolvedValue([{ id: 'a', name: 'Łódź' }] as never);
    const onFinish = await start();
    for (const id of ['onboarding-city-next', 'onboarding-department-skip', 'onboarding-finish-join']) {
      await press(id);
    }
    expect(alert).toHaveBeenCalledTimes(1);
    expect(find('onboarding-location-denied')).toBeUndefined();
    await act(async () => alert.mock.calls[0]![2]![0]!.onPress?.());
    expect(onFinish).toHaveBeenCalledWith({ refreshProfile: true });
  });
});
