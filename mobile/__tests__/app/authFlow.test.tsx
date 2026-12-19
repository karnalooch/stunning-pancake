/**
 * Signed-out start of the app on the real AppRoot, useAuthSession, AuthScreen and
 * Legend-State bindings: only native modules, the network and the screens behind
 * the sign-in are replaced. Nothing re-renders AuthScreen here except the state it
 * reads, exactly as on a phone.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-unistyles', () => {
  const { grandPrixTheme } = jest.requireActual('../../src/theme/grandPrix');
  return {
    StyleSheet: {
      create: (s: unknown) => (typeof s === 'function' ? s(grandPrixTheme, {}) : s),
    },
    useUnistyles: () => ({ theme: grandPrixTheme }),
  };
});
jest.mock('expo-updates', () => ({
  useUpdates: () => ({ isDownloading: false, isUpdatePending: false }),
  reloadAsync: jest.fn(),
}));
jest.mock('@expo-google-fonts/press-start-2p', () => ({ useFonts: () => [true] }));
jest.mock('@expo-google-fonts/silkscreen', () => ({}));
jest.mock('@expo-google-fonts/vt323', () => ({}));
jest.mock('../../src/theme/useAlpineFonts', () => ({ useAlpineFonts: () => undefined }));
jest.mock('../../src/hooks/useChromeNight', () => ({ useChromeNight: () => undefined }));
jest.mock('../../src/services/SoundService', () => ({
  SoundService: { init: async () => undefined, cleanup: async () => undefined },
}));
jest.mock('../../src/presentation/entry/LoadingScreen', () => ({ LoadingScreen: () => null }));
jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/components/scene/SceneBackground', () => ({ SceneBackground: () => null }));
jest.mock('../../src/services/FirebaseService', () => ({
  initFirebase: () => undefined,
  firebaseCapture: () => undefined,
}));
jest.mock('../../src/services/BrandingService', () => ({ BrandingService: { fetch: () => undefined } }));
jest.mock('../../src/services/PushNotificationService', () => ({
  registerDevicePushToken: async () => undefined,
}));
jest.mock('../../src/services/OfflineCacheService', () => ({
  OfflineCacheService: { clearHistory: () => undefined },
}));
jest.mock('../../src/services/apiClient', () => ({ setOnSessionExpired: () => undefined }));
jest.mock('../../src/services/api', () => ({ AuthService: {} }));
jest.mock('../../src/services/authSession', () => ({
  SessionSupersededError: class extends Error {},
  restoreSessionFromStorage: async () => null,
  loginAndLoadProfile: jest.fn(),
  registerAndLogin: jest.fn(),
}));
jest.mock('../../src/features/ride/controller/useProductionRideController', () => {
  const ride = { onUserSessionReady: async () => undefined, onOfflineAccount: async () => 'no-ride' };
  return { useProductionRideController: () => ride };
});
jest.mock('../../src/features/ride/controller/useDeterministicRideController', () => ({}));
jest.mock('../../src/screens/OnboardingScreen', () => ({ OnboardingScreen: () => 'ONBOARDING' }));
jest.mock('../../src/app/navigation/LegacyNavigationBridge', () => ({
  LegacyNavigationBridge: () => 'SHELL',
}));

import { AppRoot } from '../../src/app/AppRoot';
import { usePresentation } from '../../src/presentation/usePresentation';
import { AuthAppError, NetworkAppError } from '../../src/services/appError';
import { loginAndLoadProfile, registerAndLogin } from '../../src/services/authSession';

let tree: TestRenderer.ReactTestRenderer;

const has = (testID: string) => tree.root.findAllByProps({ testID }).length > 0;
const byId = (testID: string) => tree.root.findAllByProps({ testID })[0]!;
const press = (testID: string) => act(async () => byId(testID).props.onPress());
const type = (testID: string, value: string) =>
  act(async () => byId(testID).props.onChangeText(value));
const screen = () => JSON.stringify(tree.toJSON());

describe.each(['legacy', 'alpine'] as const)('%s look', (look) => {
  beforeEach(async () => {
    jest.clearAllMocks();
    usePresentation.setState({ presentation: look });
    await act(async () => {
      tree = TestRenderer.create(<AppRoot />);
    });
    expect(has('auth-welcome-login')).toBe(true);
  });
  afterEach(() => act(() => tree.unmount()));

  test('"MAM JUŻ KONTO" opens the sign-in form', async () => {
    await press('auth-welcome-login');
    expect(has('auth-welcome-login')).toBe(false);
    expect(has('auth-email')).toBe(true);
    expect(has('auth-username')).toBe(false);
  });

  test('"UTWÓRZ KONTO" opens the registration form', async () => {
    await press('auth-welcome-register');
    expect(has('auth-username')).toBe(true);
    expect(has('auth-confirm-password')).toBe(true);
  });

  test('typed sign-in data stays in the fields and leads past the sign-in', async () => {
    let answer!: (user: unknown) => void;
    jest.mocked(loginAndLoadProfile).mockReturnValue(
      new Promise((resolve) => {
        answer = resolve as typeof answer;
      }),
    );
    await press('auth-welcome-login');
    await type('auth-email', 'rider');
    await type('auth-password', 'secret');
    // A controlled TextInput is reset to `value` unless the screen renders again.
    expect(byId('auth-email').props.value).toBe('rider');
    expect(byId('auth-password').props.value).toBe('secret');

    await press('auth-submit');
    expect(byId('auth-submit').props.disabled).toBe(true);
    expect(loginAndLoadProfile).toHaveBeenCalledWith('rider', 'secret');

    await act(async () => answer({ id: 7, username: 'rider', tenant_id: null }));
    expect(screen()).toContain('ONBOARDING');
  });

  test('a refused sign-in shows the reason and unlocks the form', async () => {
    jest.mocked(loginAndLoadProfile).mockRejectedValue(new Error('Refused by the server'));
    await press('auth-welcome-login');
    await type('auth-email', 'rider');
    await type('auth-password', 'wrong');
    await press('auth-submit');
    expect(screen()).toContain('Refused by the server');
    expect(byId('auth-submit').props.disabled).toBe(false);
  });

  test('registration sends the typed data', async () => {
    jest.mocked(registerAndLogin).mockResolvedValue({ id: 8, username: 'new' } as never);
    await press('auth-welcome-register');
    await type('auth-username', 'new');
    await type('auth-email', 'new@example.com');
    await type('auth-password', 'secret');
    await type('auth-confirm-password', 'secret');
    expect(byId('auth-confirm-password').props.value).toBe('secret');
    await press('auth-submit');
    expect(registerAndLogin).toHaveBeenCalledTimes(1);
    expect(screen()).toContain('ONBOARDING');
  });
});

describe('alpine look: messages of a failed attempt', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    usePresentation.setState({ presentation: 'alpine' });
    await act(async () => {
      tree = TestRenderer.create(<AppRoot />);
    });
  });
  afterEach(() => act(() => tree.unmount()));

  const signIn = async () => {
    await press('auth-welcome-login');
    await type('auth-email', 'rider');
    await type('auth-password', 'secret');
    await press('auth-submit');
  };

  test('wrong credentials: what to check, not the text of the server', async () => {
    jest.mocked(loginAndLoadProfile).mockRejectedValue(new AuthAppError('No active account found'));
    await signIn();
    expect(screen()).toContain('Logowanie nie powiodło się');
    expect(screen()).toContain('Sprawdź e-mail lub nazwę zawodnika i hasło.');
    expect(screen()).not.toContain('No active account found');
  });

  test('no answer from the server', async () => {
    jest.mocked(loginAndLoadProfile).mockRejectedValue(new NetworkAppError('Network Error'));
    await signIn();
    expect(screen()).toContain('Brak połączenia z serwerem');
    expect(screen()).toContain('Sprawdź internet i spróbuj ponownie.');
  });

  test('a server error keeps its own text', async () => {
    jest
      .mocked(loginAndLoadProfile)
      .mockRejectedValue(new NetworkAppError('Za dużo prób', { status: 429 }));
    await signIn();
    expect(screen()).toContain('Za dużo prób');
  });

  test('different passwords are reported at the field and nothing is sent', async () => {
    await press('auth-welcome-register');
    await type('auth-username', 'new');
    await type('auth-email', 'new@example.com');
    await type('auth-password', 'secret');
    await type('auth-confirm-password', 'secrets');
    await press('auth-submit');
    expect(has('auth-message')).toBe(false);
    expect(byId('auth-confirm-password').props.error).toBe('Hasła nie są zgodne');
    expect(registerAndLogin).not.toHaveBeenCalled();
  });
});
