import {
  API_PATHS_FULL,
  mobileActivityPaths,
  type UserProfile,
  type TokenPair,
  type RegisterPayload,
} from '@4velo/api-client';
import { api, setAuthToken } from './apiClient';
import { NetworkAppError } from './appError';
import { createSessionWithDurability, type SessionStartHandoff } from './sessionDurability';
import type { ActivitySportType } from '../types/activitySport';

export { api, setAuthToken };
export type { UserProfile };
export type { ActivitySportType } from '../types/activitySport';

// ─── Typed services ────────────────────────────────────────────

export interface ActivityItem {
  id: number;
  type: string;
  start_time: string;
  end_time: string | null;
  distance: number;
  duration: number | null;
  /** `duration` is the ride time from the phone. Otherwise it may have pauses in it. */
  duration_without_pauses?: boolean;
  /** Counted by the phone. Empty in rides saved without it and from an older server. */
  elevation_gain_m?: number | null;
  is_verified: boolean;
  verification_score: number;
  rejection_reason?: string;
}

export interface ActivityDetail extends ActivityItem {
  route_coords: [number, number][] | null;
  created_at: string;
}

export interface LeaderboardEntry {
  /** Rides counted in the event; only in an event ranking of a newer server. */
  activity_count?: number;
  rank: number;
  username: string;
  points: number;
  is_me: boolean;
  user_id?: string | number;
  score_km?: number;
}

export interface EventSummary {
  id: number;
  title: string;
  event_type: string;
  sport_filter: string;
  status: string;
  start_date: string;
  end_date: string;
  tenant_id?: string | null;
  opponent_tenant_id?: string | null;
}

export interface CityWarsSummary {
  event_id: number;
  tenant_a: { id: string; name: string; score: number };
  tenant_b: { id: string; name: string; score: number };
  leader: string;
  delta: number;
}

export interface CityOfWeekSummary {
  tenant_id: string;
  name: string;
  score_km: number;
}

export interface CityQuestSummary {
  id: string;
  name: string;
  category: string;
  description: string;
  latitude: number | null;
  longitude: number | null;
}

export interface CityHubSummary {
  active_event: EventSummary | null;
  /** Does the signed-in user take part in `active_event`; missing from an older server. */
  participating?: boolean;
  city_of_week: CityOfWeekSummary | null;
  city_wars: CityWarsSummary | null;
  leaderboard: LeaderboardEntry[];
  my_rank: {
    rank: number | null;
    score_km: number;
    scope: string;
    entity_id: string;
  } | null;
  quests: CityQuestSummary[];
}

export interface PublicTenantOption {
  id: string;
  name: string;
  primary_color?: string;
  secondary_color?: string;
}

export interface UserPushTokenResponse {
  token: string;
  platform: 'android' | 'ios';
  is_active: boolean;
}

export interface DepartmentTreeNode {
  id: number;
  name: string;
  department_type: string;
  member_count: number;
  children?: DepartmentTreeNode[];
}

export interface ShareDataPayload {
  user: string;
  type: string;
  distance_km: number;
  duration: string;
  avg_speed: number;
  date: string;
  is_verified: boolean;
  tenant_name: string;
}

export interface RewardPool {
  id: number;
  title: string;
  description: string;
  points_required: number;
  sponsor_name: string;
  available: number;
}

export interface POI {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  category: string;
  description: string;
}


export const ActivityService = {
  createSession: (body: {
    type: ActivitySportType | string;
    start_time: string;
    event_id?: number;
    client_request_id?: string;
    owner_user_id?: number | null;
  }, handoff?: SessionStartHandoff) =>
    createSessionWithDurability(body, handoff),
  syncPath: (activityId: number, route_path: [number, number][], path_hash?: string) =>
    api
      .patch(mobileActivityPaths.sessionSyncPath(activityId), {
        route_path,
        path_hash,
      })
      .then((r) => r.data),
  finalizeSession: (activityId: number, body: { end_time?: string; distance?: number }) =>
    api
      .post(mobileActivityPaths.sessionFinalize(activityId), body)
      .then((r) => r.data),
  getHistory: () => api.get<ActivityItem[]>(API_PATHS_FULL.activitiesSessions).then((r) => r.data),
  getDetail: (activityId: number) =>
    api.get<ActivityDetail>(mobileActivityPaths.sessionDetail(activityId)).then((r) => r.data),
  getLeaderboard: (cityId: string) =>
    api.get<any>(mobileActivityPaths.leaderboard(cityId)).then((r) => {
      const data = r.data;
      if (Array.isArray(data)) return data as LeaderboardEntry[];
      if (data && Array.isArray(data.leaderboard)) return data.leaderboard as LeaderboardEntry[];
      return [];
    }),
  getMyRank: (cityId: string) =>
    api.get<any>(mobileActivityPaths.leaderboardMe(cityId)).then((r) => r.data),
  getCityHubSummary: () =>
    api.get<CityHubSummary>(API_PATHS_FULL.cityHubSummary).then((r) => r.data),
  getShareData: (activityId: number) =>
    api.get<ShareDataPayload>(mobileActivityPaths.sessionShareData(activityId)).then((r) => r.data),
};

