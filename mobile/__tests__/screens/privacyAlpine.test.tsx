/** "Privacy and contact": in both languages, with the contact of the build or without any. */
import React from 'react';
import { Linking } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';

jest.mock('react-native-safe-area-context', () =>
  jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('../../src/hooks/useMotionPolicy', () => ({ useMotionPolicy: () => ({ allowSpriteAnim: false }) }));

import { useI18n } from '../../src/i18n/useI18n';
import { PrivacyAlpine } from '../../src/screens/alpine/PrivacyAlpine';

let tree: TestRenderer.ReactTestRenderer;
const show = () =>
  act(async () => {
    tree = TestRenderer.create(<PrivacyAlpine onBack={() => undefined} />);
  });
const text = () => tree.root.findAllByType('Text' as never).map((n) => [n.props.children].flat().join('')).join('|');
const find = (testID: string) => tree.root.findAllByProps({ testID })[0];

afterEach(() => {
  act(() => tree.unmount());
  useI18n.getState().setLocale('pl');
  delete process.env.EXPO_PUBLIC_SUPPORT_EMAIL;
  delete process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL;
});

test.each([
  ['pl', 'Co zapisujemy', 'do osoby, od której masz tę aplikację', 'dostawca poczty dostaje Twój adres e-mail'],
  ['en', 'What we store', 'to the person who gave you this app', 'the mail provider gets your e-mail address'],
] as const)('without a contact in the build (%s)', async (locale, stored, whom, mail) => {
  useI18n.getState().setLocale(locale);
  await show();
  expect(text()).toContain(stored);
  expect(text()).toContain(whom);
  expect(text()).toContain(mail);
  expect(find('privacy-email')).toBeUndefined();
  expect(find('privacy-policy')).toBeUndefined();
});

test('the address and the policy are on the screen and open', async () => {
  process.env.EXPO_PUBLIC_SUPPORT_EMAIL = 'help@example.com';
  process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL = 'https://example.com/privacy';
  const link = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no mail app'));
  await show();
  expect(text()).toContain('help@example.com');
  await act(async () => void find('privacy-email')!.props.onPress());
  await act(async () => void find('privacy-policy')!.props.onPress());
  expect(link.mock.calls).toEqual([['mailto:help@example.com'], ['https://example.com/privacy']]);
  link.mockRestore();
});
