import * as Linking from 'expo-linking';
import { API_PATHS_FULL } from '@4velo/api-client';
import { API_BASE_URL } from './apiBaseUrl';

const BASE_URL = API_BASE_URL;

if (!BASE_URL) {
  console.warn(
    '[OAuth] Missing EXPO_PUBLIC_API_URL. Configure runtime env before release builds.',
  );
}

export const SocialAuthService = {
  googleLoginUrl: (): string | null =>
    BASE_URL ? `${BASE_URL}${API_PATHS_FULL.authGoogleLogin}?client=mobile` : null,
  facebookLoginUrl: (): string | null =>
    BASE_URL ? `${BASE_URL}${API_PATHS_FULL.authFacebookLogin}?client=mobile` : null,

  parseCallbackUrl(url: string): { access: string; refresh: string } | null {
    const parsed = Linking.parse(url);
    const path = parsed.path ?? '';
    if (!path.includes('auth/callback')) {
      return null;
    }
    const access = parsed.queryParams?.access;
    const refresh = parsed.queryParams?.refresh;
    if (typeof access === 'string' && typeof refresh === 'string') {
      if (__DEV__) {
        console.log('[OAuth] Callback received for auth/callback');
      }
      return { access, refresh };
    }
    return null;
  },
};
