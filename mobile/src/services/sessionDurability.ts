/**
 * Durable activity session create — isolated from GpsSyncManager to avoid api circular imports.
 */

import { API_PATHS_FULL } from '@4velo/api-client';
import { api } from './apiClient';
import {
  clearPendingSession,
  loadBuffer,
  loadOutbox,
  loadPendingSession,
  loadTrackingState,
  ownerOfOutboxEntry,
  PendingSessionPayload,
  savePendingSession,
  type GpsStorageAdapter,
  type SessionStart,
  sessionStartBody,
} from './gpsSyncStorage';
import { initializeGpsStorage } from './gpsEncryptedStorage';
import { captureGpsDeliveryContext, isActiveGpsOwner } from './gpsOwner';
import { NetworkAppError } from './appError';

type SessionRequest = Omit<PendingSessionPayload, 'created_at' | 'attempts'>;

/** How long a START that got no answer may still be the same ride as the next one. */
const SAME_RIDE_MAX_AGE_MS = 6 * 60 * 60 * 1000;

/**
 * Too old to hold the next START to it. The ride may exist on the server (it may have been saved at
 * the first START); after this long it is left alone rather than reused. Same clock as the one that
 * wrote start_time (new Date()).
 */
const isStale = (intent: { start_time: string }) => {
  const age = new Date().getTime() - Date.parse(intent.start_time);
  return !Number.isFinite(age) || age > SAME_RIDE_MAX_AGE_MS;
};

const sameRide = (a: SessionRequest, b: SessionRequest) =>
  a.type === b.type && (a.event_id ?? null) === (b.event_id ?? null);

/** Start times of the creates waiting for an answer right now. */
const creating = new Set<string>();

/**
 * A START that failed leaves its intent, so that pressing START again gets the
 * same ride even if the server had already created it. Nothing else may turn
 * the intent into a ride: the rider was told it did not start, and an empty
 * ride cannot be closed. It is dropped unless something was recorded for it.
 * Returns the intent that does have something recorded.
 */
export function settleUnrecordedIntent(
  storage: GpsStorageAdapter,
  owner: number,
): PendingSessionPayload | null {
  const intent = loadPendingSession(storage, owner);
  if (!intent) return null;
  const state = loadTrackingState(storage);
  const recorded =
    loadBuffer(storage).some((p) => p.activity_id == null && p.user_id === owner) ||
    loadOutbox(storage).some(
      (e) =>
        e.state !== 'acked' &&
        (e.activity_id ?? e.points[0]?.activity_id) == null &&
        ownerOfOutboxEntry(e) === owner,
    ) ||
    (state?.isTracking && state.activityId == null && state.userId === owner);
  if (recorded) return intent;
  if (!creating.has(intent.start_time)) clearPendingSession(storage, owner);
  return null;
}

/**
 * A START without a network became a ride of the phone (#796): the table of local rides holds the
 * same request and asks the server for the same ride later, so the stored intent must not.
 */
export async function dropStartIntent(owner: number, startTime: string): Promise<void> {
  const storage = await initializeGpsStorage();
  if (!storage) return;
  const intent = loadPendingSession(storage, owner);
  if (intent?.start_time === startTime && !creating.has(startTime)) clearPendingSession(storage, owner);
}

/**
 * The START that did not end (its intent is stored) when this one is the same ride (type, event): the
 * server may already have made that ride, and a second START without a network must be the same ride,
 * with the same time and id, not a new one (#796). Otherwise null.
 */
export async function sameRideStart(
  request: SessionRequest,
): Promise<Pick<SessionStart, 'start_time' | 'client_request_id'> | null> {
  const storage = await initializeGpsStorage();
  const owner = request.owner_user_id ?? null;
  if (!storage || owner == null) return null;
  const intent = loadPendingSession(storage, owner);
  if (!intent) return null;
  if (isStale(intent)) {
    settleUnrecordedIntent(storage, owner);
    return null;
  }
  if (!sameRide(intent, request)) return null;
  return { start_time: intent.start_time, client_request_id: intent.client_request_id };
}

/** The rider starts something else than the START that failed before. */
export async function forgetOtherUnrecordedIntent(request: SessionRequest): Promise<void> {
  const storage = await initializeGpsStorage();
  const owner = request.owner_user_id ?? null;
  if (!storage || owner == null) return;
  const intent = loadPendingSession(storage, owner);
  if (intent && (!sameRide(intent, request) || isStale(intent))) settleUnrecordedIntent(storage, owner);
}

export async function createSessionWithDurability(payload: SessionRequest): Promise<number> {
  const storage = await initializeGpsStorage();
  if (!storage) {
    throw new Error('Durable encrypted GPS storage unavailable');
  }

  const owner = payload.owner_user_id ?? null;
  // The session is created with the signed-in account's credentials, so only
  // for that account.
  if (owner != null && !isActiveGpsOwner(owner)) {
    throw new Error('Signed-in account changed before the ride session was created');
  }
  // Signed in offline only: the server has not confirmed the account yet.
  if (owner != null && !captureGpsDeliveryContext()) {
    throw new NetworkAppError('Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.');
  }
  // One unresolved intent per account: another account's intent neither blocks
  // nor is overwritten by this start.
  const existingPending = loadPendingSession(storage, owner);
  let pending: PendingSessionPayload;
  if (existingPending) {
    if (!sameRide(existingPending, payload)) {
      throw new Error('Pending session recovery required before starting a different ride');
    }
    // Never overwrite the original request identity after an ambiguous failure.
    // The original start_time may already have committed on the server.
    pending = existingPending;
  } else {
    pending = {
      ...payload,
      owner_user_id: owner,
      created_at: Date.now(),
      attempts: 0,
    };
    // Persist intent before the request. If the server commits but the app dies
    // before receiving the response, launch recovery retries this same request; by its id (or
    // start_time, without one) the backend maps it to the same ride.
    savePendingSession(storage, pending);
  }

  creating.add(pending.start_time);
  try {
    const res = await api.post<{ id: number }>(API_PATHS_FULL.activitiesSessions, sessionStartBody(pending));
    const id = res.data?.id;
    if (!id) throw new Error('Session create returned no id');
    // Launch recovery may have resolved this intent while we waited and a newer
    // one may be stored by now: only this request's own intent is cleared.
    const stored = loadPendingSession(storage, owner);
    if (!stored || stored.start_time === pending.start_time) clearPendingSession(storage, owner);
    return id;
  } catch (err) {
    // Keep the pre-request intent for the next START.
    throw err;
  } finally {
    creating.delete(pending.start_time);
  }
}
