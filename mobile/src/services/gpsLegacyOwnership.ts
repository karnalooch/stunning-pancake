/**
 * Recovery path for GPS data written by an older app version, which recorded no
 * owner. Such data is never assigned to whoever happens to be signed in.
 * Instead, for each activity id the signed-in account asks the server (in its
 * own session, GET /api/activities/sessions/<id>/ - the endpoint's queryset is
 * limited to the caller's own rides, so anyone else's ride is a 404). Only a
 * 200 assigns the data to that account. No coordinate is sent before that.
 */

import { API_PATHS_FULL } from '@4velo/api-client';
import { api } from './apiClient';
import { getGpsStorage } from './gpsEncryptedStorage';
import {
  captureGpsDeliveryContext,
  isGpsDeliveryContextCurrent,
} from './gpsOwner';
import { assignOwnerToActivity, listUnownedActivityIds } from './gpsSyncStorage';
import { noteServerWait, serverWaitLeftMs } from './serverWait';

const NEGATIVE_TTL_MS = 5 * 60_000;
/** owner:activity -> when the server last said "not yours". Memory only. */
const _notMine = new Map<string, number>();

function httpStatus(error: unknown): number | null {
  const status = (error as { response?: { status?: number } } | null)?.response?.status;
  return typeof status === 'number' ? status : null;
}

export async function claimUnownedGpsData(): Promise<void> {
  const storage = getGpsStorage();
  const ctx = captureGpsDeliveryContext();
  if (!storage || !ctx) return;

  for (const activityId of listUnownedActivityIds(storage)) {
    // The previous question awaited: ask on only for the account that started asking.
    if (!isGpsDeliveryContextCurrent(ctx) || serverWaitLeftMs() > 0) return;
    const key = `${ctx.owner}:${activityId}`;
    const refused = _notMine.get(key);
    if (refused != null && Date.now() - refused < NEGATIVE_TTL_MS) continue;

    try {
      await api.get(`${API_PATHS_FULL.activitiesSessions}${activityId}/`);
    } catch (error) {
      noteServerWait(error);
      // 404/403: the server says this ride is not the signed-in account's.
      // Anything else (offline, 5xx): unknown, ask again next time. Either way: held.
      const status = httpStatus(error);
      if (status === 404 || status === 403) _notMine.set(key, Date.now());
      continue;
    }
    // The answer was given for the account that asked; only act on it if it still is.
    if (!isGpsDeliveryContextCurrent(ctx)) return;
    assignOwnerToActivity(storage, activityId, ctx.owner);
  }
}
