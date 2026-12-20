import type { ActivityItem, CityHubSummary } from './api';
import { getAppStorage } from '../bootstrap/storage';
import { getActiveGpsOwner } from './gpsOwner';

const HISTORY_KEY = 'cache_activity_history';
const CITY_HUB_KEY = 'cache_city_hub';
const CACHE_TTL_MS = 15 * 60 * 1000;

/** Entries from older versions have no owner and are never shown. */
type CacheEnvelope<T> = { savedAt: number; owner?: number; data: T };

/** Whoever's they are: an old answer, or one whose age cannot be read, does not stay on the phone. */
function dropExpired(): void {
  for (const key of [HISTORY_KEY, CITY_HUB_KEY]) {
    const raw = getAppStorage().getString(key);
    if (!raw) continue;
    let age = NaN;
    try {
      age = Date.now() - (JSON.parse(raw) as CacheEnvelope<unknown>).savedAt;
    } catch {
      // Damaged: removed below.
    }
    // Far in the future: the phone clock was changed, so the age is not known.
    if (!(Math.abs(age) <= CACHE_TTL_MS)) getAppStorage().delete(key);
  }
}

const expiry: Record<string, ReturnType<typeof setTimeout> | undefined> = {};

function read<T>(key: string): T | null {
  dropExpired();
  const owner = getActiveGpsOwner();
  if (owner == null) return null;
  const raw = getAppStorage().getString(key);
  if (!raw) return null;
  try {
    const env = JSON.parse(raw) as CacheEnvelope<T>;
    return env.owner === owner ? env.data : null;
  } catch {
    return null;
  }
}

function write<T>(key: string, data: T, owner: number | null): void {
  // The account changed while the request was waiting: the answer is not the
  // signed-in rider's and must not replace theirs.
  if (owner == null || owner !== getActiveGpsOwner()) return;
  const env: CacheEnvelope<T> = { savedAt: Date.now(), owner, data };
  getAppStorage().set(key, JSON.stringify(env));
  // The app may stay open without reading it again.
  clearTimeout(expiry[key]);
  expiry[key] = setTimeout(dropExpired, CACHE_TTL_MS + 1_000);
  // Node/Jest only: the timer must not keep a finished process alive.
  (expiry[key] as unknown as { unref?: () => void }).unref?.();
}

/** Answers kept for use without coverage. Each belongs to one signed-in account. */
export const OfflineCacheService = {
  /** The account a request is about to be made for; pass it to the setter. */
  currentOwner(): number | null {
    return getActiveGpsOwner();
  },
  getHistory(): ActivityItem[] | null {
    return read<ActivityItem[]>(HISTORY_KEY);
  },
  setHistory(items: ActivityItem[], owner: number | null): void {
    write(HISTORY_KEY, items, owner);
  },
  getCityHub(): CityHubSummary | null {
    return read<CityHubSummary>(CITY_HUB_KEY);
  },
  setCityHub(summary: CityHubSummary, owner: number | null): void {
    write(CITY_HUB_KEY, summary, owner);
  },
  /** At the start of the app: what expired while it was closed. */
  dropExpired,
  /** The session ended: nothing of it stays for the next account. */
  clear(): void {
    getAppStorage().delete(HISTORY_KEY);
    getAppStorage().delete(CITY_HUB_KEY);
  },
};
