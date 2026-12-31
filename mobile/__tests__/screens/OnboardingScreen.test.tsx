/* eslint-disable @typescript-eslint/no-require-imports */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { stringsEn } from '../../src/i18n/strings.en';
import { usePresentation } from '../../src/presentation/usePresentation';
import { OnboardingScreen } from '../../src/screens/OnboardingScreen';
import { NetworkAppError } from '../../src/services/appError';

jest.mock('react-native-unistyles', () => ({
  useUnistyles: () => ({
    theme: {
      colors: {
        background: '#000',
        primary: '#f0f',
        secondary: '#999',
        onBackground: '#fff',
        onPrimary: '#fff',
        parchment: '#222',
        primaryContainer: '#333',
        surfaceContainerLowest: '#111',
        outlineVariant: '#555',
        goldAmber: '#c90',
        selection: '#444',
        selectionBorder: '#c90',
        onSelection: '#fff',
        hudBackground: '#000',
        hudText: '#fff',
        hudSurface: '#222',
        gpGoldLight: '#fd9',
      },
    },
  }),
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: ({ children }: { children: React.ReactNode }) => <View>{children}</View> };
});

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const AnimatedView = ({ children }: { children: React.ReactNode }) => <View>{children}</View>;
  return {
    __esModule: true,
    default: { View: AnimatedView },
    useSharedValue: (v: number) => ({ value: v }),
    useAnimatedStyle: (updater: () => object) => updater(),
    withTiming: (v: number) => v,
    FadeIn: {},
    FadeOut: {},
    SlideInRight: {},
  };
});

jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  requestBackgroundPermissionsAsync: jest.fn(),
}));

jest.mock('../../src/hooks/useImmersiveTheme', () => ({
  useImmersiveTheme: () => ({ enabled: false }),
}));

jest.mock('../../src/components/scene/SceneBackground', () => {
  const { View } = require('react-native');
  return { SceneBackground: () => <View /> };
});

jest.mock('../../src/components/sprites/CyclistSprite', () => {
  const { View } = require('react-native');
  return { CyclistSprite: () => <View /> };
});

jest.mock('../../src/components/ui/CrestIcon', () => {
  const { View } = require('react-native');
  return { CrestIcon: () => <View /> };
});

jest.mock('../../src/components/ui/DepartmentIcon', () => {
  const { View } = require('react-native');
  return { DepartmentIcon: () => <View /> };
});

jest.mock('../../src/services/api', () => ({
  AuthService: {
    getPublicTenants: jest.fn(),
    getProfile: jest.fn(),
    updateProfile: jest.fn(),
  },
  DepartmentService: {
    getTree: jest.fn(),
    selfJoin: jest.fn(),
  },
  EventService: {
    list: jest.fn(),
    join: jest.fn(),
  },
}));

jest.mock('../../src/i18n/useI18n', () => {
  const { stringsEn: realStringsEn } = jest.requireActual('../../src/i18n/strings.en') as {
    stringsEn: typeof import('../../src/i18n/strings.en').stringsEn;
  };
  return {
    useI18n: () => ({
      locale: 'en',
      t: realStringsEn,
      setLocale: jest.fn(),
      toggleLocale: jest.fn(),
    }),
  };
});

type ApiMocks = {
  AuthService: {
    getPublicTenants: jest.Mock;
    getProfile: jest.Mock;
    updateProfile: jest.Mock;
  };
  DepartmentService: {
    getTree: jest.Mock;
    selfJoin: jest.Mock;
  };
  EventService: {
    list: jest.Mock;
    join: jest.Mock;
  };
};

type LocationMocks = {
  getForegroundPermissionsAsync: jest.Mock;
  requestForegroundPermissionsAsync: jest.Mock;
  requestBackgroundPermissionsAsync: jest.Mock;
};

const apiMocks = (): ApiMocks => jest.requireMock('../../src/services/api') as ApiMocks;
const locationMocks = (): LocationMocks => jest.requireMock('expo-location') as LocationMocks;

let tree: TestRenderer.ReactTestRenderer | undefined;

const waitForResult = async <T,>(
  probe: () => T,
  label: string,
  maxAttempts = 40,
): Promise<T> => {
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      return probe();
    } catch (error) {
      lastError = error;
    }
    await act(async () => {
      await Promise.resolve();
    });
  }

  const detail = lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(`Timed out waiting for ${label}: ${detail}`);
};

const waitForEnabledControl = async (testID: string) =>
  waitForResult(() => {
    if (!tree) throw new Error('onboarding renderer is not mounted');
    const controls = tree.root.findAll(
      (node) =>
        node.props?.testID === testID &&
        node.props?.accessibilityRole === 'button' &&
        typeof node.props?.onPress === 'function',
    );
    if (controls.length !== 1) {
      throw new Error(`expected exactly one pressable control "${testID}", found ${controls.length}`);
    }
    const node = controls[0];
    if (!node) throw new Error(`pressable control "${testID}" disappeared`);
    if (node.props.disabled === true) {
      throw new Error(`control "${testID}" is still disabled`);
    }
    return node;
  }, `enabled control ${testID}`);

