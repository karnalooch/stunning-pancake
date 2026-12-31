import { useCallback, useEffect, useRef } from 'react';
import { Linking } from 'react-native';
import { useObservable } from '@legendapp/state/react';
import type { UserProfile } from '@4velo/api-client';
import type { OfflineAccountResult } from '../features/ride/controller/RideController';
import { BrandingService } from '../services/BrandingService';
import { initFirebase } from '../services/FirebaseService';
import { SocialAuthService } from '../services/socialAuth';
import {
  clearSession,
  discardSession,
  loadProfileAfterOAuth,
  loadRememberedAccount,
  loadSessionProfile,
  loginAndLoadProfile,
  registerAndLogin,
  restoreSessionFromStorage,
  SessionSupersededError,
  suspendSession,
} from '../services/authSession';
import { AuthService } from '../services/api';
import { OfflineCacheService } from '../services/OfflineCacheService';
import { clearGpxExports } from '../services/gpxExport';
import { clearGuideRoute, reconcileGuideRoute } from '../services/guideRouteStore';
import { clearHistory, reconcileHistory } from '../services/historyStore';
import { registerDevicePushToken } from '../services/PushNotificationService';
import { setOnSessionExpired } from '../services/apiClient';
import { errorName, isTemporaryNetworkError, type NetworkAppError } from '../services/appError';
import { startSessionRetry } from './sessionRetry';
import {
  getActiveGpsOwner,
  getGpsSessionEpoch,
  lockGpsOwner,
  noteScreensDecideAccount,
} from '../services/gpsOwner';
import {
  isOnboardingCompleteForUser,
  isOnboardingCompleteGlobal,
  setOnboardingCompleteForUser,
  setOnboardingCompleteGlobal,
} from './storage';
import { e2eConfig, isE2eAutoLoginEnabled, shouldSkipOnboardingForE2e } from './e2eConfig';
import { isVisionFixtures } from './visionFixtures';
import { authFailureReason, type AuthBanner } from './authBanner';
import { isSocialLoginEnabled } from './socialLogin';
import { useI18n } from '../i18n/useI18n';
import { buildRegistrationPayload } from './authRegistration';
import { initializeGpsStorage } from '../services/gpsEncryptedStorage';
import { discardUnreadableRideCopies } from '../services/rideIds';

// Resolve via the robust path (process.env -> Constants.expoConfig.extra) so the
// flag survives release bundles where Metro does not inline `process.env`.
// `e2eConfig.autoLogin` and `isVisionFixtures()` both read the baked `extra`.
const BYPASS_AUTH = isVisionFixtures() || e2eConfig.autoLogin;

/** With an unfinished ride on the phone, do not hold the splash longer than this. */
const RIDE_PATIENCE_MS = 4_000;
/**
 * Without one, wait this much more for a slow server: a new ride can be started only
 * after its answer.
 */
const NO_RIDE_PATIENCE_MS = 6_000;

const MAX_SERVER_WAIT_MS = 5 * 60_000;

/** A sign-in page opened from here has this much time to come back. */
const SOCIAL_SIGN_IN_MS = 10 * 60_000;

const serverWaitMs = (e: NetworkAppError) =>
  Math.min(Number(e.context?.retryAfterMs) || 0, MAX_SERVER_WAIT_MS);

export type AuthMode = 'welcome' | 'login' | 'register';

