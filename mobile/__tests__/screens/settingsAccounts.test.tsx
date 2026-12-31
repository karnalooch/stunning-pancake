/** A screen left open while the account changes reads anew and saves nothing for the next one (#471). */
import React from 'react';
import { TextInput } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-unistyles', () => {
  const { grandPrixTheme } = jest.requireActual('../../src/theme/grandPrix');
  return { StyleSheet: { create: (s: unknown) => (typeof s === 'function' ? s(grandPrixTheme, {}) : s) } };
});
jest.mock('../../src/hooks/useImmersiveTheme', () => ({ useImmersiveTheme: () => ({ enabled: false, toggle: () => undefined }) }));
jest.mock('../../src/services/api', () => ({ PrivacyService: { getZones: async () => [] } }));

import { useDataFieldLayout } from '../../src/hooks/useDataFieldLayout';
import { SettingsScreen } from '../../src/screens/SettingsScreen';
import { setActiveGpsOwner } from '../../src/services/gpsOwner';
import { RiderPreferencesService } from '../../src/services/RiderPreferencesService';

let tree: TestRenderer.ReactTestRenderer;
const mount = (element: React.ReactElement) => act(async () => void (tree = TestRenderer.create(element)));
beforeEach(() => setActiveGpsOwner(1));
afterEach(() => act(() => tree.unmount()));

test('weight and maximum heart rate in Settings', async () => {
  const inputs = () => tree.root.findAllByType(TextInput);
  /** The second tab, the first that is not open: a changed account starts on the first one. */
  const openTab = () =>
    act(async () =>
      tree.root.findAll(({ props }) => props.accessibilityState?.selected === false && typeof props.onPress === 'function')[0]!.props.onPress(),
    );
  const values = () => inputs().map((input) => input.props.value);
  await mount(<SettingsScreen />);
  await openTab();
  expect(values()).toEqual(['72', '192']);
  await act(async () => inputs()[0]!.props.onChangeText('61'));
  await act(async () => inputs()[1]!.props.onChangeText('180'));
  const [weight, maxHr] = inputs().map((input) => input.props.onChangeText as (text: string) => void);

  await act(async () => setActiveGpsOwner(2));
  await openTab();
  expect(values()).toEqual(['72', '192']);
  // What the screen of the account before still had to say.
  await act(async () => {
    weight!('99');
    maxHr!('200');
  });
  expect([RiderPreferencesService.getWeightKg(), RiderPreferencesService.getMaxHr()]).toEqual([72, 192]);

  await act(async () => setActiveGpsOwner(1));
  await openTab();
  expect(values()).toEqual(['61', '180']);
});

test('the older layout of the fields', async () => {
  let shown!: ReturnType<typeof useDataFieldLayout>;
  const Reader = () => {
    shown = useDataFieldLayout();
    return null;
  };
  await mount(<Reader />);
  await act(async () => shown.setActiveProfile('race'));
  expect(shown.activeProfile).toBe('race');
  const late = shown.setActiveProfile;

  await act(async () => setActiveGpsOwner(2));
  expect(shown.activeProfile).toBe('road');
  await act(async () => late('training'));
  await act(async () => tree.unmount());
  await mount(<Reader />);
  expect(shown.activeProfile).toBe('road'); // nothing was saved for the next account

  await act(async () => setActiveGpsOwner(1));
  expect(shown.activeProfile).toBe('race');
});
