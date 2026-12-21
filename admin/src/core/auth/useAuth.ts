import { create } from 'zustand';
import { API_PATHS } from '@4velo/api-client';
import { apiClient, type ApiClientRequestConfig } from '../../api/client';
import { reloadPanel } from './reloadPanel';
import {
  clearStoredSession,
  currentSession,
  getStoredAccessToken,
  getStoredRefreshToken,
  nextSession,
  tokenUserId,
} from './tokens';
import { isE2eMode } from './e2eEnv';

export type Role = 'GLOBAL_OWNER' | 'TENANT_ADMIN' | 'TENANT_MODERATOR' | 'ATHLETE' | 'SPONSOR';

/** Legacy role-to-permissions map used as fallback when RBAC returns empty. */
const LEGACY_ROLE_PERMS: Record<string, string[]> = {
  GLOBAL_OWNER: ['*'],
  TENANT_ADMIN: ['activities.view', 'activities.create', 'activities.edit', 'activities.delete', 'activities.approve', 'users.view', 'users.create', 'users.edit'],
  // Backend admin user registry endpoints are restricted to GLOBAL_OWNER + TENANT_ADMIN.
  TENANT_MODERATOR: ['activities.view', 'activities.approve'],
  SPONSOR: ['activities.view', 'poi.view', 'poi.create', 'poi.edit', 'vouchers.create', 'vouchers.view'],
  ATHLETE: ['activities.view', 'activities.create', 'poi.view', 'vouchers.view'],
};

interface User {
  id: number;
  username: string;
  role: Role;
  tenantId: string | null;
  tenantName?: string | null;
  tenantFlags: {
    has_heatmap_analytics: boolean;
  } | null;
  isImpersonated: boolean;
}

export function profileToAuthUser(d: Record<string, unknown>): User {
  const role = d.role as Role;
  const tenantFlags = d.tenant_flags as { has_heatmap_analytics?: boolean } | undefined;
  return {
    id: d.id as number,
    username: d.username as string,
    role,
    tenantId: (d.tenant_id as string) || null,
    tenantName: (d.tenant_name as string) || null,
    tenantFlags: role === 'GLOBAL_OWNER'
      ? { has_heatmap_analytics: true }
      : tenantFlags
        ? { has_heatmap_analytics: !!tenantFlags.has_heatmap_analytics }
        : null,
    isImpersonated: false,
  };
}

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  token: string | null;
  refreshToken: string | null;
  permissions: string[];
  login: (token: string, refresh: string, user: User) => Promise<void>;
  /** Tokens of a new sign-in, kept before the account is known. Returns the number of the session. */
  startSession: (token: string, refresh: string) => number;
  /** Signs the account in; false when the session ended meanwhile. */
  openSession: (session: number, user: User) => Promise<boolean>;
  /** The next tokens of the same session; false, and nothing kept, when it ended meanwhile, also in another tab. */
  renewTokens: (session: number, token: string, refresh: string) => boolean;
  /** Reads the permissions of the signed-in account again. */
  refreshPermissions: () => Promise<void>;
  logout: () => void;
  impersonate: (token: string, user: User) => void;
  setPermissions: (permissions: string[]) => void;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: string[]) => boolean;
  hasRole: (roleSlug: string) => boolean;
}

/** Permissions from the role assignments; null when they cannot be read. */
async function readPermissions(user: User, renews = true): Promise<string[] | null> {
  try {
    const { data } = await apiClient.get('/users/rbac/user-roles/my_roles/', {
      skipGlobalError: true,
      readsPermissions: true,
      _retry: !renews,
    } as ApiClientRequestConfig);
    const permissions: string[] = data.flatMap((ur: any) =>
      ur.role.permissions?.map((rp: any) => rp.permission.codename) || []
    );
    // No UserRole assignment: the permissions of the legacy role.
    return permissions.length > 0 ? permissions : LEGACY_ROLE_PERMS[user.role] || [];
  } catch {
    return null;
  }
}

const SIGNED_OUT = {
  isAuthenticated: false,
  user: null,
  token: null,
  refreshToken: null,
  permissions: [],
};