const pressControl = async (testID: string) => {
  const node = await waitForEnabledControl(testID);
  await act(async () => {
    node.props.onPress();
  });
};

const flattenRenderedText = (node: unknown): string => {
  if (node == null) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flattenRenderedText).join('');
  if (typeof node === 'object' && 'children' in node) {
    const children = (node as { children?: unknown[] | null }).children ?? [];
    return children.map(flattenRenderedText).join('');
  }
  return '';
};

type Account = React.ComponentProps<typeof OnboardingScreen>['user'];

const renderOnboarding = async (
  onFinish = jest.fn(),
  user: Account = { username: 'rider', role: 'ATHLETE', tenant_id: null },
  firstControl = 'onboarding-city-next',
) => {
  const onLogout = jest.fn();
  await act(async () => {
    tree = TestRenderer.create(
      <OnboardingScreen user={user} onFinish={onFinish} onLogout={onLogout} />,
    );
  });
  await waitForEnabledControl(firstControl);
  if (!tree) throw new Error('onboarding renderer failed to mount');
  return { tree, onFinish, onLogout };
};

beforeEach(() => {
  // The old look; the new one has entryScreens.test.tsx.
  usePresentation.setState({ presentation: 'legacy' });
  const api = apiMocks();
  api.AuthService.getPublicTenants
    .mockReset()
    .mockResolvedValue([{ id: 'waw', name: 'Warszawa' }]);
  api.AuthService.updateProfile
    .mockReset()
    .mockResolvedValue({ id: 1, role: 'ATHLETE', tenant_id: 'waw', tenant_name: 'Warszawa' });
  api.AuthService.getProfile.mockReset().mockRejectedValue(new Error('not asked for'));
  api.DepartmentService.getTree
    .mockReset()
    .mockResolvedValue([{ id: 1, name: 'Team Alpha', children: [] }]);
  api.DepartmentService.selfJoin.mockReset().mockResolvedValue({});
  api.EventService.list.mockReset().mockResolvedValue([]);
  api.EventService.join.mockReset().mockResolvedValue({});

  const location = locationMocks();
  location.getForegroundPermissionsAsync
    .mockReset()
    .mockResolvedValue({ status: 'granted' });
  location.requestForegroundPermissionsAsync
    .mockReset()
    .mockResolvedValue({ status: 'granted' });
  location.requestBackgroundPermissionsAsync
    .mockReset()
    .mockResolvedValue({ status: 'granted' });
});

afterEach(() => {
  if (tree) {
    act(() => {
      tree?.unmount();
    });
    tree = undefined;
  }
});

