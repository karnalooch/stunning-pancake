import { useCallback, useEffect } from 'react';
import { Linking } from 'react-native';
import { useObservable } from '@legendapp/state/react';
import type { UserProfile } from '@4velo/api-client';
import { BrandingService } from '../services/BrandingService';
import { initFirebase } from '../services/FirebaseService';
import { SocialAuthService } from '../services/socialAuth';
import {
  clearSession,
  discardSession,
  loadProfileAfterOAuth,
  loadSessionProfile,
  loginAndLoadProfile,
  registerAndLogin,
  restoreSessionFromStorage,
  SessionSupersededError,
  suspendSession,
} from '../services/authSession';
import { AuthService } from '../services/api';
import { OfflineCacheService } from '../services/OfflineCacheService';
import { registerDevicePushToken } from '../services/PushNotificationService';
import { setOnSessionExpired } from '../services/apiClient';
import { getActiveGpsOwner, getGpsSessionEpoch, lockGpsOwner } from '../services/gpsOwner';
import {
  isOnboardingCompleteForUser,
  isOnboardingCompleteGlobal,
  setOnboardingCompleteForUser,
  setOnboardingCompleteGlobal,
} from './storage';
import { e2eConfig, isE2eAutoLoginEnabled, shouldSkipOnboardingForE2e } from './e2eConfig';
import { isVisionFixtures } from './visionFixtures';
import type { RideEdgeMessage } from '../services/apiRetry';
import { useI18n } from '../i18n/useI18n';
import { buildRegistrationPayload } from './authRegistration';

// Resolve via the robust path (process.env -> Constants.expoConfig.extra) so the
// flag survives release bundles where Metro does not inline `process.env`.
// `e2eConfig.autoLogin` and `isVisionFixtures()` both read the baked `extra`.
const BYPASS_AUTH = isVisionFixtures() || e2eConfig.autoLogin;

export type AuthMode = 'welcome' | 'login' | 'register';

