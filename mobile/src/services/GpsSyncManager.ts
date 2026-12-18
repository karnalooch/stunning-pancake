/**
 * GPS Sync Manager — SPORT Mobile App (v2.2 Data Resilience)
 * Expo Location + Task Manager with MMKV buffer; upload logic in gpsSyncUpload.ts.
 */

import { AppState, type AppStateStatus } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { API_PATHS_FULL, mobileActivityPaths } from '@4velo/api-client';
import { api } from './apiClient';
import { firebaseCapture } from './FirebaseService';
import {
  acceptGpsPoint,
  createGpsFilterState,
  type GpsFilterState,
} from './gpsQualityFilter';
import {
  appendToBuffer,
  buildGpsPoint,
  buildRouteCoordinates,
  clearPendingSession,
  clearPointSeq,
  ensureBufferSchema,
  GPS_STORAGE_KEYS,
  GpsPoint,
  isRecoveryPending,
  loadBuffer,
  loadOutbox,
  loadPendingFinalization,
  loadPendingFinalizations,
  loadPendingSession,
  loadPendingSessions,
  ownerOfFinalization,
  ownerOfOutboxEntry,
  loadTrackingState,
  mergeRouteCoordinates,
  pauseTrackingState,
  saveBuffer,
  resumeTrackingState,
  rideElapsedSeconds,
  commitPointSeq,
  peekNextPointSeq,
  pendingPointCount,
  pendingPointCountForActivity,
  pendingPointCountForOwner,
  hasPendingWorkForOwner,
  removePendingFinalization,
  savePendingFinalization,
  savePendingSession,
  setRecoveryPending,
  TrackingState,
  type TrackingStats,
} from './gpsSyncStorage';
import { initializeGpsStorage } from './gpsEncryptedStorage';
import {
  captureGpsDeliveryContext,
  getActiveGpsOwner,
  isActiveGpsOwner,
  isGpsDeliveryContextCurrent,
  subscribeActiveGpsOwner,
  type GpsDeliveryContext,
} from './gpsOwner';
import { saveLocalRideSnapshot } from './gpsLocalExport';
import { finalizeActivityWithRetry } from './gpsFinalization';
import {
  flushGpsUploadQueues,
  getGpsStorage,
  getLastAckAt,
  isGlobalIngestPaused,
  MAX_RETRIES,
  processGpsOutbox,
  uploadBufferSnapshot,
} from './gpsSyncUpload';
import {
  isGpsBackgroundProofEnabled,
  logGpsBackgroundProof,
} from './gpsBackgroundProofLogging';

const BATCH_INTERVAL_MS = 30_000;
const LOCATION_TASK_NAME = 'BACKGROUND_LOCATION_TASK';

const _filterStateByActivity = new Map<number, GpsFilterState>();

function loadFilterState(storage: ReturnType<typeof getGpsStorage>, activityId: number): GpsFilterState {
  if (!storage) return createGpsFilterState();
  let state = _filterStateByActivity.get(activityId);
  if (state) return state;
  const raw = storage.getString(GPS_STORAGE_KEYS.FILTER_STATE);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Record<string, GpsFilterState>;
      if (parsed[String(activityId)]) {
        state = parsed[String(activityId)];
        _filterStateByActivity.set(activityId, state!);
        return state!;
      }
    } catch {
      /* ignore */
    }
  }
  state = createGpsFilterState();
  _filterStateByActivity.set(activityId, state);
  return state;
}

function persistFilterStates(storage: NonNullable<ReturnType<typeof getGpsStorage>>): void {
  const payload: Record<string, GpsFilterState> = {};
  _filterStateByActivity.forEach((v, k) => {
    payload[String(k)] = v;
  });
  storage.set(GPS_STORAGE_KEYS.FILTER_STATE, JSON.stringify(payload));
}

export { setActiveGpsOwner, getActiveGpsOwner } from './gpsOwner';
export { getGpsSyncStatus } from './gpsSyncUpload';
export type { IngestAckResult } from './gpsSyncUpload';

export enum PollingResolution {
  HYPERSCALE = 'HYPERSCALE',
  BALANCED = 'BALANCED',
  POWER_SAVE = 'POWER_SAVE',
}

const RESOLUTION_CONFIG = {
  [PollingResolution.HYPERSCALE]: {
    distanceInterval: 2,
    deferredUpdatesInterval: 1000,
    accuracy: Location.Accuracy.BestForNavigation,
  },
  [PollingResolution.BALANCED]: {
    distanceInterval: 10,
    deferredUpdatesInterval: 5000,
    accuracy: Location.Accuracy.High,
  },
  [PollingResolution.POWER_SAVE]: {
    distanceInterval: 30,
    deferredUpdatesInterval: 15000,
    accuracy: Location.Accuracy.Balanced,
  },
};

export interface RecoveryResult {
  needsResumeUi: boolean;
  pendingBuffer: number;
  outboxCount: number;
  pendingSession: boolean;
  pendingFinalization: boolean;
}

function routePathHash(coords: [number, number][]): string {
  const payload = JSON.stringify(coords);
  let hash = 0;
  for (let i = 0; i < payload.length; i++) {
    hash = (hash << 5) - hash + payload.charCodeAt(i);
    hash |= 0;
  }
  return `h${Math.abs(hash)}`;
}