export function useAuthSession(
  onUserReady: (userId: number | null) => Promise<void>,
  onOfflineAccount?: (userId: number, rideOnly: boolean) => Promise<OfflineAccountResult>,
) {
  const { t } = useI18n();
  const auth = useObservable({
    isAuthenticated: false,
    isOnboarded: false,
    isLoading: true,
    /** Signed in from memory, without the server, with an unfinished ride on the screen. */
    isOfflineRide: false,
    isSubmitting: false,
    mode: 'welcome' as AuthMode,
    email: '',
    username: '',
    password: '',
    confirmPassword: '',
    user: null as UserProfile | null,
    banner: null as AuthBanner | null,
  });

  const setBanner = useCallback(
    (banner: AuthBanner | null) => auth.banner.set(banner),
    [auth],
  );

  const applyUserSession = useCallback(
    async (user: UserProfile) => {
      auth.user.set(user);
      auth.isOfflineRide.set(false);
      auth.isAuthenticated.set(true);
      const onboarded =
        isOnboardingCompleteForUser(user.id) ||
        (isE2eAutoLoginEnabled() && shouldSkipOnboardingForE2e());
      if (onboarded && user.id != null && !isOnboardingCompleteForUser(user.id)) {
        setOnboardingCompleteForUser(user.id);
      }
      auth.isOnboarded.set(onboarded);
      const userId = user?.id != null ? Number(user.id) : null;
      // The account is confirmed: a route somebody else loaded on this phone goes (#933).
      if (userId != null) void reconcileGuideRoute(userId);
      if (userId != null) void reconcileHistory(userId);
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
    OfflineCacheService.clear();
    clearGpxExports();
    auth.user.set(null);
    auth.isOfflineRide.set(false);
    auth.isAuthenticated.set(false);
    auth.email.set('');
    auth.password.set('');
    auth.mode.set('login');
  }, [auth]);

  useEffect(() => {
    noteScreensDecideAccount();
    initFirebase();
    setOnSessionExpired(handleSessionExpired);
    let unmounted = false;
    let stopRetry: (() => void) | null = null;

    /**
     * The stored session could not be checked: keep asking until the server
     * answers. `startEpoch` is the session the attempts belong to; any sign-in,
     * sign-out or expiry since then ends them. The offline owner keeps using the
     * credentials; behind the login screen they are restored for each attempt.
     */
    const finishSignInLater = (startEpoch: number, firstWaitMs: number) => {
      if (unmounted) return;
      let epoch = startEpoch;
      const suspendAgain = () => {
        suspendSession();
        epoch = getGpsSessionEpoch();
      };
      stopRetry?.();
      stopRetry = startSessionRetry(async () => {
        if (getGpsSessionEpoch() !== epoch) return null;
        // Somebody is signing in by hand: that decides, not the stored session.
        if (auth.isSubmitting.get()) return 0;
        const offline = getActiveGpsOwner() != null;
        if (!offline) {
          const restored = await restoreSessionFromStorage();
          if (restored == null) return null;
          epoch = restored;
        }
        let user: UserProfile;
        try {
          user = await loadSessionProfile(epoch);
        } catch (e) {
          if (e instanceof SessionSupersededError || getGpsSessionEpoch() !== epoch) return null;
          const temporary = isTemporaryNetworkError(e);
          if (!offline) suspendAgain();
          if (temporary) return serverWaitMs(e);
          if (offline) {
            suspendSession();
            handleSessionExpired();
          } else {
            // Kept until now, because the failure at launch was a passing one.
            OfflineCacheService.clear();
            clearGpxExports();
          }
          return null;
        }
        if (getGpsSessionEpoch() !== epoch) return null;
        if (!offline && auth.isSubmitting.get()) {
          suspendAgain();
          return 0;
        }
        try {
          await applyUserSession(user);
        } catch (e) {
          console.warn('[AUTH] ride restore after sign-in failed', errorName(e));
        }
        return null;
      }, firstWaitMs, { runOnRequest: true });
    };

    /** Sign in offline the account the stored tokens belong to; false: it stays locked. */
    const signInOffline = async (
      epoch: number,
      firstWaitMs: number,
      rideOnly = false,
    ): Promise<boolean> => {
      if (!onOfflineAccount) return false;
      let account: number | null;
      let result: OfflineAccountResult;
      try {
        account = await loadRememberedAccount(epoch);
        if (getGpsSessionEpoch() !== epoch) return true;
        if (account == null) return false;
        result = await onOfflineAccount(account, rideOnly);
      } catch (e) {
        return e instanceof SessionSupersededError;
      }
      if (result === 'locked') return false;
      if (result === 'superseded' || getActiveGpsOwner() !== account) return true;
      // Only the id is known; the rest of the profile comes with the server.
      auth.user.set({ id: account } as UserProfile);
      auth.isOnboarded.set(result === 'shown' || isOnboardingCompleteForUser(account));
      auth.isOfflineRide.set(result === 'shown');
      auth.isAuthenticated.set(true);
      finishSignInLater(getGpsSessionEpoch(), firstWaitMs);
      return true;
    };

    void (async () => {
      if (BYPASS_AUTH) {
        auth.isOnboarded.set(
          isOnboardingCompleteGlobal() ||
            (isE2eAutoLoginEnabled() && shouldSkipOnboardingForE2e()),
        );
        auth.isLoading.set(false);
        return;
      }
      const before = getGpsSessionEpoch();
      const epoch = await restoreSessionFromStorage();
      if (epoch != null) {
        let userId: number | null = null;
        let patience: ReturnType<typeof setTimeout> | undefined;
        try {
          const profile = loadSessionProfile(epoch);
          // May be abandoned below; its outcome is then nobody's.
          profile.catch(() => undefined);
          const profileWithin = (ms: number) =>
            Promise.race([
              profile,
              new Promise<null>((resolve) => {
                patience = setTimeout(() => resolve(null), ms);
              }),
            ]);
          let user = await profileWithin(RIDE_PATIENCE_MS);
          if (!user) {
            if (await signInOffline(epoch, 0, true)) return;
            user = await profileWithin(NO_RIDE_PATIENCE_MS);
          }
          if (!user) {
            if (await signInOffline(epoch, 0)) return;
            user = await profile;
          }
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
          if (superseded) return;
          const temporary = isTemporaryNetworkError(e);
          const wait = temporary ? serverWaitMs(e) : 0;
          if (temporary && (await signInOffline(epoch, wait))) return;
          // A passing failure is not a refusal: the history stays, and nobody sees it meanwhile.
          if (!temporary) OfflineCacheService.clear();
          clearGpxExports();
          suspendSession();
          if (temporary) finishSignInLater(getGpsSessionEpoch(), wait);
        } finally {
          clearTimeout(patience);
          auth.isLoading.set(false);
        }
        return;
      }

      // No stored session, and nobody signed in meanwhile: a history left here (the app was killed
      // in the middle of a sign-out) is nobody's.
      if (getGpsSessionEpoch() === before) void clearHistory();
      auth.isLoading.set(false);
    })();

    return () => {
      unmounted = true;
      stopRetry?.();
      setOnSessionExpired(null);
    };
  }, [applyUserSession, auth, handleSessionExpired, onOfflineAccount]);

  const completeOAuthLogin = useCallback(
    async (access: string, refresh: string) => {
      const user = await loadProfileAfterOAuth(access, refresh);
      await applyUserSession(user);
    },
    [applyUserSession],
  );

  /** When the rider opened a Google or Facebook page from here; null when none is awaited. */
  const socialSignInAt = useRef<number | null>(null);

  useEffect(() => {
    // Any app or page can open this address, so it counts only as the answer to a sign-in
    // started here, once and while nobody is signed in. A process started by the address
    // has started no sign-in, so the first address of the app is not read.
    const handleOAuthUrl = async (url: string) => {
      const tokens = SocialAuthService.parseCallbackUrl(url);
      if (!tokens) return;
      const startedAt = socialSignInAt.current;
      socialSignInAt.current = null;
      if (startedAt == null || !isSocialLoginEnabled() || auth.isAuthenticated.get()) return;
      // Below zero the clock was set back: how long it took is then unknown.
      const took = Date.now() - startedAt;
      if (took < 0 || took > SOCIAL_SIGN_IN_MS) return;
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
    socialSignInAt.current = Date.now();
    try {
      await Linking.openURL(url);
    } catch {
      socialSignInAt.current = null;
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
      setBanner({
        title: t.authErrors.operationFailed,
        message: msg,
        variant: 'error',
        reason: authFailureReason(e),
      });
    } finally {
      auth.isSubmitting.set(false);
    }
  };

  /** Each form starts empty: what was typed in one, above all a password, is not carried to the other. */
  const changeAuthMode = (mode: AuthMode) => {
    setBanner(null);
    auth.email.set('');
    auth.username.set('');
    auth.password.set('');
    auth.confirmPassword.set('');
    auth.mode.set(mode);
  };

  const handleLogout = async () => {
    // Everything on screen changes before the await; after it the app may
    // already belong to the next account.
    const cleared = clearSession();
    // The copies of a damaged table of local rides hold an account number and times.
    void initializeGpsStorage().then((gps) => (gps ? discardUnreadableRideCopies(gps) : undefined)).catch(() => undefined);
    OfflineCacheService.clear();
    clearGpxExports();
    // Where the rider rides from their door (#933). Not awaited and never rejects.
    void clearGuideRoute();
    auth.user.set(null);
    auth.isOfflineRide.set(false);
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
    changeAuthMode,
    handleLogout,
    handleOnboardingFinish,
    openSocialLogin,
    clearAuthBanner: () => setBanner(null),
  };
}