export function useAuthSession(onUserReady: (userId: number | null) => Promise<void>) {
  const { t } = useI18n();
  const auth = useObservable({
    isAuthenticated: false,
    isOnboarded: false,
    isLoading: true,
    isSubmitting: false,
    mode: 'welcome' as AuthMode,
    email: '',
    username: '',
    password: '',
    confirmPassword: '',
    user: null as UserProfile | null,
    banner: null as RideEdgeMessage | null,
  });

  const setBanner = useCallback(
    (banner: RideEdgeMessage | null) => auth.banner.set(banner),
    [auth],
  );

  const applyUserSession = useCallback(
    async (user: UserProfile) => {
      auth.user.set(user);
      auth.isAuthenticated.set(true);
      const onboarded =
        isOnboardingCompleteForUser(user.id) ||
        (isE2eAutoLoginEnabled() && shouldSkipOnboardingForE2e());
      if (onboarded && user.id != null && !isOnboardingCompleteForUser(user.id)) {
        setOnboardingCompleteForUser(user.id);
      }
      auth.isOnboarded.set(onboarded);
      const userId = user?.id != null ? Number(user.id) : null;
      const ready = onUserReady(userId);
      const epoch = getGpsSessionEpoch();
      await ready;
      // Signed out or replaced while the ride state was being restored.
      if (getGpsSessionEpoch() !== epoch) return;
      if (user.tenant_id) {
        BrandingService.fetch(user.tenant_id);
      }
      registerDevicePushToken().catch(() => null);
    },
    [auth, onUserReady],
  );

  const handleSessionExpired = useCallback(() => {
    // Delivery and the ride screen are closed until somebody signs in. This is
    // not a sign-out (the rider did not ask for it): recording goes on.
    lockGpsOwner();
    OfflineCacheService.clearHistory();
    auth.user.set(null);
    auth.isAuthenticated.set(false);
    auth.email.set('');
    auth.password.set('');
    auth.mode.set('login');
  }, [auth]);

  useEffect(() => {
    initFirebase();
    setOnSessionExpired(handleSessionExpired);

    void (async () => {
      if (BYPASS_AUTH) {
        auth.isOnboarded.set(
          isOnboardingCompleteGlobal() ||
            (isE2eAutoLoginEnabled() && shouldSkipOnboardingForE2e()),
        );
        auth.isLoading.set(false);
        return;
      }
      const token = await restoreSessionFromStorage();
      if (token) {
        let userId: number | null = null;
        try {
          const user = await loadSessionProfile();
          userId = user.id != null ? Number(user.id) : null;
          if (shouldSkipOnboardingForE2e()) {
            setOnboardingCompleteForUser(user.id);
          }
          await applyUserSession(user);
        } catch (e) {
          // A newer sign-in owns the session now: nothing of it may be cleared.
          const owner = getActiveGpsOwner();
          const superseded =
            e instanceof SessionSupersededError || (owner != null && owner !== userId);
          if (!superseded) {
            OfflineCacheService.clearHistory();
            suspendSession();
          }
        } finally {
          auth.isLoading.set(false);
        }
        return;
      }

      auth.isLoading.set(false);
    })();

    return () => setOnSessionExpired(null);
  }, [applyUserSession, auth, handleSessionExpired]);

  const completeOAuthLogin = useCallback(
    async (access: string, refresh: string) => {
      const user = await loadProfileAfterOAuth(access, refresh);
      await applyUserSession(user);
    },
    [applyUserSession],
  );

  useEffect(() => {
    const handleOAuthUrl = async (url: string | null) => {
      if (!url) return;
      const tokens = SocialAuthService.parseCallbackUrl(url);
      if (!tokens) return;
      auth.isSubmitting.set(true);
      try {
        await completeOAuthLogin(tokens.access, tokens.refresh);
      } catch (e: unknown) {
        const superseded = e instanceof SessionSupersededError;
        if (superseded && getActiveGpsOwner() != null) return;
        if (!superseded && auth.isAuthenticated.get() && getActiveGpsOwner() == null) {
          // The new credentials replaced the signed-in account's but could not
          // be verified: do not leave the previous account's screens open.
          handleSessionExpired();
          await discardSession();
        }
        const msg = e instanceof Error && !superseded ? e.message : t.authErrors.oauthFailed;
        setBanner({ title: t.authErrors.oauthFailed, message: msg, variant: 'error' });
      } finally {
        auth.isSubmitting.set(false);
      }
    };

    void Linking.getInitialURL().then(handleOAuthUrl);
    const sub = Linking.addEventListener('url', ({ url }) => void handleOAuthUrl(url));
    return () => sub.remove();
  }, [auth, completeOAuthLogin, handleSessionExpired, setBanner, t]);

  const openSocialLogin = async (provider: 'google' | 'facebook') => {
    const url =
      provider === 'google'
        ? SocialAuthService.googleLoginUrl()
        : SocialAuthService.facebookLoginUrl();
    if (!url) {
      setBanner({
        title: t.authErrors.linkFailed,
        message: t.authErrors.linkFailed,
        variant: 'error',
      });
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      setBanner({
        title: t.authErrors.linkFailed,
        message: t.authErrors.linkFailed,
        variant: 'error',
      });
    }
  };

  const handleOnboardingFinish = async (options?: { refreshProfile?: boolean }) => {
    const epoch = getGpsSessionEpoch();
    const userId = auth.user.get()?.id;
    if (userId != null) {
      setOnboardingCompleteForUser(userId);
    } else {
      // No stable user id yet — persist a device-global flag so a restart does
      // not loop the user back to onboarding.
      setOnboardingCompleteGlobal();
    }
    if (options?.refreshProfile !== false) {
      try {
        const profile = await AuthService.getProfile();
        if (getGpsSessionEpoch() === epoch) auth.user.set(profile);
      } catch {
        // Ignore refresh errors and still complete onboarding locally.
      }
      // Another account (or nobody) is signed in now: its onboarding is its own.
      if (getGpsSessionEpoch() !== epoch) return;
    }
    auth.isOnboarded.set(true);
  };

  const handleAuth = async () => {
    setBanner(null);
    if (!auth.email.get() || !auth.password.get()) {
      setBanner({
        title: t.authErrors.missingFields,
        message: t.authErrors.missingFields,
        variant: 'warning',
      });
      return;
    }
    if (auth.mode.get() === 'register') {
      if (!auth.username.get()) {
        setBanner({
          title: t.authErrors.missingUsername,
          message: t.authErrors.missingUsername,
          variant: 'warning',
        });
        return;
      }
      if (auth.password.get() !== auth.confirmPassword.get()) {
        setBanner({
          title: t.authErrors.passwordMismatch,
          message: t.authErrors.passwordMismatch,
          variant: 'warning',
        });
        return;
      }
    }

    if (auth.mode.get() === 'welcome') {
      auth.mode.set('login');
      return;
    }

    auth.isSubmitting.set(true);
    try {
      if (auth.mode.get() === 'login') {
        const user = await loginAndLoadProfile(auth.email.get(), auth.password.get());
        await applyUserSession(user);
      } else {
        const user = await registerAndLogin(
          buildRegistrationPayload(
            auth.username.get(),
            auth.email.get(),
            auth.password.get(),
          ),
          auth.email.get(),
          auth.password.get(),
        );
        await applyUserSession(user);
        setBanner({
          title: t.authErrors.welcome,
          message: t.authErrors.welcome,
          variant: 'success',
        });
      }
    } catch (e: unknown) {
      const superseded = e instanceof SessionSupersededError;
      // Somebody else is signed in by now: this attempt's failure is not theirs.
      if (superseded && getActiveGpsOwner() != null) return;
      const msg = e instanceof Error && !superseded ? e.message : t.authErrors.operationFailed;
      setBanner({ title: t.authErrors.operationFailed, message: msg, variant: 'error' });
    } finally {
      auth.isSubmitting.set(false);
    }
  };

  const handleLogout = async () => {
    // Everything on screen changes before the await; after it the app may
    // already belong to the next account.
    const cleared = clearSession();
    OfflineCacheService.clearHistory();
    auth.user.set(null);
    auth.isAuthenticated.set(false);
    auth.email.set('');
    auth.username.set('');
    auth.password.set('');
    auth.confirmPassword.set('');
    auth.mode.set('welcome');
    setBanner(null);
    await cleared;
  };

  return {
    auth,
    BYPASS_AUTH,
    handleAuth,
    handleLogout,
    handleOnboardingFinish,
    openSocialLogin,
    clearAuthBanner: () => setBanner(null),
  };
}
