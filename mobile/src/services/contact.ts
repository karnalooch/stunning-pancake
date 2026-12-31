/**
 * Whom to write to and where the full privacy policy is, given when the app is built. Without
 * them, or with a value that is neither, the app names nobody.
 * The variables are named in full because Metro writes their values into the bundle.
 */
export const supportEmail = () => emailOrNull(process.env.EXPO_PUBLIC_SUPPORT_EMAIL);
export const privacyPolicyUrl = () => httpsOrNull(process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL);

/** Strict, because the address goes into a `mailto:` link as it is. */
export function emailOrNull(value: string | undefined): string | null {
  const text = value?.trim() ?? '';
  return /^[\w.+-]+@[a-z\d-]+(\.[a-z\d-]+)+$/i.test(text) ? text : null;
}

export function httpsOrNull(value: string | undefined): string | null {
  const text = value?.trim() ?? '';
  return /^https:\/\/[a-z\d-]+(\.[a-z\d-]+)+(:\d+)?(\/[^\s"<>\\]*)?$/i.test(text) ? text : null;
}