export interface PlatformNoticeDto {
  id: number;
  severity: 'info' | 'warning' | 'critical';
  title_pl: string;
  title_en: string;
  body_pl: string;
  body_en: string;
  dismissible: boolean;
  starts_at: string;
  ends_at: string | null;
}

export const NoticeService = {
  getActive: (tenantId?: string) =>
    api
      .get<{ notices: PlatformNoticeDto[] }>(API_PATHS_FULL.noticesActive, {
        params: tenantId ? { tenant_id: tenantId } : undefined,
      })
      .then((r) => r.data.notices ?? []),
};

export const AuthService = {
  login: (username: string, password: string) =>
    api.post<TokenPair>(API_PATHS_FULL.authToken, { username, password }).then((r) => r.data),
  register: (data: RegisterPayload) =>
    api.post(API_PATHS_FULL.usersRegister, data).then((r) => r.data),
  getProfile: () => api.get<UserProfile>(API_PATHS_FULL.usersProfile).then((r) => r.data),
  updateProfile: (patch: Partial<UserProfile> & { tenant_id?: string | null }) =>
    api.patch<UserProfile>(API_PATHS_FULL.usersProfile, patch).then((r) => r.data),
  getPublicTenants: () =>
    api.get<PublicTenantOption[]>(API_PATHS_FULL.usersTenantsPublic).then((r) => r.data),
};

/** Without its place: the app does not show where a zone is. */
export interface PrivacyZone {
  id: string;
  label: string;
  /** Metres. */
  radius: number;
}

type ZoneFeature = { id: number | string; properties: { label: string; radius: number } };

export const PrivacyService = {
  getZones: () =>
    api.get<{ features?: ZoneFeature[] }>(API_PATHS_FULL.activitiesPrivacyZones).then((r): PrivacyZone[] => {
      // Another answer must not look like "no zones": the rider would think the home is not covered.
      if (!Array.isArray(r.data?.features)) throw new NetworkAppError('No answer of the server');
      return r.data.features.map(({ id, properties }) => ({ id: String(id), ...properties }));
    }),
  createZone: (zone: { label: string; longitude: number; latitude: number; radius: number }) =>
    api
      .post(API_PATHS_FULL.activitiesPrivacyZones, {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [zone.longitude, zone.latitude] },
        properties: { label: zone.label, radius: zone.radius },
      })
      .then(() => undefined),
  deleteZone: (id: string) => api.delete(mobileActivityPaths.privacyZone(id)),
};

function createIdempotencyKey(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export const RewardsService = {
  getBalance: () => api.get<{ points: number }>(API_PATHS_FULL.rewardsBalance).then((r) => r.data),
  getPools: () => api.get<RewardPool[]>(API_PATHS_FULL.rewardsPools).then((r) => r.data),
  redeemVoucher: (poolId: number, idempotencyKey = createIdempotencyKey('redeem')) =>
    api
      .post(
        mobileActivityPaths.rewardsRedeem(poolId),
        {},
        { headers: { 'Idempotency-Key': idempotencyKey } },
      )
      .then((r) => r.data),
};

export const POIService = {
  getPOIs: () =>
    api
      .get<POI[] | { results?: POI[] }>(API_PATHS_FULL.activitiesPois)
      .then((r) => r.data),
};

export const DepartmentService = {
  getTree: () => api.get<DepartmentTreeNode[]>('/api/users/departments/tree/').then((r) => r.data),
  selfJoin: (departmentId: number) =>
    api.post<{ status: string; department_id: number }>(mobileActivityPaths.departmentSelfJoin(departmentId)).then((r) => r.data),
};

export const EventService = {
  join: (eventId: number) => api.post(mobileActivityPaths.eventJoin(eventId)).then((r) => r.data),
  leave: (eventId: number) => api.post(mobileActivityPaths.eventLeave(eventId)).then((r) => r.data),
};

export const PushService = {
  registerToken: (token: string, platform: 'android' | 'ios', enabled = true) =>
    api
      .post<UserPushTokenResponse>(API_PATHS_FULL.usersPushRegister, {
        token,
        platform,
        enabled,
      })
      .then((r) => r.data),
};

export default api;
