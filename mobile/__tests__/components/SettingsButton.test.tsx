import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

import { useI18n } from '../../src/i18n/useI18n';
import { ALPINE_SETTINGS_ICON } from '../../src/presentation/alpine/icons';
import { SettingsButton } from '../../src/presentation/alpine/SettingsButton';
import { EntryBackRow } from '../../src/presentation/entry/parts';
import { InPreparation } from '../../src/screens/alpine/InPreparation';

const draw = (element: React.ReactElement) => {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(element);
  });
  return tree.root;
};

test.each([
  ['pl', 'Ustawienia'],
  ['en', 'Settings'],
] as const)('%s: a screen reader hears "%s", the touch area has 48 dp', (locale, name) => {
  act(() => useI18n.getState().setLocale(locale));
  const onPress = jest.fn();
  const button = draw(<SettingsButton onPress={onPress} testID="x" />).findAll((n) => typeof n.props.style === 'function')[0]!;
  expect([button.props.accessibilityRole, button.props.accessibilityLabel]).toEqual(['button', name]);
  expect(StyleSheet.flatten(button.props.style({ pressed: false }))).toMatchObject({ width: 48, height: 48, borderRadius: 24 });
  expect(button.findByType(Image).props).toMatchObject({ source: ALPINE_SETTINGS_ICON, accessible: false });
  expect(button.findAllByType(Text)).toEqual([]);
  act(() => button.props.onPress());
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('next to "Back" the button stands as high as on the tabs', () => {
  const root = draw(<InPreparation name="Klub" onOpenSettings={() => undefined} onBack={() => undefined} />);
  const row = root.findByType(EntryBackRow).findAllByType(View)[0]!;
  expect(StyleSheet.flatten(row.props.style)).toMatchObject({ paddingVertical: 12, alignItems: 'center' });
});

test.each([undefined, () => undefined])('a screen in preparation has the same button once', (onBack) => {
  const root = draw(<InPreparation name="Klub" onOpenSettings={() => undefined} onBack={onBack} />);
  expect(root.findAllByType(SettingsButton)).toHaveLength(1);
});
