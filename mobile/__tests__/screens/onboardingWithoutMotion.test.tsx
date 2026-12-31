/**
 * Onboarding on a phone with system animations switched off (#470). On the emulator a
 * panel with a Reanimated `entering` animation never appeared there and "Ekipa" had no
 * way out, so the mock below leaves such a view empty.
 */
import React from 'react';
import { AccessibilityInfo } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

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
  const AnimatedView = ({ entering, ...props }: { entering?: unknown }) => (entering ? null : <View {...props} />);
  return { __esModule: true, default: { View: AnimatedView }, FadeIn: {}, SlideInRight: {} };
});
jest.mock('../../src/hooks/useImmersiveTheme', () => ({ useImmersiveTheme: () => ({ enabled: false }) }));
jest.mock('../../src/components/scene/SceneBackground', () => ({ SceneBackground: () => null }));
jest.mock('../../src/components/sprites/CyclistSprite', () => ({ CyclistSprite: () => null }));
jest.mock('../../src/components/ui/CrestIcon', () => ({ CrestIcon: () => null }));
jest.mock('../../src/components/ui/DepartmentIcon', () => ({ DepartmentIcon: () => null }));
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: async () => ({ status: 'granted' }),
  requestBackgroundPermissionsAsync: async () => ({ status: 'granted' }),
}));
jest.mock('../../src/services/api', () => ({
  AuthService: {
    getPublicTenants: async () => [{ id: 'a', name: 'Testowo' }],
    updateProfile: async () => ({ id: 1, tenant_id: 'a' }),
  },
  DepartmentService: { getTree: jest.fn(), selfJoin: jest.fn() },
  EventService: { list: async () => [], join: jest.fn() },
}));

import { usePresentation } from '../../src/presentation/usePresentation';
import { OnboardingScreen } from '../../src/screens/OnboardingScreen';
import { DepartmentService } from '../../src/services/api';

let tree: TestRenderer.ReactTestRenderer;
afterEach(() => act(() => tree.unmount()));

const press = async (testID: string) => {
  const button = tree.root.findAllByProps({ testID })[0];
  if (!button) throw new Error(`${testID} is not on the screen`);
  expect(button.props.disabled ?? false).toBe(false);
  await act(async () => button.props.onPress());
};

const TEAMS = {
  'a list of teams': async () => [{ id: 1, name: 'Ekipa', children: [] }],
  'no teams': async () => [],
  'teams that cannot be loaded (404)': async () => {
    throw new Error('404');
  },
};

describe.each(['legacy', 'alpine'] as const)('%s look without animations', (look) => {
  test.each(Object.keys(TEAMS) as (keyof typeof TEAMS)[])('%s: the rider can skip and enter the app', async (teams) => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    jest.mocked(DepartmentService.getTree).mockImplementation(TEAMS[teams] as never);
    usePresentation.setState({ presentation: look });
    const onFinish = jest.fn();
    await act(async () => {
      tree = TestRenderer.create(<OnboardingScreen user={{ username: 'rider' }} onFinish={onFinish} onLogout={jest.fn()} />);
    });

    await press('onboarding-city-next');
    await press('onboarding-department-skip');
    await press('onboarding-finish-join');
    expect(onFinish).toHaveBeenCalledWith({ refreshProfile: true });
  });
});
