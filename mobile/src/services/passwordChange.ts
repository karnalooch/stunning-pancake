import { AccountService, type PasswordAnswer } from './accountApi';
import { AuthService, setAuthToken } from './api';
import { authTokenStorage } from './authTokenStorage';
import { getGpsSessionEpoch } from './gpsOwner';

/** `signInAgain`: the password is changed, but this phone has to sign in with it. */
export type PasswordChangeResult = Exclude<PasswordAnswer, 'done'> | 'changed' | 'signInAgain';

/**
 * Changes the password and keeps the rider signed in. The server ends every session of the
 * account at the change, so new tokens are taken at once. They are renewed tokens of the same
 * account, not a new sign-in: the owner of the rides on the phone stays (gpsOwner.ts).
 */
export async function changePassword(
  username: string | undefined,
  oldPassword: string,
  newPassword: string,
): Promise<PasswordChangeResult> {
  const epoch = getGpsSessionEpoch();
  // Before the change: afterwards the profile cannot be asked for.
  const login = username ?? (await AuthService.getProfile()).username;
  const answer = await AccountService.changePassword(oldPassword, newPassword);
  if (answer !== 'done') return answer;
  try {
    const { access, refresh } = await AuthService.login(login, newPassword);
    // Somebody else may be signed in by now, or nobody.
    if (!access || getGpsSessionEpoch() !== epoch) return 'signInAgain';
    setAuthToken(access);
    await authTokenStorage.replaceTokens(access, refresh ?? null);
    return 'changed';
  } catch {
    return 'signInAgain';
  }
}