export const useAuth = create<AuthState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  token: null,
  refreshToken: null,
  permissions: [],
  login: async (token, refresh, user) => {
    const session = get().startSession(token, refresh);
    await get().openSession(session, user);
  },
  startSession: (token, refresh) => {
    const session = nextSession();
    localStorage.setItem('access_token', token);
    localStorage.setItem('refresh_token', refresh);
    // The account shown so far does not go with these tokens.
    set({ ...SIGNED_OUT, token, refreshToken: refresh });
    return session;
  },
  openSession: async (session, user) => {
    const permissions = await readPermissions(user);
    if (currentSession() !== session) return false;
    set({ isAuthenticated: true, user, permissions: permissions ?? LEGACY_ROLE_PERMS[user.role] ?? [] });
    return true;
  },
  renewTokens: (session, token, refresh) => {
    if (currentSession() !== session) return false;
    const stored = getStoredRefreshToken();
    if (!stored) return false;
    const { user } = get();
    if (user && [stored, token].some((t) => tokenUserId(t) !== String(user.id))) return false;
    localStorage.setItem('access_token', token);
    localStorage.setItem('refresh_token', refresh);
    set({ token, refreshToken: refresh });
    return true;
  },
  refreshPermissions: async () => {
    const session = currentSession();
    const { user } = get();
    if (!user) return;
    // Asked right after a renewal; a refusal must not start the next one.
    const permissions = await readPermissions(user, false);
    if (permissions && currentSession() === session) set({ permissions });
  },
  logout: () => {
    clearStoredSession();
    sessionStorage.clear();
    set(SIGNED_OUT);
  },
  impersonate: (token, user) => set({
    isAuthenticated: true,
    user: { ...user, isImpersonated: true },
    token,
  }),
  setPermissions: (permissions) => set({ permissions }),
  hasPermission: (permission) => {
    const { permissions } = get();
    if (permissions.includes('*')) return true;
    return permissions.includes(permission);
  },
  hasAnyPermission: (perms) => {
    const { permissions } = get();
    if (permissions.includes('*')) return true;
    return perms.some(p => permissions.includes(p));
  },
  hasRole: (roleSlug) => {
    const { user } = get();
    const roleMap: Record<string, string> = {
      global_owner: 'GLOBAL_OWNER',
      tenant_admin: 'TENANT_ADMIN',
      tenant_moderator: 'TENANT_MODERATOR',
      sponsor: 'SPONSOR',
      athlete: 'ATHLETE',
    };
    return user?.role === roleMap[roleSlug];
  },
}));

function isLoginRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const hash = window.location.hash || '';
  return hash.includes('/login') || hash.includes('/auth/callback');
}

const storedToken = localStorage.getItem('access_token');
const storedRefresh = localStorage.getItem('refresh_token');
/** E2E dev server: E2EAuthBootstrap owns session; skip profile fetch to /api (no backend). */
if (storedToken && storedRefresh && !isLoginRoute() && !isE2eMode()) {
  useAuth.setState({ token: storedToken, refreshToken: storedRefresh });
  const session = currentSession();
  apiClient.get(API_PATHS.usersProfile)
    .then(res => {
      if (currentSession() !== session) return;
      const d = res.data?.data || res.data;
      return useAuth.getState().openSession(session, profileToAuthUser(d));
    })
    // A refused session is already cleared by the client; after any other error it stays for
    // the next opening of the panel.
    .catch(() => {});
}

/** Another tab signed out, renewed the session or signed in to another account. */
function followOtherTabs(event: StorageEvent): void {
  if (event.key !== null && event.key !== 'access_token' && event.key !== 'refresh_token') return;
  const { user, token } = useAuth.getState();
  if (!user && !token) return;
  // The storage as it is now: a later change may already be in it.
  const access = getStoredAccessToken();
  const refresh = getStoredRefreshToken();
  if (!access && !refresh) {
    // The storage belongs to the other tab; only this tab is signed out here.
    nextSession();
    sessionStorage.clear();
    useAuth.setState(SIGNED_OUT);
  } else if (access && refresh && user) {
    if (tokenUserId(access) !== String(user.id)) {
      nextSession();
      reloadPanel();
    } else {
      useAuth.setState({ token: access, refreshToken: refresh });
    }
  }
}
if (typeof window !== 'undefined') window.addEventListener('storage', followOtherTabs);
