/** The address and the policy link come from the build; a wrong value must not reach a link. */
import { emailOrNull, httpsOrNull, privacyPolicyUrl, supportEmail } from '../../src/services/contact';

afterEach(() => {
  delete process.env.EXPO_PUBLIC_SUPPORT_EMAIL;
  delete process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL;
});

test('a build without them names nobody', () => {
  expect(supportEmail()).toBeNull();
  expect(privacyPolicyUrl()).toBeNull();
});

test('a build with them gives them, without spaces around', () => {
  process.env.EXPO_PUBLIC_SUPPORT_EMAIL = ' help@example.com ';
  process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL = 'https://example.com/privacy';
  expect(supportEmail()).toBe('help@example.com');
  expect(privacyPolicyUrl()).toBe('https://example.com/privacy');
});

test.each(['', 'help', 'help@example', 'a@example.com?bcc=b@example.com', 'a@example.com,b@example.com', 'a b@example.com'])(
  'not an address: "%s"',
  (value) => expect(emailOrNull(value)).toBeNull(),
);

test.each(['', 'http://example.com', 'javascript:alert(1)', 'https://user:pass@example.com', 'https://example.com/a b'])(
  'not a page: "%s"',
  (value) => expect(httpsOrNull(value)).toBeNull(),
);
