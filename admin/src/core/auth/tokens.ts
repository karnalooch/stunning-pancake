import { API_PATHS } from '@4velo/api-client';
import { queryClient } from '../../api/queryClient';
import { clearViewportCache } from '../../modules/analytics/live-map/engine/liveMapViewportCache';

/** Read JWT tokens from localStorage (sync) — used before Zustand hydration completes. */
export function getStoredAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('access_token');
}

export function getStoredRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('refresh_token');
}

export function hasStoredSession(): boolean {
  return Boolean(getStoredAccessToken() && getStoredRefreshToken());
}

// Grows with every sign-in and sign-out in this tab. An answer that comes in another session
// than its question must not write tokens, sign in, sign out or be repeated.
let session = 0;

export const currentSession = (): number => session;

export function nextSession(): number {
  session += 1;
  // The next account must not see the lists and the live map of this one.
  queryClient.clear();
  clearViewportCache();
  return session;
}

/** The account a token was issued for; null when it cannot be read. */
export function tokenUserId(token: string): string | null {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const { user_id: id } = JSON.parse(atob(payload));
    return id == null ? null : String(id);
  } catch {
    return null;
  }
}

/** Remove persisted JWTs (call before password login or when tokens are invalid). */
export function clearStoredSession(): void {
  nextSession();
  if (typeof window === 'undefined') return;
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  localStorage.removeItem('impersonation_token');
  localStorage.removeItem('impersonated_user');
}

export function isAuthApiPath(url: string | undefined): boolean {
  if (!url) return false;
  return url.includes(API_PATHS.authToken) || url.includes(API_PATHS.authTokenRefresh);
}