async function syncRoutePath(
  activityId: number,
  points: GpsPoint[],
  ctx: GpsDeliveryContext | null,
  existingRoute?: [number, number][] | null,
): Promise<void> {
  const incoming = buildRouteCoordinates(points);
  const merged = mergeRouteCoordinates(existingRoute, incoming);
  if (merged.length < 2) return;

  const pathHash = routePathHash(merged);
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    // Owner + session epoch are re-checked right before every request.
    if (!isGpsDeliveryContextCurrent(ctx)) return;
    try {
      await api.patch(mobileActivityPaths.sessionSyncPath(activityId), {
        route_path: merged,
        path_hash: pathHash,
      });
      return;
    } catch (err) {
      if (attempt >= MAX_RETRIES) {
        firebaseCapture(err, 'GPS_SYNC_PATH_FAILED');
        return;
      }
      if (!isGpsDeliveryContextCurrent(ctx)) return;
      await new Promise((r) => setTimeout(r, Math.min(2 ** attempt * 1_000, 30_000)));
    }
  }
}

async function finalizeActivity(
  activityId: number,
  distanceM: number,
  endTime: string | undefined,
  ctx: GpsDeliveryContext | null,
): Promise<boolean> {
  return finalizeActivityWithRetry(activityId, distanceM, MAX_RETRIES, {
    endTime,
    canProceed: () => isGpsDeliveryContextCurrent(ctx),
    postFinalize: (id, body) => api.post(mobileActivityPaths.sessionFinalize(id), body),
    capture: firebaseCapture,
  });
}

/**
 * A recorded STOP always wins. STOP persists its intent (ride id + end time)
 * first and flips the tracking flag second; a process death between the two
 * leaves "still tracking" next to a queued finalization. Whoever finds that
 * (restore, recovery, the location task) completes the stop instead of
 * resuming the ride or overwriting the first STOP time.
 */
function normalizeStopIntent(
  storage: NonNullable<ReturnType<typeof getGpsStorage>>,
): void {
  const state = loadTrackingState(storage);
  if (!state?.activityId || !(state.isTracking || state.isPaused)) return;
  if (!loadPendingFinalization(storage, state.activityId)) return;
  storage.set(
    GPS_STORAGE_KEYS.TRACKING_STATE,
    JSON.stringify({ ...state, isTracking: false, isPaused: false, pausedAtMs: null }),
  );
}

/**
 * Recording must not continue under an account that is no longer signed in (or
 * for a ride whose owner is unknown). The ride is paused durably, its points
 * stay in the store, and it waits for its owner to come back.
 */
function suspendRideNotOwnedBy(owner: number | null): void {
  const storage = getGpsStorage();
  if (!storage) return;
  const state = loadTrackingState(storage);
  if (!state?.activityId || !state.isTracking || state.isPaused) return;
  if (state.userId != null && state.userId === owner) return;
  storage.set(
    GPS_STORAGE_KEYS.TRACKING_STATE,
    JSON.stringify(pauseTrackingState(state, Date.now())),
  );
  void Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME).catch((error: unknown) => {
    // The durable pause above already fences the producer.
    firebaseCapture(error, 'GPS_LOCATION_SUSPEND_STOP_FAILED');
  });
}

subscribeActiveGpsOwner((owner) => suspendRideNotOwnedBy(owner));

export async function retryPendingSessionCreate(): Promise<number | null> {
  const storage = await initializeGpsStorage();
  if (!storage) return null;
  const owner = getActiveGpsOwner();
  if (owner == null) return null;
  const pending = loadPendingSession(storage, owner);
  if (!pending) return null;
  const ctx = captureGpsDeliveryContext();

  try {
    if (!isGpsDeliveryContextCurrent(ctx)) return null;
    const body: Record<string, unknown> = {
      type: pending.type,
      start_time: pending.start_time,
    };
    if (pending.event_id != null) body.event_id = pending.event_id;
    const res = await api.post<{ id: number }>(API_PATHS_FULL.activitiesSessions, body);
    const activityId = res.data?.id;
    if (activityId) {
      // Re-attribute ONLY points recorded under the temporary (id-less) session.
      // Leftovers of other rides keep their own activity_id. The buffer is
      // rewritten in one save BEFORE the pending record is cleared, so a process
      // death in between replays this idempotently instead of losing points.
      const buf = loadBuffer(storage);
      if (buf.some((p) => p.activity_id == null && p.user_id === owner)) {
        const updated = buf.map((p) =>
          p.activity_id == null && p.user_id === owner
            ? {
                ...p,
                activity_id: activityId,
                idempotency_key: `${activityId}:${p.timestamp}:${p.seq ?? 'na'}`,
              }
            : p,
        );
        saveBuffer(storage, updated);
      }
      clearPendingSession(storage, owner);
      // Only a ride that is waiting for its id may receive it; a stopped or
      // other ride's tracking state must not be re-pointed at this session.
      const state = loadTrackingState(storage);
      if (state && state.isTracking && state.activityId == null) {
        storage.set(
          GPS_STORAGE_KEYS.TRACKING_STATE,
          JSON.stringify({ ...state, activityId }),
        );
      }
      return activityId;
    }
  } catch (err) {
    savePendingSession(storage, {
      ...pending,
      attempts: pending.attempts + 1,
    });
    firebaseCapture(err, 'PENDING_SESSION_RETRY_FAILED');
  }
  return null;
}

