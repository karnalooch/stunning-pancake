import type { ActivityItem, CityHubSummary } from './api';
import { getAppStorage } from '../bootstrap/storage';
import { isAccessRefused, isTemporaryNetworkError } from './appError';
import { getActiveGpsOwner, getGpsSessionEpoch, isGpsDeliveryContextCurrent } from './gpsOwner';
import {
  clearHistory,
  openHistory,
  readHistory,
  saveHistory,
  type RequestSession,
  type SavedHistory,
} from './historyStore';

/** Where older versions kept the history: only removed. */
const OLD_HISTORY_KEY = 'cache_activity_history';
const CITY_HUB_KEY = 'cache_city_hub';
const CACHE_TTL_MS = 15 * 60 * 1000;

/** Entries from older versions have no owner and are never shown. */
type CacheEnvelope<T> = { savedAt: number; owner?: number; data: T };

/** Whoever's they are: an old answer, or one whose age cannot be read, does not stay on the phone. */
function dropExpired(): void {
  const raw = getAppStorage().getString(CITY_HUB_KEY);
  if (!raw) return;
  let age = NaN;
  try {
    age = Date.now() - (JSON.parse(raw) as CacheEnvelope<unknown>).savedAt;
  } catch {
    // Damaged: removed below.
  }
  // Far in the future: the phone clock was changed, so the age is not known.
  if (!(Math.abs(age) <= CACHE_TTL_MS)) getAppStorage().delete(CITY_HUB_KEY);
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

function write<T>(key: string, data: T, session: RequestSession | null): void {
  // The session changed while the request was waiting: the answer is not the
  // signed-in rider's and must not replace theirs.
  if (session == null || !isGpsDeliveryContextCurrent(session)) return;
  const env: CacheEnvelope<T> = { savedAt: Date.now(), owner: session.owner, data };
  getAppStorage().set(key, JSON.stringify(env));
  // The app may stay open without reading it again.
  clearTimeout(expiry[key]);
  expiry[key] = setTimeout(dropExpired, CACHE_TTL_MS + 1_000);
  // Node/Jest only: the timer must not keep a finished process alive.
  (expiry[key] as unknown as { unref?: () => void }).unref?.();
}

/** Answers kept for use without coverage. Each belongs to one signed-in account. */
export const OfflineCacheService = {
  /** The account, in its present session, a request is about to be made for; pass it to the setter. */
  currentOwner(): RequestSession | null {
    const owner = getActiveGpsOwner();
    return owner == null ? null : { owner, epoch: getGpsSessionEpoch() };
  },
  /** Not for a screen: it asks the server first (`useAccountAnswer`). */
  async loadHistory(): Promise<SavedHistory | null> {
    await openHistory();
    return readHistory();
  },
  /**
   * What may be shown after a failed request of `session`: the kept history only when the server
   * could not be asked or did not decide. When it refuses the account, the copy is removed too, or
   * the next screen would show it. Rides waiting to be sent are elsewhere and stay.
   */
  async historyAfter(cause: unknown, session: RequestSession | null): Promise<SavedHistory | null> {
    const isCurrent = () => session !== null && isGpsDeliveryContextCurrent(session);
    if (isAccessRefused(cause) && isCurrent()) await clearHistory();
    if (!isTemporaryNetworkError(cause)) return null;
    const kept = await OfflineCacheService.loadHistory();
    return isCurrent() ? kept : null;
  },
  setHistory(items: ActivityItem[], owner: RequestSession | null): void {
    void saveHistory(items, owner);
  },
  getCityHub(): CityHubSummary | null {
    return read<CityHubSummary>(CITY_HUB_KEY);
  },
  setCityHub(summary: CityHubSummary, owner: RequestSession | null): void {
    write(CITY_HUB_KEY, summary, owner);
  },
  /** At the start of the app: what expired while it was closed. */
  dropExpired(): void {
    dropExpired();
    getAppStorage().delete(OLD_HISTORY_KEY);
    void openHistory();
  },
  /** The session ended: nothing of it stays for the next account. */
  clear(): void {
    void clearHistory();
    getAppStorage().delete(OLD_HISTORY_KEY);
    getAppStorage().delete(CITY_HUB_KEY);
  },
};
