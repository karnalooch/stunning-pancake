import { getAppStorage, ONBOARDING_KEY, onboardingKeyForUser } from '../bootstrap/storage';
import { trackEngagement } from '../services/EngagementAnalytics';
import { getActiveGpsOwner } from '../services/gpsOwner';

export const PROGRESSION_SCHEMA_VERSION = 1;
/** Until #515 one entry for the whole phone; now one per account, under this name and its id. */
const STORAGE_KEY = 'game_progression_v1';
const SHARED_QUESTS_KEY = 'daily_quests_v1';

/** Where the signed-in account keeps `key`; null when nobody is signed in. Stays after sign-out. */
export function keyOfAccount(key: string): string | null {
  const owner = getActiveGpsOwner();
  return owner == null ? null : `${key}_${owner}`;
}

/**
 * Once, at launch, before anyone new can sign in: gives the progress shared by the whole
 * phone to the account it certainly belongs to. Only an account that finished onboarding
 * could earn it, and each of them left its mark. With one mark it is that account's. With
 * more, or with the old mark that names nobody, it is put aside and shown to no one.
 */
export function settleSharedProgress(): void {
  const storage = getAppStorage();
  const shared = [STORAGE_KEY, SHARED_QUESTS_KEY].filter((key) => storage.getString(key) !== undefined);
  if (shared.length === 0) return;
  const prefix = onboardingKeyForUser('');
  const accounts = storage.getAllKeys().filter((key) => key.startsWith(prefix));
  const certain = accounts.length === 1 && storage.getString(ONBOARDING_KEY) === undefined;
  const suffix = certain ? accounts[0]!.slice(prefix.length) : 'unassigned';
  for (const key of shared) {
    const target = `${key}_${suffix}`;
    if (storage.getString(target) === undefined) storage.set(target, storage.getString(key)!);
    storage.delete(key);
  }
}

export interface ProgressionState {
  schemaVersion: number;
  xp: number;
  streakDays: number;
  /** YYYY-MM-DD of last recorded activity */
  lastActiveDate: string | null;
  totalRides: number;
}

const DEFAULT_STATE: ProgressionState = {
  schemaVersion: PROGRESSION_SCHEMA_VERSION,
  xp: 0,
  streakDays: 0,
  lastActiveDate: null,
  totalRides: 0,
};

export const XP_PER_LEVEL = 500;

export function levelFromXp(xp: number): number {
  return Math.max(1, Math.floor(xp / XP_PER_LEVEL) + 1);
}

export function xpProgressInLevel(xp: number): { current: number; max: number; pct: number } {
  const level = levelFromXp(xp);
  const base = (level - 1) * XP_PER_LEVEL;
  const current = xp - base;
  const max = XP_PER_LEVEL;
  return { current, max, pct: Math.min(100, (current / max) * 100) };
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayIso(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

export function loadProgression(): ProgressionState {
  const key = keyOfAccount(STORAGE_KEY);
  const raw = key && getAppStorage().getString(key);
  if (!raw) return { ...DEFAULT_STATE };
  try {
    const parsed = JSON.parse(raw) as ProgressionState;
    if (parsed.schemaVersion !== PROGRESSION_SCHEMA_VERSION) return { ...DEFAULT_STATE, xp: parsed.xp ?? 0 };
    return parsed;
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function saveProgression(state: ProgressionState): void {
  const key = keyOfAccount(STORAGE_KEY);
  if (key) getAppStorage().set(key, JSON.stringify(state));
}

export function addXp(amount: number): ProgressionState {
  const state = loadProgression();
  const prevLevel = levelFromXp(state.xp);
  state.xp = Math.max(0, state.xp + amount);
  const nextLevel = levelFromXp(state.xp);
  if (nextLevel > prevLevel) {
    trackEngagement('level_up', { level: nextLevel });
  }
  saveProgression(state);
  return state;
}

/** Call when user completes a ride or opens app on ride day. */
export function recordDailyActivity(): ProgressionState {
  const state = loadProgression();
  const today = todayIso();
  if (state.lastActiveDate === today) {
    saveProgression(state);
    return state;
  }
  if (state.lastActiveDate === yesterdayIso()) {
    state.streakDays += 1;
  } else if (state.lastActiveDate !== today) {
    state.streakDays = 1;
  }
  state.lastActiveDate = today;
  saveProgression(state);
  return state;
}

export function recordRideComplete(distanceKm: number, durationMinutes: number): ProgressionState {
  const state = loadProgression();
  state.totalRides += 1;
  const prevLevel = levelFromXp(state.xp);
  state.xp += Math.round(distanceKm * 10 + durationMinutes * 2);
  const nextLevel = levelFromXp(state.xp);
  if (nextLevel > prevLevel) {
    trackEngagement('level_up', { level: nextLevel });
  }
  const today = todayIso();
  if (state.lastActiveDate !== today) {
    if (state.lastActiveDate === yesterdayIso()) {
      state.streakDays += 1;
    } else {
      state.streakDays = 1;
    }
    state.lastActiveDate = today;
    trackEngagement('streak_day', { days: state.streakDays });
  }
  saveProgression(state);
  trackEngagement('ride_complete', {
    distance_km: Math.round(distanceKm * 10) / 10,
    duration_min: Math.round(durationMinutes),
  });
  return state;
}

export function awardQuestXp(amount: number): ProgressionState {
  return addXp(amount);
}