/**
 * Finalize every queued ride whose points are fully delivered. Each record is
 * independent: a ride with undelivered points or a server refusal stays queued
 * (never dropped, never blocks the others). Returns true when the queue is empty.
 */
// Launch recovery, STOP and the manual retry all drain this queue. Run one
// drain at a time so none of them can finalize the same ride twice or act on
// a queue the previous drain is still editing.
let finalizationDrain: Promise<unknown> = Promise.resolve();

export function retryPendingFinalization(): Promise<boolean> {
  const run = finalizationDrain.then(drainPendingFinalizations, drainPendingFinalizations);
  finalizationDrain = run.catch(() => undefined);
  return run;
}

async function drainPendingFinalizations(): Promise<boolean> {
  const storage = await initializeGpsStorage();
  if (!storage) return false;

  normalizeStopIntent(storage);
  for (const pending of loadPendingFinalizations(storage)) {
    // Another account's (or an unowned legacy) ride is held, never finalized
    // or dropped by whoever is signed in.
    if (!isActiveGpsOwner(ownerOfFinalization(storage, pending))) continue;
    if (pendingPointCountForActivity(storage, pending.activity_id) > 0) {
      setRecoveryPending(storage, true);
      continue;
    }

    const finalizeCtx = captureGpsDeliveryContext();
    if (!finalizeCtx) continue;
    const finalized = await finalizeActivity(
      pending.activity_id,
      pending.distance_m,
      pending.end_time,
      finalizeCtx,
    );
    if (!finalized) {
      // Account changed while finalizing: nothing was confirmed, keep the record as is.
      if (!isGpsDeliveryContextCurrent(finalizeCtx)) continue;
      const current = loadPendingFinalization(storage, pending.activity_id);
      if (current) {
        savePendingFinalization(storage, { ...current, attempts: current.attempts + 1 });
      }
      setRecoveryPending(storage, true);
      continue;
    }

    removePendingFinalization(storage, pending.activity_id);
    clearPointSeq(storage, pending.activity_id);
    _filterStateByActivity.delete(pending.activity_id);
    const state = loadTrackingState(storage);
    if (state && !state.isTracking && state.activityId === pending.activity_id) {
      storage.set(
        GPS_STORAGE_KEYS.TRACKING_STATE,
        JSON.stringify({ ...state, activityId: null }),
      );
    }
  }
  return loadPendingFinalizations(storage).length === 0;
}

export async function recoverGpsDataOnLaunch(): Promise<RecoveryResult> {
  const storage = await initializeGpsStorage();
  const empty: RecoveryResult = {
    needsResumeUi: false,
    pendingBuffer: 0,
    outboxCount: 0,
    pendingSession: false,
    pendingFinalization: false,
  };
  if (!storage) return empty;

  ensureBufferSchema(storage);
  normalizeStopIntent(storage);
  await retryPendingSessionCreate();
  await processGpsOutbox();
  await uploadBufferSnapshot();
  await retryPendingFinalization();

  const buffer = loadBuffer(storage);
  const outbox = loadOutbox(storage);
  const state = loadTrackingState(storage);
  const owner = getActiveGpsOwner();
  // What THIS signed-in account still waits for; other accounts' data is held
  // (and keeps the device-level recovery flag raised) but is not theirs to see.
  const pendingSession = owner != null && loadPendingSession(storage, owner) != null;
  const pendingFinalization = loadPendingFinalizations(storage).some((e) =>
    isActiveGpsOwner(ownerOfFinalization(storage, e)),
  );

  const recoveryPending =
    loadPendingSessions(storage).length > 0 ||
    loadPendingFinalizations(storage).length > 0 ||
    buffer.length > 0 ||
    outbox.some((e) => e.state !== 'acked');
  const needsResumeUi =
    recoveryPending ||
    Boolean(state?.activityId && (state.isTracking || state.isPaused));

  // An ACTIVE/PAUSED ride is normal lifecycle state. Recovery means durable
  // work is actually pending, not merely that the Ride UI should be restored.
  setRecoveryPending(storage, recoveryPending);

  if (__DEV__ && (pendingPointCount(storage) > 0 || pendingFinalization)) {
    console.log(
      `[GPS] recovery: buffer=${buffer.length} outbox=${outbox.length} finalize=${pendingFinalization} resume=${needsResumeUi}`,
    );
  }

  return {
    needsResumeUi,
    // Counts are the signed-in account's own; other accounts' data is not theirs to see.
    pendingBuffer: buffer.filter((p) => owner != null && p.user_id === owner).length,
    outboxCount: outbox.filter(
      (e) => e.state !== 'acked' && owner != null && ownerOfOutboxEntry(e) === owner,
    ).length,
    pendingSession,
    pendingFinalization,
  };
}

export function isTrackingRecoveryPending(): boolean {
  const storage = getGpsStorage();
  if (!storage || !isRecoveryPending(storage)) return false;
  // The device-level flag is shared; the banner is about the signed-in account's work.
  return hasPendingWorkForOwner(storage, getActiveGpsOwner());
}