describe('OnboardingScreen', () => {
  test('renders copy from the real English catalog', async () => {
    const rendered = await renderOnboarding();
    const text = flattenRenderedText(rendered.tree.toJSON());

    expect(text).toContain(
      `${stringsEn.onboarding.stepWord} 1 ${stringsEn.onboarding.ofWord} 3`,
    );
    expect(text).toContain(stringsEn.onboarding.city.step);
    expect(text).toContain(stringsEn.onboarding.city.title);
    expect(text).toContain(stringsEn.onboarding.city.description);
    expect(text).toContain(stringsEn.onboarding.city.next);
  });

  test('the first start joins no event (#713)', async () => {
    const api = apiMocks();
    api.EventService.list.mockResolvedValue([{ id: 7, status: 'ACTIVE' }]);
    const { onFinish } = await renderOnboarding();
    await pressControl('onboarding-city-next');
    await waitForEnabledControl('onboarding-department-skip');
    await pressControl('onboarding-department-skip');
    await waitForEnabledControl('onboarding-finish-join');
    await pressControl('onboarding-finish-join');
    await waitForResult(() => expect(onFinish).toHaveBeenCalled(), 'onFinish');
    expect(api.EventService.list).not.toHaveBeenCalled();
    expect(api.EventService.join).not.toHaveBeenCalled();
  });

  test('the city is saved once and a failed team does not stop the rider', async () => {
    const api = apiMocks();
    api.DepartmentService.getTree.mockRejectedValue(new Error('network'));

    const onFinish = jest.fn();
    await renderOnboarding(onFinish);

    await pressControl('onboarding-city-next');
    await waitForEnabledControl('onboarding-department-skip');

    await pressControl('onboarding-department-skip');
    await waitForEnabledControl('onboarding-finish-join');

    await pressControl('onboarding-finish-join');
    await waitForResult(() => {
      expect(onFinish).toHaveBeenCalledWith({ refreshProfile: true });
      return true;
    }, 'onboarding completion callback');

    expect(api.AuthService.updateProfile).toHaveBeenCalledTimes(1);
  });

  test.each<[string, () => Promise<unknown>]>([
    ['no network', () => Promise.reject(new NetworkAppError('offline'))],
    ['the server fails', () => Promise.reject(new NetworkAppError('error', { status: 500 }))],
    ['an answer without a profile', () => Promise.resolve('<html>')],
    ['a profile still without a city', () =>
      Promise.resolve({ id: 1, role: 'ATHLETE', tenant_id: null })],
  ])('nobody goes on without a saved city: %s', async (_name, answer) => {
    const api = apiMocks();
    api.AuthService.updateProfile.mockImplementationOnce(answer);
    const { tree: rendered, onFinish, onLogout } = await renderOnboarding();

    await pressControl('onboarding-city-next');
    await waitForEnabledControl('onboarding-city-next');
    expect(flattenRenderedText(rendered.toJSON())).toContain(stringsEn.onboarding.city.saveError);
    expect(rendered.root.findAllByProps({ testID: 'onboarding-department-skip' })).toHaveLength(0);
    expect(api.DepartmentService.getTree).not.toHaveBeenCalled();
    expect(onFinish).not.toHaveBeenCalled();
    expect(api.AuthService.getProfile).not.toHaveBeenCalled();
    await pressControl('onboarding-logout');
    expect(onLogout).toHaveBeenCalledTimes(1);

    // The same button tries again.
    await pressControl('onboarding-city-next');
    await waitForEnabledControl('onboarding-department-skip');
    expect(api.AuthService.updateProfile).toHaveBeenCalledTimes(2);
  });

  const enter = async () => {
    await pressControl('onboarding-department-skip');
    await waitForEnabledControl('onboarding-finish-join');
    const summary = flattenRenderedText(tree?.toJSON());
    await pressControl('onboarding-finish-join');
    return summary;
  };

  test.each<[string, Account, string]>([
    ['an athlete with an organisation',
      { username: 'rider', role: 'ATHLETE', tenant_id: 'lodz', tenant_name: 'Łódź' }, 'Łódź'],
    ['an administrator of an organisation',
      { username: 'admin', role: 'TENANT_ADMIN', tenant_id: 'lodz', tenant_name: 'Łódź' }, 'Łódź'],
    ['the owner, who never has one',
      { username: 'owner', role: 'GLOBAL_OWNER', tenant_id: null, tenant_name: '' }, '—'],
  ])('%s is not asked for a city and enters', async (_name, user, city) => {
    const api = apiMocks();
    const { onFinish } = await renderOnboarding(jest.fn(), user, 'onboarding-department-skip');
    const summary = await enter();
    await waitForResult(() => expect(onFinish).toHaveBeenCalledTimes(1), 'onFinish');
    expect(summary).toContain(`${stringsEn.onboarding.finish.city}${city}`);
    expect(summary).not.toContain('Warszawa');
    expect(api.AuthService.updateProfile).not.toHaveBeenCalled();
    expect(api.DepartmentService.getTree).toHaveBeenCalledTimes(1);
  });

  const refused = () => Promise.reject(new NetworkAppError('refused', { status: 403 }));

  test.each<[string, object, string]>([
    ['the organisation it already has',
      { id: 1, role: 'ATHLETE', tenant_id: 'lodz', tenant_name: 'Łódź' }, 'Łódź'],
    ['the role of the owner',
      { id: 1, role: 'GLOBAL_OWNER', tenant_id: null, tenant_name: '' }, '—'],
  ])('a refused choice lets the account in with %s', async (_name, profile, city) => {
    const api = apiMocks();
    api.AuthService.updateProfile.mockImplementationOnce(refused);
    api.AuthService.getProfile.mockResolvedValue(profile);
    // Started offline: only the number of the account is known.
    const { onFinish } = await renderOnboarding(jest.fn(), { username: 'rider' });
    await pressControl('onboarding-city-next');
    await waitForEnabledControl('onboarding-department-skip');
    const summary = await enter();
    await waitForResult(() => expect(onFinish).toHaveBeenCalledTimes(1), 'onFinish');
    expect(summary).toContain(`${stringsEn.onboarding.finish.city}${city}`);
    expect(summary).not.toContain('Warszawa');
  });

  test.each<[string, () => Promise<unknown>]>([
    ['has no city', () => Promise.resolve({ id: 1, role: 'ATHLETE', tenant_id: null })],
    ['cannot be read', () => Promise.reject(new NetworkAppError('offline'))],
  ])('a refused choice keeps the rider here when the profile %s', async (_name, profile) => {
    const api = apiMocks();
    api.AuthService.updateProfile.mockImplementationOnce(refused);
    api.AuthService.getProfile.mockImplementation(profile);
    const { tree: rendered } = await renderOnboarding();
    await pressControl('onboarding-city-next');
    await waitForEnabledControl('onboarding-logout');
    expect(rendered.root.findAllByProps({ testID: 'onboarding-department-skip' })).toHaveLength(0);
  });
});
