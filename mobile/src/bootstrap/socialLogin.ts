/**
 * Google and Facebook sign-in is offered only by builds that ask for it: without the
 * provider keys on the server its login address answers 501, so the default is off.
 * The variable is named in full because Metro writes its value into the bundle.
 */
export function isSocialLoginEnabled(): boolean {
  return process.env.EXPO_PUBLIC_SOCIAL_LOGIN === 'true';
}