export function isRideTrackingActive(): boolean {
  const storage = getGpsStorage();
  if (!storage) return false;
  const state = loadTrackingState(storage);
  return Boolean(state?.isTracking && state.activityId);
}

/** Restart Expo location task after app kill if MMKV still marks an active ride. */
export async function resumeTrackingAfterRelaunch(
  owner: number | null = getActiveGpsOwner(),
): Promise<boolean> {
  const storage = await initializeGpsStorage();
  if (!storage) return false;
  normalizeStopIntent(storage);
  const state = loadTrackingState(storage);
  if (!state?.isTracking || state.isPaused || !state.activityId) return false;
  // Only the signed-in owner's ride is resumed; unknown owner: not resumed.
  if (owner == null || state.userId !== owner) return false;

  let started = false;
  try {
    started = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
  } catch {
    started = false;
  }

  let restarted = false;
  if (!started) {
    const resolution =
      (state.resolution as PollingResolution) ?? PollingResolution.BALANCED;
    const config = RESOLUTION_CONFIG[resolution];
    await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
      ...config,
      foregroundService: {
        notificationTitle: '4VELO — Tracking Active',
        notificationBody: `Your route is being recorded (${resolution.toLowerCase()})`,
        notificationColor: '#00FFFF',
      },
    });
    restarted = true;
  }

  startGpsBackgroundSync();

  if (isGpsBackgroundProofEnabled()) {
    let taskActive = false;
    try {
      taskActive = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
    } catch {
      taskActive = false;
    }
    logGpsBackgroundProof('RESUMED', {
      activityId: state.activityId,
      taskActive,
      restarted,
    });
  }

  return true;
}

export type RestoredRideTrackingState = 'active' | 'paused';

export async function restoreRideTrackingAfterRelaunch(
  owner: number | null = getActiveGpsOwner(),
): Promise<RestoredRideTrackingState | null> {
  const storage = await initializeGpsStorage();
  if (!storage) return null;

  normalizeStopIntent(storage);
  const state = loadTrackingState(storage);
  if (!state?.activityId) return null;
  // A ride belongs to the account that started it. For anyone else (or when
  // the owner is unknown) nothing is shown and nothing is resumed.
  if (owner == null || state.userId !== owner) return null;

  if (state.isPaused) {
    // Keep delivery of already-recorded points alive, but do not restart the GPS producer.
    startGpsBackgroundSync();
    return 'paused';
  }

  if (!state.isTracking) return null;
  return (await resumeTrackingAfterRelaunch(owner)) ? 'active' : null;
}

export function clearTrackingRecoveryPending(): void {
  const storage = getGpsStorage();
  if (storage) setRecoveryPending(storage, false);
}

export async function runManualGpsRecovery(): Promise<boolean> {
  if (!(await initializeGpsStorage())) return false;
  await retryPendingSessionCreate();
  await processGpsOutbox();
  await uploadBufferSnapshot();
  await retryPendingFinalization();

  const storage = getGpsStorage();
  if (!storage) return false;

  const stillPendingForMe = hasPendingWorkForOwner(storage, getActiveGpsOwner());
  const stillPendingAnywhere =
    loadPendingSessions(storage).length > 0 ||
    loadPendingFinalizations(storage).length > 0 ||
    loadBuffer(storage).length > 0 ||
    loadOutbox(storage).some((e) => e.state !== 'acked');

  // The shared flag drops only when nobody on this device waits for anything;
  // another account's pending data keeps its own banner alive.
  if (!stillPendingAnywhere) clearTrackingRecoveryPending();
  return !stillPendingForMe;
}

export { createSessionWithDurability } from './sessionDurability';
export { processGpsOutbox, uploadBufferSnapshot } from './gpsSyncUpload';

let _syncInterval: ReturnType<typeof setInterval> | null = null;
let _netInfoUnsubscribe: (() => void) | null = null;
let _appStateSubscription: { remove: () => void } | null = null;

function subscribeNetInfoReconnect(): void {
  if (_netInfoUnsubscribe) return;
  _netInfoUnsubscribe = NetInfo.addEventListener((state) => {
    if (state.isConnected && state.isInternetReachable !== false) {
      void flushGpsUploadQueues();
    }
  });
}

function unsubscribeNetInfoReconnect(): void {
  _netInfoUnsubscribe?.();
  _netInfoUnsubscribe = null;
}

function ensureAppStateNetInfoLifecycle(): void {
  if (_appStateSubscription) return;
  _appStateSubscription = AppState.addEventListener('change', (next: AppStateStatus) => {
    if (next === 'background' || next === 'inactive') {
      unsubscribeNetInfoReconnect();
    } else if (next === 'active') {
      subscribeNetInfoReconnect();
      void flushGpsUploadQueues();
    }
  });
}

export function startGpsBackgroundSync(): void {
  if (!_syncInterval) {
    _syncInterval = setInterval(() => {
      void flushGpsUploadQueues();
    }, BATCH_INTERVAL_MS);
  }
  subscribeNetInfoReconnect();
  ensureAppStateNetInfoLifecycle();
}

export function stopGpsBackgroundSync(): void {
  if (_syncInterval) {
    clearInterval(_syncInterval);
    _syncInterval = null;
  }
  unsubscribeNetInfoReconnect();
}

TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }) => {
  if (error) {
    firebaseCapture(error, 'BACKGROUND_LOCATION_TASK_ERROR');
    return;
  }

  const storage = await initializeGpsStorage();
  if (!storage) {
    firebaseCapture(new Error('Durable encrypted GPS storage unavailable'), 'GPS_STORAGE_UNAVAILABLE');
    return;
  }

  if (data) {
    const { locations } = data as { locations: Location.LocationObject[] };
    let state = loadTrackingState(storage);

    if (state?.activityId && loadPendingFinalization(storage, state.activityId)) {
      normalizeStopIntent(storage);
      return;
    }
    if (!state?.isTracking || state.isPaused) return;
    const activityId = state.activityId;
    if (activityId == null) return;

    ensureBufferSchema(storage);

    for (const loc of locations) {
      const currentStats = JSON.parse(
        storage.getString(GPS_STORAGE_KEYS.CURRENT_STATS) ||
          '{"distanceM":0,"elevationGainM":0,"gpsActiveTimeS":0}',
      );

      let distanceIncrement = 0;
      if (state.lastCoord) {
        distanceIncrement = calculateDistance(state.lastCoord, [
          loc.coords.longitude,
          loc.coords.latitude,
        ]);
      }

      let elevationIncrement = 0;
      if (
        state.lastAltitude !== null &&
        loc.coords.altitude !== null &&
        loc.coords.altitude > state.lastAltitude
      ) {
        elevationIncrement = loc.coords.altitude - state.lastAltitude;
      }

      const filterState = loadFilterState(storage, activityId);
      const prevAcceptedTs = filterState.lastAccepted?.timestamp ?? 0;
      const resumeSegmentBreak = Boolean(state.resumeSegmentBreakPending);
      const seq = peekNextPointSeq(storage, activityId);
      const candidate = buildGpsPoint(
        {
          device_id: state.deviceId,
          user_id: state.userId,
          activity_id: activityId,
          lat: loc.coords.latitude,
          lon: loc.coords.longitude,
          altitude_m: loc.coords.altitude ?? 0,
          speed_ms: loc.coords.speed ?? 0,
          accuracy_m: loc.coords.accuracy ?? 5,
          timestamp: loc.timestamp / 1000,
        },
        seq,
      );
      if (!acceptGpsPoint(candidate, filterState)) {
        persistFilterStates(storage);
        continue;
      }
      persistFilterStates(storage);

      const gpsActiveTimeS =
        (currentStats.gpsActiveTimeS ?? 0) +
        (prevAcceptedTs > 0
          ? Math.max(0, candidate.timestamp - prevAcceptedTs)
          : 0);

      const newStats = {
        distanceM: currentStats.distanceM + (distanceIncrement > 2 ? distanceIncrement : 0),
        elevationGainM: currentStats.elevationGainM + elevationIncrement,
        speedMs: loc.coords.speed ?? 0,
        paceSecPerKm:
          (loc.coords.speed ?? 0) > 0.5 ? 1000 / (loc.coords.speed ?? 0) : 0,
        batteryPct: 1.0,
        pendingPoints: 0,
        gpsActiveTimeS,
      };

      appendToBuffer(storage, {
        ...candidate,
        segment_break: resumeSegmentBreak || filterState.segmentBreak || undefined,
      });
      commitPointSeq(storage, activityId, seq);

      state = {
        ...state,
        lastCoord: [loc.coords.longitude, loc.coords.latitude],
        lastAltitude: loc.coords.altitude,
        resumeSegmentBreakPending: false,
      };
      storage.set(GPS_STORAGE_KEYS.CURRENT_STATS, JSON.stringify(newStats));
      storage.set(GPS_STORAGE_KEYS.TRACKING_STATE, JSON.stringify(state));

      logGpsBackgroundProof('POINT_ACCEPTED', {
        activityId,
        seq,
        pendingPoints: pendingPointCount(storage),
      });
    }
  }
});

