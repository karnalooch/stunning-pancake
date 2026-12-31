/**
 * Durable activity session create — isolated from GpsSyncManager to avoid api circular imports.
 */

import { API_PATHS_FULL } from '@4velo/api-client';
import { api } from './apiClient';
import {
  clearPendingSession,
  findSamePendingSession,
  loadBuffer,
  loadOutbox,
  loadPendingSession,
  loadTrackingState,
  readTrackingStateForStart,
  matchesStartSlot,
  peekPendingFinalizations,
  ownerOfOutboxEntry,
  readStopFinalization,
  PendingSessionPayload,
  savePendingSession,
  quarantinePendingSession,
  type GpsStorageAdapter,
  type SessionStart,
  sessionStartBody,
} from './gpsSyncStorage';
import { initializeGpsStorage } from './gpsEncryptedStorage';
import { captureGpsDeliveryContext, isActiveGpsOwner } from './gpsOwner';
import { NetworkAppError, isTemporaryNetworkError } from './appError';
import { noteServerWait } from './serverWait';

type SessionRequest = Omit<PendingSessionPayload, 'created_at' | 'attempts' | 'returned_activity_id' | 'handoff_pending' | 'handoff_conflict' | 'handoff_blocked_ids'>;

export interface SessionStartHandoff {
  preflight(storage: GpsStorageAdapter): void;
  received(): void;
  startTracking(activityId: number, intent?: PendingSessionPayload): Promise<void>;
}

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
  if (intent.returned_activity_id != null) {
    return creating.has(intent.start_time) ? null : intent;
  }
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
  // A handoff request might have committed while its response/ID write was lost.
  // Retain its identity, but do not POST a new session automatically without points.
  if (!intent.handoff_pending && !creating.has(intent.start_time)) clearPendingSession(storage, owner);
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
  if (intent?.start_time === startTime && intent.returned_activity_id == null && !creating.has(startTime)) {
    clearPendingSession(storage, owner);
  }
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
  if (isStale(intent) && !intent.handoff_pending && intent.returned_activity_id == null) {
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

export async function createSessionWithDurability(
  payload: SessionRequest,
  handoff?: SessionStartHandoff,
): Promise<number> {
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
  handoff?.preflight(storage);
  // One unresolved intent per account: another account's intent neither blocks nor is overwritten.
  let existingPending = loadPendingSession(storage, owner);
  // A known ended slot is not the next ride. It may still carry an intent
  // if the earlier process died just after writing the recording.
  if (handoff && existingPending?.returned_activity_id != null) {
    const state = readTrackingStateForStart(storage);
    if (state && !state.isTracking && !state.isPaused && matchesStartSlot(storage, state, existingPending)) {
      clearPendingSession(storage, owner);
      existingPending = null;
    }
  }
  if (existingPending?.handoff_conflict) throw new Error('Pending ride session has a conflicting recording identity');
  // Signed in offline only: the server has not confirmed the account yet.
  if (owner != null && existingPending?.returned_activity_id == null && !captureGpsDeliveryContext()) {
    throw new NetworkAppError('Brak połączenia z serwerem. Sprawdź internet i spróbuj ponownie.');
  }
  let pending: PendingSessionPayload;
  if (existingPending) {
    if (!sameRide(existingPending, payload)) {
      throw new Error('Pending session recovery required before starting a different ride');
    }
    // Never overwrite the original request identity after an ambiguous failure.
    // The original start_time may already have committed on the server.
    pending = existingPending;
    if (!handoff && (pending.handoff_pending || pending.returned_activity_id != null)) {
      throw new Error('Pending ride handoff must be resolved by START');
    }
  } else {
    pending = {
      ...payload,
      owner_user_id: owner,
      created_at: Date.now(),
      attempts: 0,
      ...(handoff && { handoff_pending: true as const }),
    };
    // Persist intent before the request. If the server commits but the app dies
    // before receiving the response, launch recovery retries this same request; by its id (or
    // start_time, without one) the backend maps it to the same ride.
    savePendingSession(storage, pending);
  }

  if (handoff && creating.has(pending.start_time)) throw new Error('Ride session start already in progress');
  // Mark the exact request before POST, including an intent created by an older app.
  // A crash or refused ID write must not erase the only idempotency key.
  if (handoff && !pending.handoff_pending) {
    pending = { ...pending, handoff_pending: true };
    savePendingSession(storage, pending);
  }
  if (handoff && pending.returned_activity_id == null) {
    // Snapshot evidence before the request. A successful response may be lost
    // and the old end delivered before restart. Keep its identity nonetheless.
    const previous = readTrackingStateForStart(storage);
    const blocked = new Set(pending.handoff_blocked_ids ?? []);
    if (previous?.activityId && previous.activityId > 0) blocked.add(previous.activityId);
    for (const end of peekPendingFinalizations(storage)) if (end.activity_id > 0) blocked.add(end.activity_id);
    if (blocked.size !== (pending.handoff_blocked_ids?.length ?? 0)) {
      pending = { ...pending, handoff_blocked_ids: [...blocked] };
      savePendingSession(storage, pending);
    }
    handoff.preflight(storage);
  }
  creating.add(pending.start_time);
  try {
    let id = pending.returned_activity_id;
    if (id != null && (!Number.isSafeInteger(id) || id <= 0)) {
      throw new Error('Stored ride session ID is invalid');
    }
    if (id == null) {
      try {
        const res = await api.post<{ id: number }>(API_PATHS_FULL.activitiesSessions, sessionStartBody(pending));
        id = res.data?.id;
      } catch (error) {
        // An event's first 429 may already have queued this start. Keep its wait
        // for the offline sender before it attempts to obtain the server number.
        noteServerWait(error);
        // A definite HTTP refusal is not an ambiguous create. Leave the old retry
        // semantics for that intent, but preserve it if this storage write fails.
        if (handoff && error instanceof NetworkAppError && !isTemporaryNetworkError(error)) {
          const current = findSamePendingSession(storage, pending);
          if (current && current.returned_activity_id == null) {
            savePendingSession(storage, { ...current, handoff_pending: undefined });
          }
        }
        throw error;
      }
      if (id == null || !Number.isSafeInteger(id) || id <= 0) throw new Error('Session create returned no valid id');
      if (handoff) {
        handoff.received();
        const current = findSamePendingSession(storage, pending);
        if (!current) throw new Error('Ride start intent changed during session create');
        // Capture a known conflict before the old end can be delivered/removed.
        // A later START must never assume such an ID has become safe just because
        // the conflicting local evidence was subsequently cleared.
        let conflict = false;
        try {
          const state = readTrackingStateForStart(storage);
          conflict = Boolean(current.handoff_blocked_ids?.includes(id)) ||
            readStopFinalization(storage, id).status !== 'not-ended' || state?.activityId === id;
        } catch {
          // A malformed slot cannot prove the identity of this returned ID.
          conflict = true;
        }
        if (conflict) {
          quarantinePendingSession(storage, { ...current, returned_activity_id: id, handoff_conflict: true });
          throw new Error('Cannot start a ride with an existing STOP finalization or incompatible slot');
        }
        savePendingSession(storage, { ...current, returned_activity_id: id });
      }
    } else {
      handoff?.received();
      if (pending.handoff_blocked_ids?.includes(id)) throw new Error('Pending ride session has a conflicting recording identity');
    }
    if (handoff) {
      try {
        const current = findSamePendingSession(storage, pending);
        if (!current || current.returned_activity_id !== id || current.handoff_conflict) {
          throw new Error('Pending ride handoff identity changed');
        }
        await handoff.startTracking(id, current);
      } catch (error) {
        // A conflicting target can also appear during the asynchronous native
        // permission check. Preserve that known collision before a later retry.
        try {
          const state = readTrackingStateForStart(storage);
          const target = readStopFinalization(storage, id);
          const conflict = error instanceof Error && error.message.startsWith('Cannot start a ride with an existing') &&
            (target.status === 'ended' || state?.activityId === id);
          const current = findSamePendingSession(storage, pending);
          if (conflict && current?.returned_activity_id === id) {
            quarantinePendingSession(storage, { ...current, handoff_conflict: true });
          }
        } catch {
          // Do not replace the original error; the durable response/request remains.
        }
        throw error;
      }
    }
    // Launch recovery may have resolved this intent while we waited and a newer
    // one may be stored by now: only this request's own intent is cleared.
    if ((handoff || pending.returned_activity_id == null) &&
        (findSamePendingSession(storage, pending) || (!handoff && !loadPendingSession(storage, owner)))) {
      clearPendingSession(storage, owner);
    }
    return id;
  } finally {
    creating.delete(pending.start_time);
  }
}