function calculateDistance(p1: [number, number], p2: [number, number]): number {
  const R = 6371e3;
  const dLat = ((p2[1] - p1[1]) * Math.PI) / 180;
  const dLon = ((p2[0] - p1[0]) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((p1[1] * Math.PI) / 180) *
      Math.cos((p2[1] * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export type { GpsPoint, TrackingStats } from './gpsSyncStorage';

export class GpsSyncManager {
  private _deviceId: string;
  private _userId: number | null;
  private _statsCheckTimer: ReturnType<typeof setInterval> | null = null;
  private _onUpdate: ((stats: TrackingStats) => void) | null = null;

  constructor(deviceId: string, userId: number | null = null) {
    this._deviceId = deviceId;
    this._userId = userId;
  }

  setUserId(userId: number | null): void {
    this._userId = userId;
  }

  setUpdateCallback(cb: (stats: TrackingStats) => void): void {
    this._onUpdate = cb;
    this._emitStats();
  }

  startStatsUpdates(): void {
    if (!this._statsCheckTimer) {
      this._statsCheckTimer = setInterval(() => this._emitStats(), 2000);
      // Node/Jest timers expose unref(); React Native timers do not. Avoid a
      // test/runtime-tool process being kept alive solely by the UI heartbeat.
      const timer = this._statsCheckTimer as unknown as { unref?: () => void };
      timer.unref?.();
    }
    this._emitStats();
  }

  private _emitStats(): void {
    if (!this._onUpdate) return;
    const storage = getGpsStorage();
    if (!storage) return;

    const currentStats = JSON.parse(
      storage.getString(GPS_STORAGE_KEYS.CURRENT_STATS) ||
        '{"distanceM":0,"elevationGainM":0,"speedMs":0,"paceSecPerKm":0}',
    );
    const tracking = loadTrackingState(storage);
    // The ride in the single tracking slot may belong to another account (or to
    // nobody known): its distance and position are not the signed-in rider's.
    const foreignRide = Boolean(tracking?.activityId) && !isActiveGpsOwner(tracking?.userId);
    const wallStartRaw = storage.getString('ride_wall_start_ms');
    const wallStartMs = wallStartRaw ? parseInt(wallStartRaw, 10) : null;
    const rideWallClockS = foreignRide
      ? 0
      : rideElapsedSeconds(tracking, wallStartMs, Date.now());

    this._onUpdate({
      ...(foreignRide
        ? { distanceM: 0, elevationGainM: 0, speedMs: 0, paceSecPerKm: 0 }
        : currentStats),
      pendingPoints: pendingPointCountForOwner(storage, getActiveGpsOwner()),
      ingestPaused: isGlobalIngestPaused(),
      lastAckAt: getLastAckAt(),
      rideWallClockS,
      gpsActiveTimeS: foreignRide ? undefined : currentStats.gpsActiveTimeS,
      lastCoord: foreignRide ? null : (tracking?.lastCoord ?? null),
      headingDeg: null,
    });
  }

  private async _closeUnstartedActivity(
    storage: NonNullable<ReturnType<typeof getGpsStorage>>,
    activityId: number,
  ): Promise<void> {
    storage.set(
      GPS_STORAGE_KEYS.TRACKING_STATE,
      JSON.stringify({
        isTracking: false,
        isPaused: false,
        pausedAtMs: null,
        activityId,
        deviceId: this._deviceId,
        userId: this._userId,
        lastCoord: null,
        lastAltitude: null,
      } satisfies TrackingState),
    );
    savePendingFinalization(storage, {
      activity_id: activityId,
      distance_m: 0,
      attempts: 0,
      owner_user_id: this._userId,
    });
    setRecoveryPending(storage, true);
    await retryPendingFinalization();
  }

  async startTracking(
    activityId: number,
    resolution: PollingResolution = PollingResolution.BALANCED,
  ): Promise<void> {
    const storage = await initializeGpsStorage();
    if (!storage) {
      throw new Error('Durable encrypted GPS storage unavailable');
    }

    // Done before anything can fail (permissions, native start): both failure
    // paths overwrite the single tracking slot.
    // The tracking state and stats are single slots. A ride that was never
    // stopped (paused, or suspended when its account signed out) must not vanish
    // when another ride starts: record it as stopped, at the moment recording
    // ceased, so it is finalized for its own owner later.
    const unstopped = loadTrackingState(storage);
    if (
      unstopped?.activityId &&
      unstopped.activityId !== activityId &&
      (unstopped.isTracking || unstopped.isPaused) &&
      !loadPendingFinalization(storage, unstopped.activityId)
    ) {
      savePendingFinalization(storage, {
        activity_id: unstopped.activityId,
        distance_m: this._currentDistanceM(storage),
        attempts: 0,
        end_time: new Date(unstopped.pausedAtMs ?? Date.now()).toISOString(),
        owner_user_id: unstopped.userId ?? null,
      });
      setRecoveryPending(storage, true);
    }

    const { status: foregroundStatus } = await Location.requestForegroundPermissionsAsync();
    if (foregroundStatus !== 'granted') {
      await this._closeUnstartedActivity(storage, activityId);
      throw new Error('Foreground location permission not granted');
    }

    const { status: backgroundStatus } = await Location.requestBackgroundPermissionsAsync();
    if (backgroundStatus !== 'granted') {
      await this._closeUnstartedActivity(storage, activityId);
      throw new Error('Background location permission not granted');
    }

    storage.set(
      GPS_STORAGE_KEYS.TRACKING_STATE,
      JSON.stringify({
        isTracking: true,
        isPaused: false,
        pausedAtMs: null,
        accumulatedPausedMs: 0,
        resumeSegmentBreakPending: false,
        activityId,
        deviceId: this._deviceId,
        userId: this._userId,
        lastCoord: null,
        lastAltitude: null,
        resolution,
      } satisfies TrackingState),
    );

    storage.set(
      GPS_STORAGE_KEYS.CURRENT_STATS,
      JSON.stringify({
        distanceM: 0,
        elevationGainM: 0,
        speedMs: 0,
        paceSecPerKm: 0,
      }),
    );
    // Earlier rides' finalization records and undelivered points are durable
    // work owned by retryPendingFinalization; starting a ride never discards them.
    setRecoveryPending(
      storage,
      loadPendingFinalizations(storage).length > 0 || pendingPointCount(storage) > 0,
    );
    storage.set('ride_wall_start_ms', String(Date.now()));

    const config = RESOLUTION_CONFIG[resolution];
    try {
      await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
        ...config,
        foregroundService: {
          notificationTitle: '4VELO — Tracking Active',
          notificationBody: `Your route is being recorded (${resolution.toLowerCase()})`,
          notificationColor: '#00FFFF',
        },
      });
    } catch (error) {
      await this._closeUnstartedActivity(storage, activityId);
      throw error;
    }

    if (isGpsBackgroundProofEnabled()) {
      let taskActive = false;
      try {
        taskActive = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
      } catch {
        taskActive = false;
      }
      logGpsBackgroundProof('STARTED', {
        activityId,
        taskActive,
        resolution,
      });
    }

    startGpsBackgroundSync();
    this.startStatsUpdates();
  }

  async setResolution(resolution: PollingResolution): Promise<void> {
    const storage = await initializeGpsStorage();
    if (!storage) return;
    const state = loadTrackingState(storage);
    if (!state?.isTracking) return;

    storage.set(
      GPS_STORAGE_KEYS.TRACKING_STATE,
      JSON.stringify({ ...state, resolution }),
    );

    const config = RESOLUTION_CONFIG[resolution];
    await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
      ...config,
      foregroundService: {
        notificationTitle: '4VELO — Tracking Active',
        notificationBody: `Your route is being recorded (${resolution.toLowerCase()})`,
        notificationColor: '#00FFFF',
      },
    });
  }

  async pauseTracking(): Promise<boolean> {
    const storage = await initializeGpsStorage();
    if (!storage) {
      throw new Error('Durable encrypted GPS storage unavailable while pausing ride');
    }

    const state = loadTrackingState(storage);
    if (!state?.activityId) return false;
    // Only the account that started the ride may pause it.
    if (!isActiveGpsOwner(state.userId)) return false;
    if (state.isPaused) {
      this._emitStats();
      return true;
    }
    if (!state.isTracking) return false;

    const pausedState = pauseTrackingState(state, Date.now());

    // Persist PAUSED before touching the native producer. A late TaskManager
    // callback will observe isTracking=false/isPaused=true and cannot append.
    storage.set(GPS_STORAGE_KEYS.TRACKING_STATE, JSON.stringify(pausedState));

    const currentStats = JSON.parse(
      storage.getString(GPS_STORAGE_KEYS.CURRENT_STATS) ||
        '{"distanceM":0,"elevationGainM":0,"speedMs":0,"paceSecPerKm":0}',
    );
    storage.set(
      GPS_STORAGE_KEYS.CURRENT_STATS,
      JSON.stringify({ ...currentStats, speedMs: 0, paceSecPerKm: 0 }),
    );

    try {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
    } catch (error) {
      // Logical producer fencing is already durable above; native cleanup can
      // fail without allowing new points into the ride.
      firebaseCapture(error, 'GPS_LOCATION_PAUSE_STOP_FAILED');
    }

    this._emitStats();
    return true;
  }

  async resumeTracking(): Promise<boolean> {
    const storage = await initializeGpsStorage();
    if (!storage) {
      throw new Error('Durable encrypted GPS storage unavailable while resuming ride');
    }

    const state = loadTrackingState(storage);
    if (!state?.activityId) return false;
    // Only the account that started the ride may resume it.
    if (!isActiveGpsOwner(state.userId)) return false;
    if (state.isTracking && !state.isPaused) {
      this._emitStats();
      return true;
    }
    if (!state.isPaused) return false;

    const activityId = state.activityId;
    const now = Date.now();
    const pauseStarted = state.pausedAtMs ?? now;
    const resolution =
      (state.resolution as PollingResolution) ?? PollingResolution.BALANCED;

    // Reset local point comparison so the pause interval is excluded from
    // gpsActiveTime and the first resumed point cannot create a distance jump.
    _filterStateByActivity.set(activityId, createGpsFilterState());
    persistFilterStates(storage);

    const activeState: TrackingState = {
      ...resumeTrackingState(state, now),
      resolution,
    };
    storage.set(GPS_STORAGE_KEYS.TRACKING_STATE, JSON.stringify(activeState));

    try {
      let started = false;
      try {
        started = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
      } catch {
        started = false;
      }

      if (!started) {
        const config = RESOLUTION_CONFIG[resolution];
        await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
          ...config,
          foregroundService: {
            notificationTitle: '4VELO — Tracking Active',
            notificationBody: `Your route is being recorded (${resolution.toLowerCase()})`,
            notificationColor: '#00FFFF',
          },
        });
      }
    } catch (error) {
      storage.set(
        GPS_STORAGE_KEYS.TRACKING_STATE,
        JSON.stringify({
          ...state,
          isTracking: false,
          isPaused: true,
          pausedAtMs: pauseStarted,
        } satisfies TrackingState),
      );
      firebaseCapture(error, 'GPS_LOCATION_RESUME_FAILED');
      throw error;
    }

    startGpsBackgroundSync();
    this._emitStats();
    return true;
  }

  private _currentDistanceM(storage: NonNullable<ReturnType<typeof getGpsStorage>>): number {
    try {
      const stats = JSON.parse(
        storage.getString(GPS_STORAGE_KEYS.CURRENT_STATS) || '{"distanceM":0}',
      ) as { distanceM?: number };
      return stats.distanceM ?? 0;
    } catch {
      return 0;
    }
  }

  async stopTracking(): Promise<{ finalized: boolean; pendingUpload: number }> {
    // Persist the stop intent (ride id + end time) BEFORE the first await: GPS
    // stopping, the route PATCH and uploads can each take long enough for the
    // process to be killed, and recovery must still be able to finalize.
    const earlyStorage = getGpsStorage();
    const stopRequestedAt = new Date().toISOString();
    if (earlyStorage) {
      const live = loadTrackingState(earlyStorage);
      // Another account's ride (or one with no known owner) is not this
      // rider's to stop: it stays exactly as it is, for its owner.
      if (live?.activityId && !isActiveGpsOwner(live.userId)) {
        return { finalized: false, pendingUpload: 0 };
      }
      if (live?.activityId) {
        // The first recorded STOP is authoritative: a repeated STOP (after a
        // restart that found the intent) never moves the end time.
        const firstStop = loadPendingFinalization(earlyStorage, live.activityId);
        savePendingFinalization(earlyStorage, {
          activity_id: live.activityId,
          distance_m: this._currentDistanceM(earlyStorage),
          attempts: 0,
          end_time: firstStop?.end_time ?? stopRequestedAt,
          owner_user_id: firstStop?.owner_user_id ?? live.userId ?? this._userId,
        });
        earlyStorage.set(
          GPS_STORAGE_KEYS.TRACKING_STATE,
          JSON.stringify({ ...live, isTracking: false, isPaused: false, pausedAtMs: null }),
        );
      }
    }

    stopGpsBackgroundSync();
    if (this._statsCheckTimer) {
      clearInterval(this._statsCheckTimer);
      this._statsCheckTimer = null;
    }

    const storage = earlyStorage ?? (await initializeGpsStorage());
    if (!storage) {
      throw new Error('Durable encrypted GPS storage unavailable while stopping ride');
    }

    const state = loadTrackingState(storage);
    const activityId = state?.activityId ?? null;
    const stoppedState: TrackingState = {
      ...(state ?? {
        deviceId: this._deviceId,
        userId: this._userId,
        lastCoord: null,
        lastAltitude: null,
      }),
      isTracking: false,
      isPaused: false,
      pausedAtMs: null,
      activityId,
    };

    // Quiesce the producer before taking the final buffer snapshot. The state
    // flag is persisted first so an already-running TaskManager callback sees
    // the ride as stopped even if stopping the native location service awaits.
    storage.set(GPS_STORAGE_KEYS.TRACKING_STATE, JSON.stringify(stoppedState));
    try {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
    } catch (error) {
      firebaseCapture(error, 'GPS_LOCATION_STOP_FAILED');
    }

    const stopBufferSnapshot = loadBuffer(storage);
    // The buffer is shared by every ride/account on the device: only this
    // ride's points may leave through its route PATCH or local snapshot.
    const ownRideSnapshot = stopBufferSnapshot.filter(
      (p) => p.activity_id === activityId && (p.user_id ?? null) === (stoppedState.userId ?? null),
    );
    if (activityId && ownRideSnapshot.length >= 2) {
      await saveLocalRideSnapshot(activityId, ownRideSnapshot);
    }
    if (activityId && ownRideSnapshot.length > 0) {
      // Route PATCH goes out only under the ride owner's own signed-in session.
      const patchCtx = captureGpsDeliveryContext();
      if (patchCtx && patchCtx.owner === stoppedState.userId) {
        await syncRoutePath(activityId, ownRideSnapshot, patchCtx);
      }
    }

    await processGpsOutbox();
    await uploadBufferSnapshot();

    // Decide on THIS ride's undelivered points; other rides' leftovers must
    // neither block nor be counted as this ride's.
    const pendingUpload =
      activityId != null ? pendingPointCountForActivity(storage, activityId) : pendingPointCount(storage);
    const stats = JSON.parse(
      storage.getString(GPS_STORAGE_KEYS.CURRENT_STATS) || '{"distanceM":0}',
    ) as { distanceM?: number };

    let finalized = false;
    if (activityId) {
      // Final distance (the producer is quiesced now); keep the recorded stop instant.
      const intent = loadPendingFinalization(storage, activityId);
      savePendingFinalization(storage, {
        activity_id: activityId,
        distance_m: stats.distanceM ?? 0,
        attempts: 0,
        end_time: intent?.end_time ?? stopRequestedAt,
        owner_user_id: intent?.owner_user_id ?? stoppedState.userId ?? this._userId,
      });

      if (pendingUpload === 0) {
        await retryPendingFinalization();
        finalized = loadPendingFinalization(storage, activityId) == null;
      } else {
        setRecoveryPending(storage, true);
      }
    }

    const thisRideQueued = activityId != null && loadPendingFinalization(storage, activityId) != null;
    const anyFinalizationPending = loadPendingFinalizations(storage).length > 0;
    const latestState = loadTrackingState(storage) ?? stoppedState;
    storage.set(
      GPS_STORAGE_KEYS.TRACKING_STATE,
      JSON.stringify({
        ...latestState,
        isTracking: false,
        isPaused: false,
        pausedAtMs: null,
        activityId: pendingUpload > 0 || thisRideQueued ? activityId : null,
      }),
    );

    setRecoveryPending(
      storage,
      pendingPointCount(storage) > 0 || anyFinalizationPending,
    );
    return { finalized, pendingUpload };
  }
}
