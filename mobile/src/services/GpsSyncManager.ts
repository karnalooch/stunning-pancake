/**
 * GPS Sync Manager — SPORT Mobile App (v2.2 Data Resilience)
 * Expo Location + Task Manager with MMKV buffer; upload logic in gpsSyncUpload.ts.
 */

import { AppState, Platform, type AppStateStatus } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { API_PATHS_FULL, mobileActivityPaths } from '@4velo/api-client';
import { useI18n } from '../i18n/useI18n';
import { api } from './apiClient';
import { errorName } from './appError';
import { firebaseCapture } from './FirebaseService';
import {
  acceptGpsPoint,
  createGpsFilterState,
  evaluateGpsPoint,
  gpsFilterStateAfterPause,
  gpsFilterStateForHeld,
  DEFAULT_GPS_FILTER_PROFILE,
  isRecordingGap,
  isTooFast,
  movedBeyondError,
  timeForPoint,
  type PointDelivery,
  type GpsFilterState,
} from './gpsQualityFilter';
import { countFromFirst, countFromStartFix, rideDistanceM } from './rideStartFix';
import { closeStop, isStop, openStopS } from './rideStops';
import {
  appendToBuffer,
  buildGpsPoint,
  buildRouteCoordinates,
  clearPendingSession,
  clearPointSeq,
  ensureBufferSchema,
  findSamePendingSession,
  GPS_STORAGE_KEYS,
  GpsPoint,
  loadBuffer,
  loadCurrentStats,
  loadOutbox,
  loadPendingFinalization,
  loadPendingFinalizations,
  readStopFinalization,
  loadPendingSession,
  loadPendingSessions,
  ownerOfFinalization,
  ownerOfOutboxEntry,
  loadTrackingState,
  readTrackingStateForStart,
  matchesStartSlot,
  type PendingSessionPayload,
  mergeRouteCoordinates,
  pauseTrackingState,
  saveBuffer,
  resumeTrackingState,
  rideElapsedSeconds,
  commitPointSeq,
  firstPointSeqOfProcess,
  hasNoPoints,
  peekNextPointSeq,
  renumberAfterLoss,
  parseJson,
  peekPendingFinalizations,
  pendingPointCount,
  pendingPointCountForActivity,
  pendingPointCountForOwner,
  readClock,
  type ClockReading,
  removePendingFinalization,
  savePendingFinalization,
  savePendingSession,
  sessionStartBody,
  setRecoveryPending,
  TrackingState,
  type CountedPoint,
  type GpsStorageAdapter,
  type HeldPosition,
  type OutboxEntry,
  type PendingFinalizationPayload,
  type StoredStats,
  type TrackingStats,
} from './gpsSyncStorage';
import { initializeGpsStorage } from './gpsEncryptedStorage';
import {
  captureGpsDeliveryContext,
  getActiveGpsOwner,
  getGpsSessionEpoch,
  gpsOwnerAllowsRecording,
  getGpsRecordingEpoch,
  isActiveGpsOwner,
  isGpsDeliveryContextCurrent,
  subscribeActiveGpsOwner,
  type GpsDeliveryContext,
  type GpsOwnerChange,
} from './gpsOwner';
import { saveLocalRideSnapshot } from './gpsLocalExport';
import { finalizeActivityWithRetry } from './gpsFinalization';
import {
  flushGpsUploadQueues,
  getGpsStorage,
  getGpsSyncStatus,
  getLastAckAt,
  isGlobalIngestPaused,
  isGpsUploadInFlight,
  MAX_RETRIES,
  processGpsOutbox,
  uploadBufferSnapshot,
} from './gpsSyncUpload';
import {
  currentSpeedMs,
  gpsNow,
  hasGpsSignal,
  noteRecordedPosition,
  resetGpsSignal,
} from './gpsSignal';
import { anchorRideClock, noteOpenRideTime, noteRideTime, pressNow, type Press, rideEnd, rideNowMs } from './rideClock';
import { countElevation, ELEVATION, knownAltitude } from './rideElevation';
import { hasRideDoubt, noteRideDoubt, noteRideIncomplete, saveRideGap, settleRideDoubts } from './rideGaps';
import {
  ensureServerId,
  forgetUnstartedLocalRide,
  isLocalRideId,
  localRideOf,
  isRegisteredInThisRun,
  localRideRows,
  markLocalRideFinished,
  resetRefusedLocalRides,
} from './rideIds';
import { positionWatcher, type RecordingRide } from './recordedPositions';
import { isRideActionRunning } from './rideActions';
import { asRideRequest, rideRequest, type RideRequest } from './rideRequests';
import { LocationPermissionError, requireRideLocationPermissions } from './locationPermission';
import {
  clearRideNumbers,
  noteDeliverySaved,
  putBackDelivery,
  showRideNumbers,
  takeWaitingDelivery,
  WaitingUnreadableError,
  watchRideSaving,
} from './rideNotification';
import { cancelRideDelivery, scheduleRideDelivery } from './rideDeliveryWork';
import { isRefreshAnswerLost, noteServerWait, serverWaitLeftMs } from './serverWait';
import { waitOnScreen } from './waitOnScreen';
import { settleUnrecordedIntent } from './sessionDurability';
import { monotonicNowMs, readMonotonic } from './monotonicClock';
import { releaseIfDue } from '../map/mapCrashGuard';
import { startSessionRetry } from '../bootstrap/sessionRetry';
import {
  isGpsBackgroundProofEnabled,
  logGpsBackgroundProof,
} from './gpsBackgroundProofLogging';

const BATCH_INTERVAL_MS = 30_000;
/** With the screen off; the points are safe on the phone and this spares the battery. */
const HIDDEN_BATCH_INTERVAL_MS = 2 * 60_000;
/** The summary shows what is in the phone: after STOP it waits for the sending this long at most (#658). */
const STOP_SENDING_WAIT_MS = 1_500;
/** A point of the running ride waits for the next batch; after three it is late. */
const DELIVERY_OVERDUE_MS = 3 * BATCH_INTERVAL_MS;
/** Delivery after STOP backs off to this; coverage or opening the app asks sooner. */
const DELIVERY_RETRY_MAX_GAP_MS = 5 * 60_000;
const DELIVERY_RETRY_MAX_WAIT_MS = 60 * 60_000;
export const LOCATION_TASK_NAME = 'BACKGROUND_LOCATION_TASK';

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

export {
  setActiveGpsOwner,
  setOfflineGpsOwner,
  getActiveGpsOwner,
  lockGpsOwner,
} from './gpsOwner';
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

/**
 * The server's number of a ride numbered only on the phone so far (#788); the ride is created on
 * the server on the way. Null: not now (no answer, another account), the caller keeps what it has.
 */
async function resolveServerId(activityId: number, ctx: GpsDeliveryContext | null): Promise<number | null> {
  if (!isLocalRideId(activityId)) return activityId;
  const storage = getGpsStorage();
  if (!storage || !isGpsDeliveryContextCurrent(ctx) || serverWaitLeftMs() > 0) return null;
  const serverId = await ensureServerId(storage, activityId, ctx?.owner ?? null);
  return serverId != null && isGpsDeliveryContextCurrent(ctx) ? serverId : null;
}

async function syncRoutePath(
  localActivityId: number,
  points: GpsPoint[],
  ctx: GpsDeliveryContext | null,
  existingRoute?: [number, number][] | null,
): Promise<void> {
  const incoming = buildRouteCoordinates(points);
  const merged = mergeRouteCoordinates(existingRoute, incoming);
  if (merged.length < 2) return;
  // The server builds the route from the points after the ride ends: without its number the
  // route is left to that.
  const activityId = await resolveServerId(localActivityId, ctx);
  if (activityId == null) return;

  const pathHash = routePathHash(merged);
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    // Owner + session epoch are re-checked right before every request.
    if (!isGpsDeliveryContextCurrent(ctx) || serverWaitLeftMs() > 0) return;
    try {
      await asRideRequest(() =>
        api.patch(mobileActivityPaths.sessionSyncPath(activityId), {
          route_path: merged,
          path_hash: pathHash,
        }),
      );
      return;
    } catch (err) {
      noteServerWait(err);
      if (attempt >= MAX_RETRIES) {
        firebaseCapture(err, 'GPS_SYNC_PATH_FAILED');
        return;
      }
      if (!isGpsDeliveryContextCurrent(ctx) || serverWaitLeftMs() > 0) return;
      if (!(await waitOnScreen(Math.min(2 ** attempt * 1_000, 30_000)))) return;
    }
  }
}

async function finalizeActivity(
  activityId: number,
  distanceM: number,
  endTime: string | undefined,
  recorded: PendingFinalizationPayload,
  hasNoPoints: () => boolean,
  ctx: GpsDeliveryContext | null,
  maxRetries: number,
  /** The caller ends it, after it has stored the result. */
  request: RideRequest,
): Promise<boolean> {
  return finalizeActivityWithRetry(activityId, distanceM, maxRetries, {
    endTime,
    rideSeconds: recorded.ride_seconds,
    elevationGainM: recorded.elevation_gain_m,
    hasNoPoints,
    canProceed: () => isGpsDeliveryContextCurrent(ctx) && serverWaitLeftMs() === 0,
    onWait: request.done,
    postFinalize: async (id, body) => {
      try {
        request.begin();
        const serverId = await resolveServerId(id, ctx);
        if (serverId == null) throw new Error('The ride has no number on the server yet');
        return await api.post(mobileActivityPaths.sessionFinalize(serverId), body);
      } catch (error) {
        noteServerWait(error);
        throw error;
      }
    },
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
  if (!state?.activityId) return;
  const pending = verifiedFinalization(storage, state, _stop ?? storedStop(storage));
  if (!isOpen(state) || !pending) return;
  storage.set(
    GPS_STORAGE_KEYS.TRACKING_STATE,
    JSON.stringify({ ...state, isTracking: false, isPaused: false, pausedAtMs: null, pausedWallMs: null }),
  );
}

/*
 * One rule for everything below that awaits: tracking_state, current_stats and
 * the native GPS producer are single slots shared by every ride and account on
 * the device. Code that awaited may touch them only after checking again that
 * the slot still holds the ride it was working on (activityId), and may start
 * something new only in the session (epoch) it was started in. Queue records
 * carry their own ride and owner and are safe to write at any time.
 */

/**
 * A known account boundary can forbid native sampling even when the shared
 * tracking slot is unreadable. Keep that shutdown in flight (or retryable)
 * until Android confirms it, and do not race a new producer against it.
 */
let _ownerStopRequired = false;
let _ownerStopInFlight: Promise<boolean> | null = null;
let _nativeStartInFlight: Promise<void> | null = null;

function stopProducerForOwnerBoundary(): Promise<boolean> {
  if (_ownerStopInFlight) return _ownerStopInFlight;
  _ownerStopRequired = true;
  const oldStart = _nativeStartInFlight;
  const stopping = (async () => {
    clearRideNumbers();
    const stopNative = async () => {
      try {
        await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
        return true;
      } catch (error) {
        firebaseCapture(error, 'GPS_LOCATION_SUSPEND_STOP_FAILED');
        // A stop can also reject because the task is already absent. Verify;
        // an unreadable/registered task leaves the fence set for a retry.
        try { return !(await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME)); }
        catch { return false; }
      }
    };
    let stopped = await stopNative();
    // A native START issued for the old owner can finish after the first
    // shutdown. Wait for that exact command, then stop once more, before a
    // new owner is allowed to issue another START.
    if (oldStart) {
      await oldStart.catch(() => undefined);
      stopped = await stopNative();
    }
    if (!stopped) return false;
    _ownerStopRequired = false;
    // Keep the durable note while the slot is unreadable or still recording.
    // Once native shutdown is confirmed AND the old slot is durably paused or
    // ended, it can be removed. No later START can race this synchronous check.
    try {
      const storage = getGpsStorage();
      if (storage && _ownerRecordingBoundary?.explicitLoss) {
        const state = readTrackingStateForStart(storage);
        if (!state?.activityId || !state.isTracking || state.isPaused) {
          storage.delete(GPS_STORAGE_KEYS.OWNER_RECORDING_BOUNDARY);
          _ownerRecordingBoundary = null;
        }
      }
    } catch { /* leave the durable boundary for the next readable callback */ }
    return true;
  })();
  _ownerStopInFlight = stopping;
  const release = () => { if (_ownerStopInFlight === stopping) _ownerStopInFlight = null; };
  void stopping.then(release, release);
  return stopping;
}

/** Is this very ride being recorded right now? */
function isRecordingRide(storage: GpsStorageAdapter, activityId: number): boolean {
  const state = loadTrackingState(storage);
  return Boolean(state?.isTracking && !state.isPaused && state.activityId === activityId && ownerMayRecord(storage, state));
}

/**
 * Stop the native producer, unless the slot holds a ride that is recording. One
 * with a recorded STOP is not, even if its tracking flag could not be cleared.
 */
async function stopProducerIfIdle(storage: GpsStorageAdapter, errorCode: string): Promise<void> {
  if (_ownerStopRequired) {
    await stopProducerForOwnerBoundary();
    return;
  }
  const state = loadTrackingState(storage);
  if (
    state?.activityId &&
    state.isTracking &&
    !state.isPaused &&
    ownerMayRecord(storage, state) &&
    !verifiedFinalization(storage, state, _stop ?? storedStop(storage))
  ) {
    return;
  }
  clearRideNumbers();
  try {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
  } catch (error) {
    // The persisted state already fences the producer.
    firebaseCapture(error, errorCode);
  }
}

/**
 * Start the native producer for one ride. Returns false, with the producer
 * stopped again, when the ride was stopped or suspended while this waited.
 */
async function startProducerForRide(
  storage: GpsStorageAdapter,
  activityId: number,
  resolution: PollingResolution,
  alreadyRegistered = false,
): Promise<boolean> {
  if (_ownerStopRequired && !(await stopProducerForOwnerBoundary())) return false;
  if (!isRecordingRide(storage, activityId)) return false;
  const initial = loadTrackingState(storage)!;
  const ride = rideKey(storage, initial);
  const leg = legOfState(initial);
  const owner = initial.userId;
  if (!alreadyRegistered) {
    // Not when a running task is only ordered again (the account was confirmed, the screens
    // were made anew): that would call a dead recording healthy (#912).
    resetGpsSignal();
    _taskStartedHere = true;
  }
  // From here on Android itself watches that positions get stored (#973).
  const recorded = loadTrackingState(storage);
  watchRideSaving(recorded?.recordingSince?.wallMs, rideKey(storage, recorded));
  const notification = useI18n.getState().t.rideNotification;
  const starting = Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
    ...RESOLUTION_CONFIG[resolution],
    foregroundService: {
      notificationTitle: notification.title,
      notificationBody: notification.body,
      notificationColor: '#00FFFF',
    },
  });
  _nativeStartInFlight = starting;
  try { await starting; } finally {
    if (_nativeStartInFlight === starting) _nativeStartInFlight = null;
  }
  if (_ownerStopRequired) {
    await stopProducerForOwnerBoundary();
    return false;
  }
  const current = loadTrackingState(storage);
  if (isRecordingRide(storage, activityId) && current?.userId === owner &&
      rideKey(storage, current) === ride && legOfState(current) === leg) return true;
  await stopProducerIfIdle(storage, 'GPS_LOCATION_LATE_START_STOP_FAILED');
  return false;
}

/**
 * The recording did not begin, and the store says so already. Nothing may go on as if it had: neither
 * a producer the phone registered before it failed, nor the watching of the saving (#973).
 */
async function undoFailedStart(storage: GpsStorageAdapter): Promise<void> {
  // Another start came first and works.
  if (recordingRide()) return;
  clearRideNumbers();
  let registered = false;
  try {
    registered = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
  } catch {
    registered = false;
  }
  if (registered) await stopProducerIfIdle(storage, 'GPS_LOCATION_LATE_START_STOP_FAILED');
}

/** An account boundary survives failure of the tracking-state read/write and a process restart. */
type OwnerRecordingBoundary = { allowedOwner: number | null; wallMs: number; explicitLoss?: true };
let _ownerRecordingBoundary: OwnerRecordingBoundary | null = null;
let _seenRecordingEpoch = getGpsRecordingEpoch();

function mergeOwnerBoundary(a: OwnerRecordingBoundary | null, b: OwnerRecordingBoundary | null): OwnerRecordingBoundary | null {
  if (!a || !b) return a ?? b;
  return {
    allowedOwner: a.allowedOwner === b.allowedOwner ? a.allowedOwner : null, wallMs: Math.min(a.wallMs, b.wallMs),
    ...(a.explicitLoss || b.explicitLoss ? { explicitLoss: true as const } : {}),
  };
}

function storedOwnerBoundary(storage: GpsStorageAdapter): OwnerRecordingBoundary | null {
  const raw = storage.getString(GPS_STORAGE_KEYS.OWNER_RECORDING_BOUNDARY);
  if (raw == null) return null;
  const boundary = JSON.parse(raw) as OwnerRecordingBoundary | null;
  if (!boundary || !(boundary.allowedOwner === null || (Number.isSafeInteger(boundary.allowedOwner) && boundary.allowedOwner > 0)) ||
      !Number.isFinite(boundary.wallMs) || (boundary.explicitLoss !== undefined && boundary.explicitLoss !== true)) throw new Error('GPS account boundary is damaged');
  return boundary;
}

/** Read-only fence for native deliveries/producer starts. A temporary lock has no boundary of its own. */
function ownerMayRecord(storage: GpsStorageAdapter, state: TrackingState): boolean {
  try {
    const boundary = mergeOwnerBoundary(_ownerRecordingBoundary, storedOwnerBoundary(storage));
    return !_ownerStopRequired && gpsOwnerAllowsRecording(state.userId) && (!boundary || boundary.allowedOwner === state.userId);
  } catch {
    return false;
  }
}

/** Pause first, preserving previously stored points, held positions and native deliveries.
 * The cutoff is the account change, not the later retry. The normal paused-ride recovery
 * can take only deliveries that arrived before that cutoff. STOP always wins.
 */
function reconcileOwnerBoundary(storage: GpsStorageAdapter): boolean {
  let persisted = storedOwnerBoundary(storage);
  const merged = mergeOwnerBoundary(_ownerRecordingBoundary, persisted);
  if (!merged) return false;
  let boundary: OwnerRecordingBoundary = merged;
  _ownerRecordingBoundary = boundary;
  const persist = () => {
    if (!persisted || persisted.allowedOwner !== boundary.allowedOwner || persisted.wallMs !== boundary.wallMs ||
        persisted.explicitLoss !== boundary.explicitLoss) {
      storage.set(GPS_STORAGE_KEYS.OWNER_RECORDING_BOUNDARY, JSON.stringify(boundary));
      persisted = boundary;
    }
  };
  let state: TrackingState | null;
  try {
    state = readTrackingStateForStart(storage);
  } catch (error) {
    // The slot could belong to the previous account; save the boundary independently.
    // If even this independent marker write fails, the in-memory boundary
    // remains and a definite owner loss still shuts down native sampling.
    try { persist(); } finally {
      if (boundary.explicitLoss) void stopProducerForOwnerBoundary().catch(() => undefined);
    }
    throw error;
  }
  let paused = false;
  if (state?.activityId && state.isTracking && !state.isPaused && state.userId !== boundary.allowedOwner) {
    // A first login in fresh JS has no in-memory previous owner. The readable
    // slot itself proves a distinct (or unowned) recording, so native shutdown
    // is required and its evidence must survive a failed native stop/restart.
    boundary = { ...boundary, explicitLoss: true };
    _ownerRecordingBoundary = boundary;
    persist();
    // The existing STOP owns this transition: do not replace it with a pause.
    if (verifiedFinalization(storage, state, _stop ?? storedStop(storage))) {
      normalizeStopIntent(storage);
    } else if (pressedStop(storage, state)) {
      return false;
    } else {
      const current = rideNowMs(storage);
      const cutoff = Math.max(loadWallStartMs(storage) ?? -Infinity, current - Math.max(0, Date.now() - boundary.wallMs));
      storage.set(GPS_STORAGE_KEYS.TRACKING_STATE, JSON.stringify(pauseTrackingState(state, cutoff, boundary.wallMs)));
      paused = true;
    }
  }
  if (boundary.explicitLoss && (paused || _ownerStopRequired || (persisted?.explicitLoss && (state?.isPaused || !state?.activityId)))) {
    // A previous process may have died after PAUSED but before native stop.
    // Retain the note until the independently confirmed native shutdown.
    persist();
    void stopProducerForOwnerBoundary().catch(() => undefined);
    return paused;
  }
  if (persisted || paused || storage.getString(GPS_STORAGE_KEYS.OWNER_RECORDING_BOUNDARY) != null) {
    storage.delete(GPS_STORAGE_KEYS.OWNER_RECORDING_BOUNDARY);
  }
  _ownerRecordingBoundary = null;
  return paused;
}

/** Explicit sign-out or another account must stop the producer, even when the durable pause fails. */
function suspendRecordingRide(storage: GpsStorageAdapter): boolean {
  _ownerRecordingBoundary = mergeOwnerBoundary(_ownerRecordingBoundary, { allowedOwner: null, wallMs: Date.now(), explicitLoss: true });
  return reconcileOwnerBoundary(storage);
}

function onGpsOwnerChange(owner: number | null, change: GpsOwnerChange): void {
  if (change === 'locked') return;
  const epoch = getGpsRecordingEpoch();
  const explicitLoss = change === 'signed-out' || epoch !== _seenRecordingEpoch;
  _seenRecordingEpoch = epoch;
  // Install the memory fence before touching the store. A later sign-in cannot
  // erase a failed sign-out or allow the old owner to auto-resume.
  _ownerRecordingBoundary = mergeOwnerBoundary(_ownerRecordingBoundary, {
    allowedOwner: owner, wallMs: Date.now(), ...(explicitLoss && { explicitLoss: true as const }),
  });
  const storage = getGpsStorage();
  if (!storage) {
    // A proven explicit owner loss does not need an open encrypted store to
    // stop native sampling. Do this immediately; initialization may resolve
    // null rather than reject. Persist the memory fence separately when open.
    if (explicitLoss) void stopProducerForOwnerBoundary().catch(() => undefined);
    void initializeGpsStorage().then(async (opened) => {
      if (opened && reconcileOwnerBoundary(opened)) await stopProducerIfIdle(opened, 'GPS_LOCATION_SUSPEND_STOP_FAILED');
    }).catch(() => {
      if (explicitLoss && _ownerRecordingBoundary) void stopProducerForOwnerBoundary().catch(() => undefined);
    });
    return;
  }
  try {
    if (reconcileOwnerBoundary(storage)) void stopProducerIfIdle(storage, 'GPS_LOCATION_SUSPEND_STOP_FAILED');
  } catch (error) {
    // Independently stop the old producer when its state is fenced; a failed
    // storage read must never prevent other owner listeners (e.g. History).
    if (explicitLoss || _ownerRecordingBoundary?.explicitLoss) {
      void stopProducerForOwnerBoundary().catch(() => undefined);
    } else {
      void stopProducerIfIdle(storage, 'GPS_LOCATION_SUSPEND_STOP_FAILED').catch(() => undefined);
    }
    throw error;
  }
}

subscribeActiveGpsOwner((owner, _previous, change) => onGpsOwnerChange(owner, change));

function currentDistanceM(storage: GpsStorageAdapter): number {
  try {
    return rideDistanceM(loadCurrentStats(storage));
  } catch {
    return 0;
  }
}

/** The climb of the ride in the slot, in whole metres; undefined when it is not known (#638). */
function currentClimbM(storage: GpsStorageAdapter): number | undefined {
  try {
    const stats = loadCurrentStats(storage);
    const { climbKnown, climbMissedM, elevationGainM } = stats;
    const distanceM = rideDistanceM(stats);
    const enough = climbMissedM !== undefined && climbMissedM <= (1 - ELEVATION.KNOWN_PART) * distanceM;
    return climbKnown && enough ? Math.round(elevationGainM) : undefined;
  } catch {
    return undefined;
  }
}

function loadWallStartMs(storage: GpsStorageAdapter): number | null {
  const raw = storage.getString('ride_wall_start_ms');
  return raw ? parseInt(raw, 10) : null;
}

/** See `RecordingRide.key`. */
function rideKey(storage: GpsStorageAdapter, state: TrackingState | null): string {
  const startMs = loadWallStartMs(storage);
  return state?.userId != null && startMs ? `${state.userId}.${startMs}` : '';
}

/**
 * The slot is about to be given to another ride. One that was never stopped
 * (paused, or suspended when its account signed out) must not vanish: record
 * it as stopped, at the moment recording ceased, for its own owner.
 */
function queueUnstoppedRide(storage: GpsStorageAdapter, nextActivityId: number): void {
  const unstopped = loadTrackingState(storage);
  if (
    !unstopped?.activityId ||
    unstopped.activityId === nextActivityId ||
    !(unstopped.isTracking || unstopped.isPaused) ||
    verifiedFinalization(storage, unstopped, _stop ?? storedStop(storage))
  ) {
    return;
  }
  // Its STOP was pressed, and this START came before the end was recorded.
  const stop = pressedStop(storage, unstopped);
  const endMs = stop?.endMs ?? unstopped.pausedAtMs ?? rideNowMs(storage);
  savePendingFinalization(storage, {
    activity_id: unstopped.activityId,
    distance_m: currentDistanceM(storage),
    attempts: 0,
    ...endOfRide(storage, unstopped, endMs),
    elevation_gain_m: currentClimbM(storage),
    owner_user_id: unstopped.userId ?? null,
    stop_scope: stop ? { ride: stop.ride, leg: stop.leg } : undefined,
  });
  setRecoveryPending(storage, true);
}

/**
 * Give the slot to a ride. Stats are reset first: a process death in between
 * must not leave the new ride (or account) with the previous one's distance.
 */
function takeRideSlot(
  storage: GpsStorageAdapter,
  state: TrackingState & { activityId: number },
  intent?: PendingSessionPayload,
): void {
  const previous = readTrackingStateForStart(storage);
  if (intent && (!findSamePendingSession(storage, intent) || intent.returned_activity_id !== state.activityId ||
      (intent.owner_user_id ?? null) !== state.userId || intent.handoff_conflict)) {
    throw new Error('Pending ride handoff identity changed');
  }
  // The slot about to be replaced may be the durable proof of an earlier START.
  // Resolve its marker before overwriting that proof.
  if (previous?.startSlot) {
    const prior = loadPendingSession(storage, previous.userId);
    if (prior && matchesStartSlot(storage, previous, prior)) clearPendingSession(storage, previous.userId);
  }
  const stop = _stop ?? storedStop(storage);
  if (previous?.activityId) verifiedFinalization(storage, previous, stop);
  if (stop && (!previous || !matchesStop(storage, previous, stop)) && !isStaleStop(storage, previous, stop)) {
    throw new Error('Previous STOP could not be verified');
  }
  if (previous) settleHeldPosition(storage, recordAllWaiting(storage, previous, 'end'));
  queueUnstoppedRide(storage, state.activityId);
  if (!forgetStop(storage, stop)) {
    throw new Error('Previous STOP could not be verified');
  }
  storage.set(
    GPS_STORAGE_KEYS.CURRENT_STATS,
    JSON.stringify({ distanceM: 0, elevationGainM: 0, climbKnown: false, climbMissedM: 0, speedMs: 0, paceSecPerKm: 0, startFix: { heldM: 0 } }),
  );
  const rideStartMs = Date.now();
  storage.set('ride_wall_start_ms', String(rideStartMs));
  anchorRideClock(storage);
  if (intent) {
    state.startSlot = {
      activityId: state.activityId, owner: state.userId, type: intent.type, start_time: intent.start_time,
      event_id: intent.event_id, client_request_id: intent.client_request_id, created_at: intent.created_at,
      rideStartMs, leg: state.recordingSince!.wallMs,
    };
  }
  storage.set(GPS_STORAGE_KEYS.TRACKING_STATE, JSON.stringify(state));
}

const hasPointsOf = (storage: GpsStorageAdapter, id: number): boolean =>
  loadBuffer(storage).some((p) => p.activity_id === id) ||
  loadOutbox(storage).some((e) => (e.activity_id ?? e.points[0]?.activity_id) === id);

/**
 * The server created a ride that was never recorded (the account changed, or
 * GPS could not start). It is left for its owner to finalize.
 */
export function queueUnrecordedRide(
  storage: GpsStorageAdapter,
  activityId: number,
  owner: number | null,
  force = false,
): void {
  // A ride of the phone with no point has no end worth sending: it never began, so sending it would
  // only make an empty ride on the server (the server can close one when the phone says `no_points`,
  // but a ride that never began should not exist there at all). It is discarded instead
  // (discardUnstartedLocalRide).
  if (!force && isLocalRideId(activityId) && !hasPointsOf(storage, activityId)) return;
  const state = loadTrackingState(storage);
  const end = readStopFinalization(storage, activityId);
  if ((state?.activityId === activityId && (state.userId ?? null) !== owner) ||
      end.status === 'unknown' ||
      (end.status === 'ended' && (end.pending.owner_user_id ?? null) !== owner)) {
    throw new Error('Unrecorded ride identity could not be verified');
  }
  if (end.status === 'not-ended') {
    savePendingFinalization(storage, {
      activity_id: activityId,
      distance_m: 0,
      attempts: 0,
      owner_user_id: owner,
    });
  }
  setRecoveryPending(storage, true);
}

/**
 * A ride of the phone whose recording never began (GPS refused, the account changed): with no point
 * behind it there is nothing to send, so the waiting end, the recording state and the row of its
 * number go, and no empty ride appears on the server when the network is back.
 */
export function discardUnstartedLocalRide(storage: GpsStorageAdapter, id: number): void {
  if (!isLocalRideId(id)) return;
  try {
    if (hasPointsOf(storage, id)) return;
    const row = localRideOf(storage, id);
    if (row?.serverId != null) {
      // The server already has this ride: it is closed, not forgotten.
      queueUnrecordedRide(storage, id, row.owner, true);
      if (loadTrackingState(storage)?.activityId === id) storage.delete(GPS_STORAGE_KEYS.TRACKING_STATE);
      return;
    }
    removePendingFinalization(storage, id);
    if (loadTrackingState(storage)?.activityId === id) storage.delete(GPS_STORAGE_KEYS.TRACKING_STATE);
  } catch {
    return; // Unreadable: nothing is removed on a guess.
  }
  forgetUnstartedLocalRide(storage, id);
}

/**
 * At launch: rows left by a start that was cut short (the process died between the row and the
 * first point). No point, no end the rider pressed, no recording, no number from the server.
 */
function sweepUnstartedLocalRides(storage: GpsStorageAdapter): void {
  // A START that is on its way has its row and no point yet: it is alive, not cut short.
  if (isRideActionRunning()) return;
  try {
    const state = loadTrackingState(storage);
    for (const [id, ride] of localRideRows(storage)) {
      if (ride.finished || ride.serverId != null || isRegisteredInThisRun(id)) continue;
      if (state?.activityId === id && (state.isTracking || state.isPaused)) continue;
      if (loadPendingFinalization(storage, id)?.end_time) continue;
      discardUnstartedLocalRide(storage, id);
    }
  } catch {
    // Left for the next launch.
  }
}

export async function retryPendingSessionCreate(): Promise<number | null> {
  const storage = await initializeGpsStorage();
  if (!storage) return null;
  const owner = getActiveGpsOwner();
  if (owner == null) return null;
  const pending = settleUnrecordedIntent(storage, owner);
  if (!pending) return null;
  const returned = pending.returned_activity_id;
  if (returned != null) {
    if (pending.handoff_conflict) return null;
    if (!Number.isSafeInteger(returned) || returned <= 0) return null;
    const state = readTrackingStateForStart(storage);
    if (pending.handoff_blocked_ids?.includes(returned)) return null;
    if (matchesStartSlot(storage, state, pending)) {
      if (findSamePendingSession(storage, pending)) clearPendingSession(storage, owner);
      return returned;
    }
    const end = readStopFinalization(storage, returned);
    if (end.status === 'unknown' || (state?.activityId === returned &&
        (end.status === 'not-ended' || state.userId !== owner)) ||
        (end.status === 'ended' && (end.pending.owner_user_id !== owner || end.pending.stop_scope))) {
      return null;
    }
    // Acknowledging a server session is safe only once it has a recording
    // slot or a durable end for its owner. No second POST is needed.
    if (state?.activityId !== returned && end.status === 'not-ended') {
      queueUnrecordedRide(storage, returned, owner);
    }
    if (findSamePendingSession(storage, pending)) clearPendingSession(storage, owner);
    return returned;
  }
  const ctx = captureGpsDeliveryContext();

  const request = rideRequest();
  try {
    if (!isGpsDeliveryContextCurrent(ctx)) return null;
    request.begin();
    const res = await api.post<{ id: number }>(API_PATHS_FULL.activitiesSessions, sessionStartBody(pending));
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
      if (findSamePendingSession(storage, pending)) clearPendingSession(storage, owner);
      // Only a ride that is waiting for its id may receive it; a stopped or
      // other ride's tracking state must not be re-pointed at this session.
      const state = loadTrackingState(storage);
      if (state && state.isTracking && state.activityId == null && state.userId === owner) {
        storage.set(
          GPS_STORAGE_KEYS.TRACKING_STATE,
          JSON.stringify({ ...state, activityId }),
        );
      }
      return activityId;
    }
  } catch (err) {
    // Count the failure on the intent only while it is still waiting. A ride
    // start awaiting the same create may have resolved it meanwhile; putting it
    // back would hand the same activity id to the next ride.
    const current = findSamePendingSession(storage, pending);
    if (current) savePendingSession(storage, { ...current, attempts: current.attempts + 1 });
    firebaseCapture(err, 'PENDING_SESSION_RETRY_FAILED');
  } finally {
    request.done();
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

export function retryPendingFinalization(maxRetries = MAX_RETRIES): Promise<boolean> {
  const drain = () => drainPendingFinalizations(maxRetries);
  const run = finalizationDrain.then(drain, drain);
  finalizationDrain = run.catch(() => undefined);
  return run;
}

async function drainPendingFinalizations(maxRetries: number): Promise<boolean> {
  const storage = await initializeGpsStorage();
  if (!storage) return false;

  await finishPressedStop(storage);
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
    const request = rideRequest();
    try {
      const finalized = await finalizeActivity(
        pending.activity_id,
        pending.distance_m,
        pending.end_time,
        pending,
        () => hasNoPoints(storage, pending),
        finalizeCtx,
        maxRetries,
        request,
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

      const slot = readTrackingStateForStart(storage);
      if (slot?.startSlot?.activityId === pending.activity_id) {
        const intent = loadPendingSession(storage, slot.userId);
        if (intent && matchesStartSlot(storage, slot, intent)) clearPendingSession(storage, slot.userId);
      }
      removePendingFinalization(storage, pending.activity_id);
      markLocalRideFinished(storage, pending.activity_id);
      clearPointSeq(storage, pending.activity_id);
      _filterStateByActivity.delete(pending.activity_id);
      const state = loadTrackingState(storage);
      if (state && !isOpen(state) && state.activityId === pending.activity_id &&
          state.userId === pending.owner_user_id && matchesFinalizationScope(storage, state, pending)) {
        storage.set(
          GPS_STORAGE_KEYS.TRACKING_STATE,
          JSON.stringify({ ...state, activityId: null }),
        );
      }
    } finally {
      request.done();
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
  await finishPressedStop(storage);
  normalizeStopIntent(storage);
  if (reconcileOwnerBoundary(storage)) await stopProducerIfIdle(storage, 'GPS_LOCATION_SUSPEND_STOP_FAILED');
  sweepUnstartedLocalRides(storage);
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
  continueDelivery();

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

/**
 * Does the signed-in account have a stopped ride that is not delivered? Points of the ride
 * being recorded are no reason to call the rider: the app sends them by itself (#556).
 */
export function isTrackingRecoveryPending(): boolean {
  const storage = getGpsStorage();
  const owner = getActiveGpsOwner();
  return storage != null && owner != null && hasUndeliveredRide(storage, owner);
}

/** Read-only: does a stopped ride of this account still wait to be sent or finished? */
export function hasRideWaitingToBeSent(owner: number): boolean {
  const storage = getGpsStorage();
  return (
    storage == null ||
    hasUndeliveredRide(storage, owner, undeliveredOf(storage, owner), peekPendingFinalizations(storage))
  );
}

/**
 * Read-only: how many stopped rides of this account `hasRideWaitingToBeSent` is about. Null when
 * the store is not readable now: then it is not known, which is not the same as none.
 */
export function countRidesWaitingToBeSent(owner: number): number | null {
  const storage = getGpsStorage();
  if (!storage) return null;
  const current = currentRideId(storage);
  const { buffered, batches } = undeliveredOf(storage, owner);
  const withPoints = [
    ...buffered.map((p) => p.activity_id),
    ...batches.map((e) => e.activity_id ?? e.points[0]?.activity_id),
  ].filter((id) => id !== current);
  const ended = peekPendingFinalizations(storage)
    .filter((e) => ownerOfFinalization(storage, e) === owner)
    .map((e) => e.activity_id);
  return new Set([...withPoints, ...ended]).size;
}

/** Read-only: the same about one stopped ride. */
export function isRideWaitingToBeSent(rideId: number): boolean {
  const storage = getGpsStorage();
  return (
    storage == null ||
    peekPendingFinalizations(storage).some((e) => e.activity_id === rideId) ||
    pendingPointCountForActivity(storage, rideId) > 0
  );
}

/**
 * Read-only: the last moment (ms) recorded in the stopped rides of this account that wait
 * to be sent or finished, 0 when no time is known. Null: none waits, or the store is not
 * readable now.
 */
export function lastMomentOfWaitingRides(owner: number): number | null {
  const storage = getGpsStorage();
  if (!storage) return null;
  const waiting = undeliveredOf(storage, owner);
  const finalizations = peekPendingFinalizations(storage);
  if (!hasUndeliveredRide(storage, owner, waiting, finalizations)) return null;
  const current = currentRideId(storage);
  let last = 0;
  for (const e of finalizations) {
    if (e.end_time && ownerOfFinalization(storage, e) === owner) last = Math.max(last, Date.parse(e.end_time) || 0);
  }
  for (const points of [waiting.buffered, ...waiting.batches.map((e) => e.points)]) {
    for (const p of points) if (p.activity_id !== current) last = Math.max(last, p.timestamp * 1000);
  }
  return last;
}

export function isRideTrackingActive(): boolean {
  const storage = getGpsStorage();
  if (!storage) return false;
  const state = loadTrackingState(storage);
  return Boolean(state?.isTracking && state.activityId && ownerMayRecord(storage, state));
}

/**
 * Is there a ride that was not ended, e.g. after a STOP that failed? A recorded
 * STOP ends it, whatever the tracking flag says (see normalizeStopIntent).
 * 'unknown' when the store cannot be read: then nobody knows that it was ended.
 * Never throws.
 */
export function getOpenRideState(): 'active' | 'paused' | 'unknown' | null {
  try {
    const storage = getGpsStorage();
    if (!storage) return 'unknown';
    const state = loadTrackingState(storage);
    const stop = _stop ?? storedStop(storage);
    if (!state?.activityId) return stop ? 'unknown' : null;
    if (stop && (matchesStop(storage, state, stop) ? endStatus(storage, state, stop) === 'unknown' :
      !isStaleStop(storage, state, stop))) return 'unknown';
    const pending = verifiedFinalization(storage, state, stop);
    if (pending || !isOpen(state)) return null;
    return state.isPaused ? 'paused' : ownerMayRecord(storage, state) ? 'active' : 'unknown';
  } catch (error) {
    console.warn('[GPS] ride state unreadable', errorName(error));
    return 'unknown';
  }
}

/**
 * The number of the signed-in account's ride being recorded or paused. Null when there is none,
 * its STOP is recorded or the store cannot be read. Only reads the store; never throws.
 */
export function getOpenRideId(): number | null {
  try {
    const storage = getGpsStorage();
    const state = storage && loadTrackingState(storage);
    if (!storage || !state?.activityId || !(state.isTracking || state.isPaused)) return null;
    if (!isActiveGpsOwner(state.userId)) return null;
    const ended = verifiedFinalization(storage, state, _stop ?? storedStop(storage));
    return ended ? null : state.activityId;
  } catch (error) {
    console.warn('[GPS] ride number unreadable', errorName(error));
    return null;
  }
}

/**
 * End the open ride without the main screens (#560): after a crash, also when nobody or
 * another account is signed in. STOP leaves such a ride to its owner; here its end is
 * recorded, still for the account that started it, and only that account sends it.
 * First the end goes to the store, without the network, then GPS off. Rejects when the end
 * could not be recorded: the ride is then open as before and GPS goes on.
 */
export async function endOpenRideOnPhone(): Promise<void> {
  const press = pressNow();
  const storage = getGpsStorage() ?? (await initializeGpsStorage());
  if (!storage) throw new Error('Durable encrypted GPS storage unavailable while ending ride');
  const open = loadTrackingState(storage);
  // A paused ride, or one left by a sign-out, ended when recording ceased.
  const stop = noteStop(storage, open, press, (open?.isPaused ? open.pausedAtMs : null) ?? rideNowMs(storage, press));
  try {
    await endInStore(storage, stop);
  } catch (error) {
    await settleFailedStop(storage, stop);
    throw error;
  }
  await afterEndInStore(storage, stop);
}

/** The end of the ride in the slot, if it is still that of `stop`. Rejects when it could not be recorded. */
async function endInStore(storage: GpsStorageAdapter, stop: PressedStop | null): Promise<void> {
  if (!stop) return;
  const catchingUp = catchUpBeforeEnd(storage);
  if (catchingUp) await catchingUp;
  const open = loadTrackingState(storage);
  // Another ride may have begun meanwhile; that START recorded the end of this one.
  if (!isOpen(open) || !matchesStop(storage, open, stop)) return;
  // A recorded STOP stays as it is: its time is the first one.
  const pending = verifiedFinalization(storage, open, stop);
  if (!pending) {
    settleHeldPosition(storage, recordAllWaiting(storage, open, 'end'));
    savePendingFinalization(storage, {
      activity_id: open.activityId,
      distance_m: currentDistanceM(storage),
      attempts: 0,
      ...endOfRide(storage, open, stop.endMs),
      elevation_gain_m: currentClimbM(storage),
      owner_user_id: open.userId ?? null,
      stop_scope: { ride: stop.ride, leg: stop.leg },
    });
  }
  stop.endSaved = true;
  // The end is recorded: nothing below may say that the ride goes on.
  try {
    normalizeStopIntent(storage);
    setRecoveryPending(storage, true);
    scheduleRideDelivery();
  } catch (error) {
    console.warn('[GPS] ended ride not tidied up', errorName(error));
  }
}

/** GPS off and the sending. Never rejects: the end is recorded. */
async function afterEndInStore(storage: GpsStorageAdapter, stop: PressedStop | null): Promise<void> {
  try {
    const state = stop && loadTrackingState(storage);
    if (!forgetStop(storage, stop)) return;
    if (stop && (!state || !matchesStop(storage, state, stop))) return;
    stopGpsBackgroundSync();
    if (stop) await forgetAfterEnd(storage, stop);
    await stopProducerIfIdle(storage, 'GPS_LOCATION_STOP_FAILED');
    // Only for the account that is signed in and only its own rides.
    continueDelivery();
  } catch (error) {
    if (stop && _stop === stop) _retryStop = true;
    console.warn('[GPS] ended ride not sent yet', errorName(error));
  }
}

/** Seconds and end of a ride; a pause that a sign-out made after the press of STOP does not count. */
function endOfRide(storage: GpsStorageAdapter, state: TrackingState | null, endMs: number): ReturnType<typeof rideEnd> {
  const pausedLater = state?.isPaused && state.pausedAtMs != null && state.pausedAtMs > endMs;
  return rideEnd(pausedLater ? { ...state, pausedAtMs: endMs } : state, loadWallStartMs(storage), endMs);
}

type OpenRide = TrackingState & { activityId: number };
const isOpen = (state: TrackingState | null): state is OpenRide =>
  Boolean(state?.activityId && (state.isTracking || state.isPaused));

/**
 * STOP was pressed in a ride and its end is not recorded yet (#973): first the positions from before the
 * press are, and JS or the process may die meanwhile. It is in the store before anything waits, so
 * the next JS ends the ride at the moment of the press and records nothing after it.
 */
interface PressedStop {
  /** `RecordingRide.key`, with the owner in it. */
  ride: string;
  /** Absent on notes written by older versions. */
  activityId?: number;
  /** As `legOfState`: a ride that was resumed since goes on. */
  leg: number;
  press: Press;
  /** The press by the clock of the ride. */
  endMs: number;
  /** Pressed in this very run of JS, so the phone has not restarted since. Not stored. */
  here?: boolean;
  /** Number of the last delivery that was left with Android, see `whenCame`. Not stored. */
  passed?: number;
  /** This JS confirmed the durable end. Not stored in the note. */
  endSaved?: true;
}

/** The STOP that this JS carries out. */
let _stop: PressedStop | null = null;
/** A failed STOP whose note must be retried before new positions or finalization. */
let _retryStop = false;
/** The last one whose end is recorded: JS may hear of a delivery only after that. */
let _ended: PressedStop | null = null;
/** A STOP that failed, whose note the store did not let go: the ride goes on. */
let _undone = false;

/** Null: there is no ride to end. When the store does not take the note, STOP goes on without it. */
function noteStop(storage: GpsStorageAdapter, state: TrackingState | null, press: Press, endMs: number): PressedStop | null {
  if (!isOpen(state)) return null;
  const before = _stop ?? storedStop(storage);
  if (before && !matchesStop(storage, state, before) && !isStaleStop(storage, state, before)) {
    throw new Error('Previous STOP could not be verified');
  }
  _retryStop = false;
  // The first press counts, also one of an earlier JS.
  if (before && matchesStop(storage, state, before)) return (_stop = before);
  const ride = rideKey(storage, state);
  if (!ride) return null;
  _stop = { ride, activityId: state.activityId, leg: legOfState(state), press, endMs };
  try {
    storage.set(GPS_STORAGE_KEYS.PRESSED_STOP, JSON.stringify(_stop));
    _undone = false;
  } catch (error) {
    console.warn('[GPS] press of STOP not noted', errorName(error));
  }
  _stop.here = true;
  return _stop;
}

function matchesStop(storage: GpsStorageAdapter, state: TrackingState, stop: PressedStop): boolean {
  return Boolean(state.activityId && stop.ride &&
    (stop.activityId === undefined || state.activityId === stop.activityId) &&
    rideKey(storage, state) === stop.ride && legOfState(state) === stop.leg);
}

/** The STOP that was pressed in this very stretch of this ride. */
function pressedStop(storage: GpsStorageAdapter, state: TrackingState | null): PressedStop | null {
  const stop = _stop ?? storedStop(storage);
  if (!stop || !isOpen(state) || !matchesStop(storage, state, stop)) return null;
  return stop;
}

function storedStop(storage: GpsStorageAdapter): PressedStop | null {
  if (_undone) {
    // Throws while the store refuses: nothing may be recorded that this note would cut off later.
    storage.delete(GPS_STORAGE_KEYS.PRESSED_STOP);
    _undone = false;
  }
  const raw = storage.getString(GPS_STORAGE_KEYS.PRESSED_STOP);
  if (raw == null) return null;
  const stop = parseJson<Partial<PressedStop> | null>(raw, null);
  const good = typeof stop?.ride === 'string' && stop.ride !== '' &&
    (stop.activityId === undefined || Number.isSafeInteger(stop.activityId)) &&
    [stop.leg, stop.endMs, stop.press?.wallMs, stop.press?.mono?.ms].every(Number.isFinite);
  if (!good) throw new Error('STOP note is damaged');
  return stop as PressedStop;
}

function isStaleStop(storage: GpsStorageAdapter, state: TrackingState | null, stop: PressedStop): boolean {
  return Boolean(state?.activityId && rideKey(storage, state) &&
    readStopFinalization(storage, stop.activityId ?? state.activityId).status === 'not-ended');
}

function matchesFinalizationScope(
  storage: GpsStorageAdapter,
  state: TrackingState,
  pending: PendingFinalizationPayload,
): boolean {
  return !pending.stop_scope ||
    (pending.stop_scope.ride === rideKey(storage, state) && pending.stop_scope.leg === legOfState(state));
}

/** The queue and the recording slot must agree before STOP may use an existing end. */
function verifiedFinalization(
  storage: GpsStorageAdapter,
  state: TrackingState,
  stop: PressedStop | null,
): PendingFinalizationPayload | null {
  if (state.activityId == null) return null;
  const found = readStopFinalization(storage, state.activityId);
  if (found.status === 'not-ended') return null;
  if (found.status === 'ended') {
    const { pending } = found;
    // Older apps could leave a closed ride with only an unowned legacy end.
    // Use the existing ownership evidence for these records outside a pending STOP.
    const owner = !stop && !isOpen(state) && !pending.stop_scope && pending.owner_user_id == null
      ? ownerOfFinalization(storage, pending) : pending.owner_user_id;
    const sameStop = stop && matchesStop(storage, state, stop) &&
      (pending.stop_scope || pending.end_time === endOfRide(storage, state, stop.endMs).end_time);
    if (owner != null && owner === state.userId && matchesFinalizationScope(storage, state, pending) &&
        (!stop || sameStop || (stop.activityId !== state.activityId && isStaleStop(storage, state, stop)))) {
      return pending;
    }
  }
  throw new Error('STOP finalization could not be verified');
}

/** Read the previous STOP and the candidate activity before creating or taking a recording slot. */
export function assertRideStartAllowed(storage: GpsStorageAdapter, activityId?: number, _owner?: number | null): void {
  reconcileOwnerBoundary(storage);
  const previous = readTrackingStateForStart(storage);
  const stop = _stop ?? storedStop(storage);
  const end = previous?.activityId ? verifiedFinalization(storage, previous, stop) : null;
  if (stop && (
    !previous ||
    (matchesStop(storage, previous, stop) ? !isOpen(previous) && !end : !isStaleStop(storage, previous, stop))
  )) {
    throw new Error('Previous STOP could not be verified');
  }
  if (activityId != null && previous?.activityId === activityId) {
    throw new Error('Cannot start a ride with an existing incompatible recording slot');
  }
  const target = readStopFinalization(storage, activityId);
  if (target.status === 'unknown') throw new Error('Pending finalization storage could not be read');
  // A new slot would have a new recording identity even if the owner happens to be the same.
  if (target.status === 'ended') throw new Error('Cannot start a ride with an existing STOP finalization');
}

/** The end is recorded. A note that stays belongs to no open ride any more. */
function forgetStop(storage: GpsStorageAdapter, stop: PressedStop | null): boolean {
  // Meanwhile another ride may have been started and stopped.
  if (_stop && _stop !== stop) return false;
  // Before the note goes: a JS that dies in between leaves this to the next one.
  if (stop && !settleAfterStop(storage, stop)) {
    _retryStop = true;
    return false;
  }
  _stop = null;
  _retryStop = false;
  try {
    if (storage.getString(GPS_STORAGE_KEYS.PRESSED_STOP)) {
      if (!stop) return false;
      storage.delete(GPS_STORAGE_KEYS.PRESSED_STOP);
    }
  } catch {
    _stop = stop;
    _retryStop = Boolean(stop);
    return false;
  }
  return true;
}

/** The end is recorded at the press, so a delivery that came after it is not missing in the ride. */
function settleAfterStop(storage: GpsStorageAdapter, stop: PressedStop): boolean {
  try {
    const state = loadTrackingState(storage);
    if (!state?.activityId || !matchesStop(storage, state, stop)) {
      return isStaleStop(storage, state, stop);
    }
    if (endStatus(storage, state, stop) !== 'ended') return false;
    const settled = settleRideDoubts(storage, (doubt, ride) =>
      ride.activityId === state.activityId && ride.owner === state.userId &&
      doubt.leg === stop.leg && isAfterStop(doubt, stop));
    if (settled === 'settled') _ended = stop;
    return settled === 'settled';
  } catch {
    return false;
  }
}

/** For certain; without its clocks nobody knows. */
const isAfterStop = ({ cameMs, cameWallMs }: { cameMs?: number; cameWallMs?: number }, stop: PressedStop): boolean =>
  cameMs !== undefined && cameWallMs !== undefined && whenCame({ cameMs, cameWallMs }, stop) === 'after';

/** STOP failed: the rider hears it, and the ride goes on. */
function undoStop(storage: GpsStorageAdapter, stop: PressedStop | null | undefined): void {
  // Not once the end is recorded.
  if (!stop || _stop !== stop) return;
  _stop = null;
  _retryStop = false;
  try {
    storage.delete(GPS_STORAGE_KEYS.PRESSED_STOP);
  } catch {
    _undone = true;
  }
}

/** Only a readable absence for this exact open ride can roll STOP back. */
function endStatus(
  storage: GpsStorageAdapter,
  state: TrackingState,
  stop: PressedStop,
): 'ended' | 'not-ended' | 'unknown' {
  try {
    if (!state.activityId || !matchesStop(storage, state, stop)) return 'unknown';
    if (verifiedFinalization(storage, state, stop)) return 'ended';
    if (!isOpen(state)) return 'unknown';
    return stop.endSaved ? 'unknown' : 'not-ended';
  } catch {
    return 'unknown';
  }
}

/**
 * STOP failed: the ride goes on, unless its end had been recorded before that. Then the deliveries from
 * around the press are settled as after any other STOP, or nobody would do it any more: the ride would
 * stay incomplete for one that came after its end, and a real loss would not be noted. Never rejects.
 */
async function settleFailedStop(storage: GpsStorageAdapter, stop: PressedStop | null | undefined): Promise<void> {
  // Settled already: only the sending failed.
  if (!stop || _stop !== stop) return;
  let status: ReturnType<typeof endStatus> = 'unknown';
  try {
    const state = loadTrackingState(storage);
    if (state) status = endStatus(storage, state, stop);
  } catch {
    // The slot could not be checked.
  }
  if (status === 'not-ended') return undoStop(storage, stop);
  if (status === 'unknown') {
    _retryStop = true;
    return;
  }
  if (forgetStop(storage, stop)) await forgetAfterEnd(storage, stop);
}

let _finishing: Promise<void> | null = null;

/**
 * STOP was pressed and that JS died before the end was recorded: this one records it, before it does
 * anything else with the ride, whoever is signed in; only its owner sends it. Null: there is nothing to
 * finish, or STOP is being carried out here. Rejects when it could not be recorded: the note stays, and
 * the next position tries again.
 */
function finishPressedStop(storage: GpsStorageAdapter): Promise<void> | null {
  if (_finishing) return _finishing;
  if (_stop && !_retryStop) return null;
  const stop = _stop ?? storedStop(storage);
  if (!stop) return null;
  const state = loadTrackingState(storage);
  if (!state?.activityId || !matchesStop(storage, state, stop)) {
    if (!forgetStop(storage, stop)) throw new Error('Previous STOP could not be verified');
    return null;
  }
  const status = endStatus(storage, state, stop);
  if (status === 'unknown') throw new Error('STOP finalization could not be verified');
  _retryStop = false;
  console.info('[GPS] finishing an earlier STOP');
  _stop = stop;
  const work = endInStore(storage, stop)
    .then(
      async () => {
        await afterEndInStore(storage, stop);
        if (_stop === stop && _retryStop) throw new Error('STOP cleanup could not be verified');
      },
      (error) => {
        // Not when a STOP pressed here has taken over.
        if (_stop === stop) _retryStop = true;
        throw error;
      },
    )
    .finally(() => {
      _finishing = null;
    });
  _finishing = work;
  return work;
}

let _restartSubscription: { remove: () => void } | null = null;

function restartTaskAtNextOpening(owner: number): void {
  _restartSubscription?.remove();
  _restartSubscription = AppState.addEventListener('change', (next: AppStateStatus) => {
    if (next !== 'active') return;
    _restartSubscription?.remove();
    _restartSubscription = null;
    // The account may have changed meanwhile.
    if (!isActiveGpsOwner(owner)) return;
    resumeTrackingAfterRelaunch(owner).catch((error) =>
      firebaseCapture(error, 'GPS_LOCATION_RESTART_FAILED'),
    );
  });
}

/** Restart Expo location task after app kill if MMKV still marks an active ride. */
export async function resumeTrackingAfterRelaunch(
  owner: number | null = getActiveGpsOwner(),
): Promise<boolean> {
  const storage = await initializeGpsStorage();
  if (!storage) return false;
  await finishPressedStop(storage);
  normalizeStopIntent(storage);
  if (reconcileOwnerBoundary(storage)) await stopProducerIfIdle(storage, 'GPS_LOCATION_SUSPEND_STOP_FAILED');
  const state = loadTrackingState(storage);
  if (!state?.isTracking || state.isPaused || !state.activityId || pressedStop(storage, state)) return false;
  // Only the signed-in owner's ride is resumed; unknown owner: not resumed.
  if (owner == null || state.userId !== owner) return false;

  let started = false;
  try {
    started = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
  } catch {
    started = false;
  }

  // A task that Android brought back after a kill is registered, but without its
  // foreground service: that may start only while the app is on the screen.
  // Starting it again updates the same task, it does not add a second one.
  const resolution =
    (state.resolution as PollingResolution) ?? PollingResolution.BALANCED;
  let restarted = false;
  try {
    if (!(await startProducerForRide(storage, state.activityId, resolution, started))) return false;
    restarted = true;
  } catch (error) {
    if (!started) throw error;
    // The app has already left the screen; the registered task keeps recording.
    firebaseCapture(error, 'GPS_LOCATION_RESTART_FAILED');
    if (!isRecordingRide(storage, state.activityId)) return false;
    restartTaskAtNextOpening(owner);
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

  await finishPressedStop(storage);
  normalizeStopIntent(storage);
  if (reconcileOwnerBoundary(storage)) await stopProducerIfIdle(storage, 'GPS_LOCATION_SUSPEND_STOP_FAILED');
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

/** Is the unfinished (recording or paused) ride on this phone this account's? */
export async function hasUnfinishedRideOf(owner: number): Promise<boolean> {
  const storage = await initializeGpsStorage();
  if (!storage) return false;
  await finishPressedStop(storage);
  normalizeStopIntent(storage);
  if (reconcileOwnerBoundary(storage)) await stopProducerIfIdle(storage, 'GPS_LOCATION_SUSPEND_STOP_FAILED');
  const state = loadTrackingState(storage);
  return Boolean(
    state?.activityId && (state.isTracking || state.isPaused) && state.userId === owner,
  );
}

export function clearTrackingRecoveryPending(): void {
  const storage = getGpsStorage();
  if (storage) setRecoveryPending(storage, false);
}

/**
 * One sending for WorkManager (rideDeliveryTask.ts), with the code of the app. True when nothing
 * waits any more that the signed-in account could send; the rides of other accounts wait for
 * them, and a later sign-in plans the sending again.
 */
export async function deliverWaitingRides(): Promise<boolean> {
  const storage = await initializeGpsStorage();
  if (!storage) return false;
  const owner = getActiveGpsOwner();
  if (owner == null) return true;
  // Not confirmed by the server yet (no coverage at the start): nothing may be sent now.
  if (captureGpsDeliveryContext()) await runManualGpsRecovery();
  return !hasUndeliveredRide(storage, owner);
}

/** `resetRefused`: the rider pressed "send now"; the background delivery never sets it. */
export async function runManualGpsRecovery(options: { resetRefused?: boolean } = {}): Promise<boolean> {
  if (!(await initializeGpsStorage())) return false;
  // STOP is still sending: its result first, not a second sending next to it.
  if (_stopSending?.epoch === getGpsSessionEpoch()) await _stopSending.done;
  // "Send now" starts the count of refused rides over (#788): the rider asked for it.
  const early = getGpsStorage();
  if (early && options.resetRefused) resetRefusedLocalRides(early, getActiveGpsOwner());
  await retryPendingSessionCreate();
  await processGpsOutbox();
  await uploadBufferSnapshot();
  await retryPendingFinalization();

  const storage = getGpsStorage();
  if (!storage) return false;

  clearRecoveryFlagIfDone(storage);
  continueDelivery();
  return !isTrackingRecoveryPending();
}

/**
 * The shared flag drops only when nobody on this device waits for anything;
 * another account's pending data keeps its own banner alive.
 */
function clearRecoveryFlagIfDone(storage: GpsStorageAdapter): void {
  const stillPendingAnywhere =
    loadPendingSessions(storage).length > 0 ||
    loadPendingFinalizations(storage).length > 0 ||
    loadBuffer(storage).length > 0 ||
    loadOutbox(storage).some((e) => e.state !== 'acked');
  if (!stillPendingAnywhere) clearTrackingRecoveryPending();
}

let _deliveryRetry: { epoch: number; stop: () => void } | null = null;
const _deliveredListeners = new Set<() => void>();

/** Called when delivery that had to be repeated is complete for the account. */
export function subscribeGpsDelivered(cb: () => void): () => void {
  _deliveredListeners.add(cb);
  return () => _deliveredListeners.delete(cb);
}

type Undelivered = { buffered: GpsPoint[]; batches: OutboxEntry[] };

/** Points of one account that the server has not confirmed. */
function undeliveredOf(storage: GpsStorageAdapter, owner: number | null): Undelivered {
  if (owner == null) return { buffered: [], batches: [] };
  return {
    buffered: loadBuffer(storage).filter((p) => p.user_id === owner),
    batches: loadOutbox(storage).filter(
      (e) => e.state !== 'acked' && ownerOfOutboxEntry(e) === owner,
    ),
  };
}

/** The ride being recorded or paused. */
function currentRideId(storage: GpsStorageAdapter): number | null | undefined {
  const state = loadTrackingState(storage);
  return state?.isTracking || state?.isPaused ? state.activityId : undefined;
}

/**
 * Does this account have a stopped ride that is not delivered and finished?
 * Points of the ride being recorded (or paused) do not count: the background
 * sync sends those.
 */
function hasUndeliveredRide(
  storage: GpsStorageAdapter,
  owner: number,
  { buffered, batches }: Undelivered = undeliveredOf(storage, owner),
  finalizations = loadPendingFinalizations(storage),
): boolean {
  if (finalizations.some((e) => ownerOfFinalization(storage, e) === owner)) {
    return true;
  }
  const current = currentRideId(storage);
  return (
    buffered.some((p) => p.activity_id !== current) ||
    batches.some((e) => (e.activity_id ?? e.points[0]?.activity_id) !== current)
  );
}

/**
 * Does a point of the running ride wait longer than it should? While riding there is
 * always a point or two waiting for the next batch; that is normal.
 *
 * Counted from when the oldest unsent point was first seen waiting, not from its GPS time:
 * a ride may open with a position the phone remembers from long ago (#556). The moment is
 * stored, so it outlives the process, and by two clocks: the phone's can be changed, and
 * the GPS one is not known before a fresh position. The shorter wait is the true one; a
 * clock turned back tells nothing.
 */
function isRunningRideLate(storage: GpsStorageAdapter, { buffered, batches }: Undelivered): boolean {
  const current = currentRideId(storage);
  let oldest = Infinity;
  for (const points of [buffered, ...batches.map((e) => e.points)]) {
    for (const p of points) if (p.activity_id === current) oldest = Math.min(oldest, p.seq ?? 0);
  }
  if (current == null || oldest === Infinity) return false;

  const point = `${current}:${oldest}`;
  const now = { phone: Date.now(), gps: gpsNow() };
  const since = parseJson<(typeof now & { point: string }) | null>(
    storage.getString(GPS_STORAGE_KEYS.WAITING_SINCE),
    null,
  );
  if (since?.point !== point || !Number.isFinite(since.phone + since.gps)) {
    storage.set(GPS_STORAGE_KEYS.WAITING_SINCE, JSON.stringify({ point, ...now }));
    return false;
  }
  const waits = [now.phone - since.phone, now.gps - since.gps].filter((ms) => ms >= 0);
  // Just back on the screen: what waited there for the rarer batch is being sent now.
  const justBack = now.phone >= _backOnScreenAt && now.phone - _backOnScreenAt < BATCH_INTERVAL_MS;
  const overdue = DELIVERY_OVERDUE_MS + (justBack ? HIDDEN_BATCH_INTERVAL_MS : 0);
  return waits.length > 0 && Math.min(...waits) > overdue;
}

/**
 * Keep delivering stopped rides of the signed-in account until they are sent
 * and finished, without the app being reopened. STOP ends the background sync,
 * so without this a server error at that moment left the ride waiting for the
 * rider. One request per ride and step in each attempt; the gaps between the
 * attempts and the server's Retry-After are kept by startSessionRetry. Ends
 * with the session it was started in: nothing is sent for the next account.
 */
function continueDelivery(): void {
  const storage = getGpsStorage();
  if (!storage) return;
  // WorkManager goes on with it when the app is closed, also before the server has confirmed
  // the account (a ride stopped without coverage).
  const owner = getActiveGpsOwner();
  if (owner != null) {
    if (hasUndeliveredRide(storage, owner)) scheduleRideDelivery();
    else cancelRideDelivery();
  }
  const ctx = captureGpsDeliveryContext();
  if (!ctx || !hasUndeliveredRide(storage, ctx.owner)) return;
  if (_deliveryRetry?.epoch === ctx.epoch) return;
  _deliveryRetry?.stop();

  const serverWait = () =>
    Math.min(
      Math.max(serverWaitLeftMs(), getGpsSyncStatus().pauseUntil - Date.now(), 0),
      DELIVERY_RETRY_MAX_WAIT_MS,
    );
  const retry = {
    epoch: ctx.epoch,
    stop: startSessionRetry(
      async () => {
        if (isGpsDeliveryContextCurrent(ctx)) {
          await flushGpsUploadQueues(MAX_RETRIES);
          await retryPendingFinalization(1);
        }
        if (isGpsDeliveryContextCurrent(ctx)) {
          if (hasUndeliveredRide(storage, ctx.owner)) return serverWait();
          clearRecoveryFlagIfDone(storage);
          cancelRideDelivery();
          _deliveredListeners.forEach((cb) => cb());
        }
        if (_deliveryRetry === retry) _deliveryRetry = null;
        return null;
      },
      serverWait(),
      { label: '[GPS] delivery retry', maxGapMs: DELIVERY_RETRY_MAX_GAP_MS },
    ),
  };
  _deliveryRetry = retry;
}

export { createSessionWithDurability } from './sessionDurability';
export { processGpsOutbox, uploadBufferSnapshot } from './gpsSyncUpload';

let _syncInterval: ReturnType<typeof setInterval> | null = null;
let _netInfoUnsubscribe: (() => void) | null = null;
let _appStateSubscription: { remove: () => void } | null = null;
let _backOnScreenAt = -Infinity;
let _lastSendAt = -Infinity;
let _hiddenSend: Promise<void> | null = null;

/** Send what waits from the running ride. */
function sendRide(): Promise<void> {
  _lastSendAt = Date.now();
  return flushGpsUploadQueues();
}

/**
 * The same with the app off the screen. React Native then stops its timers and lets them run
 * only while a position is being recorded, so the recording asks for it too (#650). Nobody may
 * wait for this: the next position must not depend on the server. One sending at a time. What
 * ends a request without an answer is the time limit of Android's own HTTP client, not a JS timer.
 */
function sendRideWhileHidden(): void {
  if (!_syncInterval || AppState.currentState !== 'background') return;
  if (_hiddenSend || isGpsUploadInFlight()) return;
  // Negative: the device clock was moved back.
  const elapsed = Date.now() - _lastSendAt;
  // The server repeats a lost answer with the renewed token for a minute only.
  const gap = isRefreshAnswerLost() ? BATCH_INTERVAL_MS : HIDDEN_BATCH_INTERVAL_MS;
  if (elapsed >= 0 && elapsed < gap) return;
  _hiddenSend = sendRide()
    .catch((error) => firebaseCapture(error, 'GPS_HIDDEN_SEND_FAILED'))
    .finally(() => {
      _hiddenSend = null;
    });
}

function subscribeNetInfoReconnect(): void {
  if (_netInfoUnsubscribe) return;
  _netInfoUnsubscribe = NetInfo.addEventListener((state) => {
    if (state.isConnected && state.isInternetReachable !== false) {
      void sendRide();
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
    } else if (next === 'active' && _syncInterval) {
      // After STOP there is nothing to resume; continueDelivery has its own wake-up.
      _backOnScreenAt = Date.now();
      subscribeNetInfoReconnect();
      void sendRide();
    }
  });
}

export function startGpsBackgroundSync(): void {
  if (!_syncInterval) {
    _syncInterval = setInterval(() => {
      // A rider who stands gets no positions, and the phone may restart meanwhile (#875).
      const storage = getGpsStorage();
      if (storage) noteOpenRideTime(storage);
      if (AppState.currentState === 'background') sendRideWhileHidden();
      else void sendRide();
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
  _deliveryRetry?.stop();
  _deliveryRetry = null;
}

/**
 * Rides whose numbering this very process began, with the last number it gave: nobody else has
 * used the next one, and it is known also when the note about it in the store is damaged.
 */
const _numberedHere = new Map<number, number>();

/** Was the task started by this very process, and not brought back by Android? */
let _taskStartedHere = false;
let _keepsAppOpen = false;

/**
 * For a task of an app that Android started without a screen: may this event stay unfinished,
 * so that the app is not closed under the rider (see the location task below, #493)? Only one
 * event, of whichever task, is held.
 */
export function holdAppStartedInBackground(): boolean {
  if (Platform.OS !== 'android' || _keepsAppOpen) return false;
  _keepsAppOpen = true;
  return true;
}

/**
 * Android may start the app in the background only to hand over a position. Two
 * seconds after the last event is finished expo-task-manager then closes that
 * app, also when the rider has opened it meanwhile: the screen stays white, or
 * it works but never receives a position again (#493). One event that is never
 * finished prevents it. Later events are finished as usual.
 */
TaskManager.defineTask(LOCATION_TASK_NAME, async (event) => {
  const keepOpen = Platform.OS === 'android' && !_taskStartedHere && !_keepsAppOpen;
  noteTaskEvent(event, keepOpen ? 'came, will be held' : 'came');
  if (!keepOpen) return recordThenFreeMap(event);
  _keepsAppOpen = true;
  try {
    await recordThenFreeMap(event);
  } catch (error) {
    firebaseCapture(error, 'BACKGROUND_LOCATION_TASK_ERROR');
  }
  return new Promise<void>(() => undefined);
});

/** This run of JS: a reload begins a new one in the same process. */
const JS_RUN = Math.random().toString(36).slice(2, 8);

/**
 * Which run of JS got which event of Android, and what became of it (#973): an event held by a run
 * that is gone may keep the timers of the next one still. Only names and numbers of events, no place.
 * In a release build only: that is what the trials run.
 */
function noteTaskEvent(event: { data?: unknown; executionInfo?: { eventId?: string } }, what: string): void {
  if (__DEV__) return;
  const { delivery } = (event.data ?? {}) as { delivery?: number };
  console.info(`[GPS EVENT] run=${JS_RUN} id=${event.executionInfo?.eventId ?? '-'} delivery=${delivery ?? '-'} ${what}`);
}

/**
 * The timers stand behind a dark screen, so a position is what takes the marker of a map that is
 * gone away (#719). Only after the recording, whose result, also an error, stays as it is.
 */
async function recordThenFreeMap(event: TaskManager.TaskManagerTaskBody): Promise<void> {
  let outcome: SaveOutcome = 'failed';
  const arrivalEpoch = getGpsRecordingEpoch();
  const arrival: { ride: RecordingRide | null } = { ride: null };
  try {
    outcome = await recordLocations(event, (ride) => { arrival.ride = ride; });
  } finally {
    noteTaskEvent(event, outcome);
    try {
      releaseIfDue();
    } catch {
      // The map is never a reason to lose a ride.
    }
    try {
      const { locations } = (event.data ?? {}) as { locations?: Position[] };
      const current = recordingRide();
      const arrived = arrival.ride;
      const same = arrived && current && arrivalEpoch === getGpsRecordingEpoch() &&
        current.id === arrived.id && current.owner === arrived.owner && current.key === arrived.key &&
        current.sinceMs === arrived.sinceMs && (outcome === 'stored' || outcome === 'refused');
      // Keep watcher maintenance alive for the current ride, but never feed it
      // raw positions belonging to the former account/leg.
      positionWatcher()?.(recordingRide, same ? locations ?? [] : []);
    } catch {
      // Nor is whoever looks at the positions (#933).
    }
  }
}

/** The ride being recorded, whoever is signed in; null on pause and after STOP. Only reads the store. */
export function recordingRide(): RecordingRide | null {
  const storage = getGpsStorage();
  const state = storage && loadTrackingState(storage);
  if (!storage || !state?.activityId || state.userId == null || !state.isTracking || state.isPaused || !ownerMayRecord(storage, state)) return null;
  if (peekPendingFinalizations(storage).some((e) => e.activity_id === state.activityId)) return null;
  const sinceMs = state.recordingSince?.wallMs ?? null;
  return { id: state.activityId, owner: state.userId, sinceMs, key: rideKey(storage, state) };
}

/**
 * The process ended after the end of the ride was recorded and before GPS was off: Android
 * then brings the task back for nothing, and the rider has no ride left to end.
 */
async function stopLeftoverProducer(storage: GpsStorageAdapter): Promise<void> {
  if (!_taskStartedHere) await stopProducerIfIdle(storage, 'GPS_LOCATION_STOP_FAILED');
}

/** `refused`: the filter took none of the positions; `no ride`: a pause, an ended ride or no positions. */
type SaveOutcome = 'stored' | 'refused' | 'no ride' | 'failed';

async function recordLocations({
  data,
  error,
}: Pick<TaskManager.TaskManagerTaskBody, 'data' | 'error'>,
  onArrival?: (ride: RecordingRide) => void,
): Promise<SaveOutcome> {
  if (error) {
    firebaseCapture(error, 'BACKGROUND_LOCATION_TASK_ERROR');
    return 'failed';
  }

  if (_ownerStopRequired) {
    await stopProducerForOwnerBoundary();
    return 'no ride';
  }
  const arrivalEpoch = getGpsRecordingEpoch();
  const arrivedWallMs = Date.now();
  const existingStorage = getGpsStorage();
  // A queued callback must never follow the shared slot into another ride/leg.
  let arrivedState: TrackingState | null;
  try {
    arrivedState = existingStorage && loadTrackingState(existingStorage);
  } catch (error) {
    // A restart may have lost the memory fence but not its durable note.
    if (existingStorage) {
      try {
        if (storedOwnerBoundary(existingStorage)?.explicitLoss) void stopProducerForOwnerBoundary().catch(() => undefined);
      } catch { /* an unrelated unreadable store is not evidence of an owner change */ }
    }
    throw error;
  }
  const arrivedSlot = existingStorage && arrivedState?.activityId ? {
      id: arrivedState.activityId, owner: arrivedState.userId,
      key: rideKey(existingStorage, arrivedState), sinceMs: arrivedState.recordingSince?.wallMs ?? null,
    } : null;
  if (arrivedSlot && arrivedSlot.owner != null && arrivedState?.isTracking && !arrivedState.isPaused &&
      existingStorage && ownerMayRecord(existingStorage, arrivedState)) {
    onArrival?.({ ...arrivedSlot, owner: arrivedSlot.owner });
  }
  const storage = await initializeGpsStorage();
  if (!storage) {
    firebaseCapture(new Error('Durable encrypted GPS storage unavailable'), 'GPS_STORAGE_UNAVAILABLE');
    return 'failed';
  }
  // Before any new position, see `PressedStop`.
  const finishing = finishPressedStop(storage);
  if (finishing) await finishing;
  // One of them still takes what waited before it: this one comes after it.
  while (_catchingUp) await _catchingUp;
  if (reconcileOwnerBoundary(storage)) await stopProducerIfIdle(storage, 'GPS_LOCATION_SUSPEND_STOP_FAILED');

  const sameArrivalSlot = (state: TrackingState | null): state is TrackingState => Boolean(
    state?.activityId && arrivalEpoch === getGpsRecordingEpoch() && (arrivedSlot ? state.activityId === arrivedSlot.id && state.userId === arrivedSlot.owner &&
      rideKey(storage, state) === arrivedSlot.key && (state.recordingSince?.wallMs ?? null) === arrivedSlot.sinceMs :
      !existingStorage && (state.recordingSince?.wallMs ?? -Infinity) <= arrivedWallMs),
  );
  const stillRecording = (state: TrackingState | null): state is TrackingState => Boolean(
    sameArrivalSlot(state) && state.isTracking && !state.isPaused && ownerMayRecord(storage, state) &&
    (!existingStorage || Boolean(arrivedState?.isTracking && !arrivedState.isPaused)),
  );

  let outcome: SaveOutcome = 'no ride';
  if (data) {
    const given = data as GivenDelivery;
    const { locations, delivery: number, kept } = given;
    let state = loadTrackingState(storage);
    // Do not write loss notes, sequence numbers or other ride evidence for an
    // old callback that outlived its account or recording slot.
    if (state?.activityId && (!sameArrivalSlot(state) || !ownerMayRecord(storage, state))) return outcome;
    if (state?.activityId && verifiedFinalization(storage, state, _stop ?? storedStop(storage))) {
      noteLateAfterEnd(storage, state, given);
      normalizeStopIntent(storage);
      await stopLeftoverProducer(storage);
      return outcome;
    }
    if (state?.isPaused) {
      // The resume or the end takes it, if Android has it by then.
      if (given.late) noteNotRecorded(storage, state, given);
      return outcome;
    }
    if (!state?.isTracking) {
      noteLateAfterEnd(storage, state, given);
      await stopLeftoverProducer(storage);
      return outcome;
    }
    const activityId = state.activityId;
    if (activityId == null || !stillRecording(state)) return outcome;
    if (!existingStorage && state.userId != null) {
      onArrival?.({ id: activityId, owner: state.userId, key: rideKey(storage, state), sinceMs: state.recordingSince?.wallMs ?? null });
    }
    renumberAfterLoss(storage);
    state = loadTrackingState(storage);
    if (!stillRecording(state)) return outcome;
    // STOP was pressed and takes what waits: this one only if it came before that.
    if (pressedStop(storage, state)) {
      noteNotRecorded(storage, state, given);
      return outcome;
    }

    ensureBufferSchema(storage);
    noteRideTime(storage);
    locations.forEach(noteRecordedPosition);
    // First what came before it while no JS worked. When that fails, this one waits there too.
    if (typeof number === 'number') {
      try {
        const goesOn = (now: TrackingState) => stillRecording(now) && !pressedStop(storage, now);
        let waited: Waited | null = recordWaiting(storage, state, { beforeNumber: number, most: WAITING_TURN }, goesOn);
        if (waited.all) tellRecorded(waited.count);
        else {
          const rest = recordRest(storage, waited, { beforeNumber: number, most: WAITING_AT_ONCE }, goesOn);
          const settled = rest.then(() => undefined, () => undefined);
          _catchingUp = settled;
          try {
            waited = await rest;
          } finally {
            if (_catchingUp === settled) _catchingUp = null;
          }
        }
        if (!waited) {
          // A pause or STOP came in between and took it with the others, if Android has it.
          const latest = loadTrackingState(storage);
          if (sameArrivalSlot(latest) && ownerMayRecord(storage, latest)) noteNotRecorded(storage, latest, given);
          return outcome;
        }
        state = waited.state;
        if (!waited.all) {
          sendRideWhileHidden();
          return 'stored';
        }
      } catch (error) {
        // Recorded before those that wait, it would shut them out. But it waits only when it is kept too,
        // and not for ever: a gap is better than nothing at all from here on.
        if (!(error instanceof WaitingUnreadableError) || (kept && !isUnreadableForLong())) throw error;
        const current = loadTrackingState(storage);
        if (!stillRecording(current)) return outcome;
        state = current;
        noteRideIncomplete(storage, activityId, state.userId);
      }
    }
    const current = loadTrackingState(storage);
    if (!stillRecording(current) || pressedStop(storage, current)) return outcome;
    state = current;
    const guard = () => {
      if (!stillRecording(loadTrackingState(storage))) throw new Error('GPS recording owner or slot changed');
    };
    const recorded = recordDelivery(storage, state, { locations, number, kept }, guard);
    state = recorded.state;
    outcome = recorded.stored ? 'stored' : 'refused';
    if (recorded.numbers) {
      showRideNumbers(LOCATION_TASK_NAME, storage, state.accumulatedPausedMs ?? 0, recorded.numbers);
      // Notes since when the points wait, also while no screen is open.
      isRunningRideLate(storage, undeliveredOf(storage, state.userId));
    }
    // Only now, when the positions are stored.
    sendRideWhileHidden();
  }
  return outcome;
}

/** What Android hands over. Without its module there are only the positions. */
interface GivenDelivery {
  locations: Location.LocationObject[];
  delivery?: number;
  /** Android keeps it until `noteDeliverySaved`. */
  kept?: boolean;
  /** Writing it down took too long: Android did not know yet whether it keeps it. */
  late?: boolean;
  cameMs?: number;
  cameWallMs?: number;
}

/**
 * JS does not record this one: a pause or STOP came before it. If Android did not say that it keeps it,
 * the ride is incomplete until it is recorded after all, or proven to have come after STOP.
 */
function noteNotRecorded(
  storage: GpsStorageAdapter,
  state: TrackingState,
  { delivery: n, kept, cameMs, cameWallMs }: GivenDelivery,
): void {
  if (kept) return;
  if (n === undefined) return noteRideIncomplete(storage, state.activityId!, state.userId);
  // Android writes them in order and JS takes the oldest first, so this one was taken too.
  if (n <= lastNumberOf(storage, state)) return;
  noteRideDoubt(storage, state.activityId!, state.userId, { leg: legOfState(state), n, cameMs, cameWallMs });
}

/** JS hears of it only when the end is recorded, and nothing can add it to the ride any more. */
function noteLateAfterEnd(storage: GpsStorageAdapter, state: TrackingState | null, given: GivenDelivery): void {
  if (!given.late || !state?.activityId || given.delivery! <= lastNumberOf(storage, state)) return;
  if (_ended && matchesStop(storage, state, _ended) && isAfterStop(given, _ended)) return;
  noteRideIncomplete(storage, state.activityId, state.userId);
}

/** The positions of one call of Android; `came`: when, if it waited since. */
interface Delivery {
  locations: Position[];
  number?: number;
  /** Android keeps it, so it may come once more. */
  kept?: boolean;
  came?: { perfMs: number; wallMs: number };
}

/** Every position of it goes through the filter into the ride, and then Android may forget it. */
function recordDelivery(
  storage: GpsStorageAdapter,
  before: TrackingState,
  { locations, number, kept, came }: Delivery,
  guard?: () => void,
): { state: TrackingState; numbers: RideNumbers | null; stored: boolean } {
  guard?.();
  let state: TrackingState = before;
  let numbers: RideNumbers | null = null;
  let stored = false;
  const activityId = state.activityId!;
  const known = kept && number !== undefined;
  // Only the note for Android was lost.
  const again = known && number <= lastNumberOf(storage, state);
  if (!again) {
    state = noteLoss(storage, state, number);
    const delivery = newDelivery(locations, came?.perfMs);
    const from = known && state.delivered?.n === number ? state.delivered.at + 1 : 0;
    for (let at = from; at < locations.length; at += 1) {
      guard?.();
      const loc = locations[at]!;
      const held = state.heldPosition;
      let passedOver: Arrived | undefined;
      let clockWasBack = false;
      if (held && isHeldAfterGap(state)) {
        const decided = decideAfterGap(storage, state, held, loc);
        if (!decided) {
          _refusals?.push('undecided');
          continue;
        }
        ({ state, passedOver } = decided);
      } else if (held) {
        // It decides only if it can be recorded itself: a ride never ends without a point.
        const poor = !isAccurateEnough(loc);
        if (!poor) clockWasBack = isClockSetBack(state, held, loc);
        const older = loc.timestamp <= held.position.timestamp && !clockWasBack;
        if (poor || older || (!clockWasBack && tooSoonToDecide(state, loc, held))) {
          _refusals?.push(poor ? 'accuracy' : older ? 'monotonic_time' : 'undecided');
          continue;
        }
        // Left out together with the record of this position, in one write.
        if (!clockWasBack && wasBeforeStart(state, held, loc)) state = withoutHeld(state);
        else state = settleHeldPosition(storage, state);
        if (clockWasBack) state = afterHeldOnOtherClock(storage, state, held, loc);
      }
      // Not before: it is written with what this position itself changes.
      if (known) state = { ...state, delivered: { n: number, at } };
      // By a clock set back every position is from before the start.
      if (!clockWasBack && mayBeFromBeforeStart(storage, state, loc)) {
        state = holdPosition(storage, state, loc);
        stored = true;
        continue;
      }
      if (isFirstAfterGap(storage, state, loc)) {
        state = holdPosition(storage, state, loc);
        _heldAfterGap = { position: loc, delivery, wallMs: came?.wallMs ?? Date.now(), passedOver };
        // GPS is back: said at once. The way through the gap is not in the distance anyway.
        numbers = { distanceM: loadCurrentStats(storage).distanceM, speedMs: loc.coords.speed, gpsTimeMs: loc.timestamp };
        stored = true;
        continue;
      }
      const recorded = recordPosition(storage, state, activityId, loc, delivery, came?.wallMs, guard);
      state = recorded.state;
      numbers = recorded.numbers ?? numbers;
      if (recorded.numbers) stored = true;
    }
    noteDealtWith(storage, state, number);
  }
  // A refused position is not a fault of the saving: it works, and GPS is poor or stands still.
  noteDeliverySaved(state.recordingSince?.wallMs, number);
  return { state, numbers, stored };
}

/** So many with one position that comes; it waits then for its turn as well. */
const WAITING_AT_ONCE = 100;

/**
 * So many without a break. Each point rewrites the list of the points not sent yet, which took up to
 * 66 ms on an emulator: a touch then waits for much less than the 900 ms that end a ride.
 */
const WAITING_TURN = 5;

/** A delivery is taking those that waited before it; the next deliveries wait for it. */
let _catchingUp: Promise<void> | null = null;

/** So long at most, or a phone that does not answer would hold STOP. */
const BREAK_MS = 1_000;

/**
 * A touch and the screen go first. An answer of the phone, and a timer only as the limit: timers may
 * stand behind a dark screen.
 */
async function letOthersRun(): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, BREAK_MS);
  });
  try {
    await Promise.race([Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME), limit]);
  } catch {
    // Only the break matters.
  } finally {
    clearTimeout(timer);
  }
}

/** So long the positions wait for those before them that Android cannot read. */
const UNREADABLE_MS = 60_000;
let _unreadableSinceMs: number | null = null;

const isUnreadableForLong = () =>
  _unreadableSinceMs !== null && monotonicNowMs() - _unreadableSinceMs >= UNREADABLE_MS;

/** The store, and whether it has refused anything: that is never the fault of what was to be stored. */
function watchStore(storage: GpsStorageAdapter): GpsStorageAdapter & { refused: boolean } {
  const watched = {
    refused: false,
    getString: (key: string) => trying(() => storage.getString(key)),
    set: (key: string, value: string) => trying(() => storage.set(key, value)),
    delete: (key: string) => trying(() => storage.delete(key)),
  };
  function trying<T>(work: () => T): T {
    try {
      return work();
    } catch (error) {
      watched.refused = true;
      throw error;
    }
  }
  return watched;
}

/**
 * The deliveries that Android kept because JS was dead or could not store them (#973), in order and
 * up to `beforeNumber`: into the same ride and stretch, through the same filter. The time of each is
 * when it came. Throws when one cannot be stored or read; it and all after it go on waiting.
 */
function recordWaiting(
  storage: GpsStorageAdapter,
  before: TrackingState,
  { beforeNumber = Infinity, most = Infinity }: WaitingLimits = {},
  goesOn?: (state: TrackingState) => boolean,
): Waited {
  let state = before;
  const ride = rideKey(storage, state);
  const sinceMs = state.recordingSince?.wallMs;
  const stop = pressedStop(storage, state);
  const leg = legOfState(state);
  const recorded = (n: number) => settleRideDoubts(storage, (doubt, ride) =>
    ride.activityId === before.activityId && ride.owner === before.userId && doubt.leg === leg && doubt.n === n);
  // JS may have died right after it recorded that one.
  recorded(lastNumberOf(storage, state));
  const allowed = () => {
    if (!goesOn) return true;
    const latest = loadTrackingState(storage);
    return latest != null && goesOn(latest);
  };
  let count = 0;
  while (count < most) {
    if (!allowed()) return { state, all: false, count };
    const last = Math.max(lastNumberOf(storage, state), stop?.passed ?? 0);
    let waiting: ReturnType<typeof takeWaitingDelivery>;
    try {
      waiting = takeWaitingDelivery(sinceMs, ride, last, beforeNumber);
      _unreadableSinceMs = null;
    } catch (error) {
      _unreadableSinceMs ??= monotonicNowMs();
      throw error;
    }
    if (!waiting || !(waiting.number > last)) break;
    if (!allowed()) {
      if (!waiting.lost) putBackDelivery(sinceMs, ride, waiting.number);
      return { state, all: false, count };
    }
    if (waiting.lost) {
      const lost = waiting.number;
      // Only its number is left. JS has got it too, with the time: from after STOP, as all that follow.
      if (stop && hasRideDoubt(storage, (doubt, ride) =>
        ride.activityId === before.activityId && ride.owner === before.userId &&
        doubt.leg === leg && doubt.n === lost && isAfterStop(doubt, stop))) {
        return { state, all: true, count };
      }
      state = noteLostDelivery(storage, state, waiting.number);
      count += 1;
      continue;
    }
    const when = stop ? whenCame(waiting, stop) : 'before';
    if (when !== 'before') {
      putBackDelivery(sinceMs, ride, waiting.number);
      // Android numbers them in order, so all that follow came after STOP too.
      if (when === 'after') return { state, all: true, count };
      // It stays with Android, encrypted, and the ride says that something is missing.
      console.info(`[GPS] waiting delivery ${waiting.number} refused: unknown_time`);
      noteRideIncomplete(storage, state.activityId!, state.userId);
      stop!.passed = waiting.number;
      count += 1;
      continue;
    }
    // Between the pause and the moment GPS was off: not a part of the ride.
    const late = Boolean(state.isPaused && waiting.cameWallMs > (state.pausedWallMs ?? Infinity));
    const store = watchStore(storage);
    _refusals = [];
    try {
      state = recordDelivery(store, state, {
        locations: late ? [] : waiting.locations,
        number: waiting.number,
        kept: true,
        // The clock of the boot begins anew with the phone: a later reading is one of before that.
        came: { perfMs: Math.min(waiting.cameMs, monotonicNowMs()), wallMs: waiting.cameWallMs },
      }, goesOn ? () => {
        if (!allowed()) throw new Error('GPS recording owner or slot changed');
      } : undefined).state;
      // JS has it and it is not in the ride: a trial has to tell that from a loss. Never a place.
      if (late) _refusals.push('after_pause');
      if (_refusals.length > 0) console.info(`[GPS] waiting delivery ${waiting.number} refused: ${_refusals.join(' ')}`);
    } catch (error) {
      if (store.refused || goesOn) putBackDelivery(sinceMs, ride, waiting.number);
      throw error;
    } finally {
      _refusals = null;
    }
    recorded(waiting.number);
    count += 1;
  }
  return { state, all: count < most, count };
}

interface WaitingLimits {
  beforeNumber?: number;
  most?: number;
}

/** `all`: no more of them wait. */
interface Waited {
  state: TrackingState;
  all: boolean;
  count: number;
}

/** Why positions of the waiting delivery being recorded are not in the ride; null: nobody asks. */
let _refusals: string[] | null = null;

/** One clock gets corrected by a few seconds; a restart of the phone makes a far greater difference. */
const SAME_BOOT_MS = 30_000;

/**
 * Before or after the press of STOP. The clock of the phone's boot tells it, but it begins anew with the
 * phone; how far it is from the phone clock tells the boots apart. That clock may have been set too,
 * and then nobody knows.
 */
function whenCame(
  { cameMs, cameWallMs }: { cameMs: number; cameWallMs: number },
  { press, here }: PressedStop,
): 'before' | 'after' | 'unknown' {
  const { ms, sinceBoot } = press.mono;
  if (!sinceBoot) return here ? 'before' : 'unknown';
  const isBootOfPress = (wallMs: number, bootMs: number) => Math.abs(wallMs - bootMs - (press.wallMs - ms)) <= SAME_BOOT_MS;
  if (isBootOfPress(cameWallMs, cameMs)) return cameMs > ms ? 'after' : 'before';
  const now = readMonotonic();
  if (!here && !(now.sinceBoot && now.ms >= ms && isBootOfPress(Date.now(), now.ms))) return 'unknown';
  // The phone has not restarted since the press: a later reading than now is one of an earlier boot.
  if (cameMs <= ms || cameMs > now.ms) return 'before';
  return cameWallMs > press.wallMs ? 'after' : 'unknown';
}

/**
 * What still waits after the first turn, `WAITING_TURN` at a time. In between anything may happen to
 * the ride, so each turn reads it anew. Null: it is another stretch now, its end is recorded, or it
 * does not go on as `goesOn` wants.
 */
async function recordRest(
  storage: GpsStorageAdapter,
  first: Waited,
  { most = Infinity, ...limits }: WaitingLimits,
  goesOn: (state: TrackingState) => boolean,
): Promise<Waited | null> {
  const ride = rideKey(storage, first.state);
  const leg = legOfState(first.state);
  let { count } = first;
  try {
    for (;;) {
      await letOthersRun();
      const state = loadTrackingState(storage);
      if (
        !state?.activityId ||
        state.activityId !== first.state.activityId || state.userId !== first.state.userId ||
        rideKey(storage, state) !== ride ||
        legOfState(state) !== leg ||
        verifiedFinalization(storage, state, _stop ?? storedStop(storage)) ||
        !goesOn(state)
      ) {
        return null;
      }
      const turn = recordWaiting(storage, state, { ...limits, most: Math.min(WAITING_TURN, most - count) }, goesOn);
      count += turn.count;
      if (turn.all || count >= most) return { ...turn, count };
    }
  } finally {
    tellRecorded(count);
  }
}

function tellRecorded(count: number): void {
  if (count > 0) console.info(`[GPS] ${count} waiting deliveries recorded`);
}

/**
 * STOP was pressed: first what a dead JS left, in turns, so that the screen can say that the ride is
 * being ended. The ride goes on until its end is recorded, so a STOP that fails finds it as it was.
 * Null: there is nothing to wait for.
 */
function catchUpBeforeEnd(storage: GpsStorageAdapter): Promise<void> | null {
  try {
    const open = loadTrackingState(storage);
    if (!isOpen(open) || verifiedFinalization(storage, open, _stop ?? storedStop(storage))) return null;
    renumberAfterLoss(storage);
    ensureBufferSchema(storage);
    const first = recordWaiting(storage, loadTrackingState(storage)!, { most: WAITING_TURN });
    if (first.all) {
      tellRecorded(first.count);
      return null;
    }
    return recordRest(storage, first, {}, isOpen).then(
      () => undefined,
      (error) => console.warn('[GPS] waiting deliveries not recorded', errorName(error)),
    );
  } catch {
    // `recordAllWaiting` tries once more, and notes what is missing.
    return null;
  }
}

/** So many without a break: nothing is stored for them. */
const FORGET_TURN = 25;

/**
 * The end is recorded: Android may forget what came after the press of STOP. Before GPS is off, as
 * Android then closes this stretch; it goes on giving positions until then.
 */
async function forgetAfterEnd(storage: GpsStorageAdapter, stop: PressedStop): Promise<void> {
  try {
    const state = loadTrackingState(storage);
    const activityId = state && matchesStop(storage, state, stop) ? state.activityId : null;
    const last = parseJson<LastDelivery | null>(storage.getString(GPS_STORAGE_KEYS.LAST_DELIVERY), null);
    let after = Math.max(activityId && last?.leg === stop.leg ? last.n : 0, stop.passed ?? 0);
    // Android numbers them in order: all that follow one from after STOP came after it too.
    let isAfter = false;
    for (let n = 1; ; n += 1) {
      const waiting = takeWaitingDelivery(stop.leg, stop.ride, after, Infinity);
      if (!waiting || !(waiting.number > after)) return;
      isAfter ||= !waiting.lost && whenCame(waiting, stop) === 'after';
      if (waiting.lost || isAfter) noteDeliverySaved(stop.leg, waiting.number);
      else {
        putBackDelivery(stop.leg, stop.ride, waiting.number);
        // Android wrote it down only when the ride had been counted.
        if (activityId) noteRideIncomplete(storage, activityId, state!.userId);
      }
      after = waiting.number;
      if (n % FORGET_TURN === 0) await letOthersRun();
    }
  } catch {
    // They stay encrypted, and nothing takes them into the ride.
  }
}

/** It is not coming any more: said in the ride for good, also when no position follows that could show it. */
function noteLostDelivery(storage: GpsStorageAdapter, before: TrackingState, number: number): TrackingState {
  const state: TrackingState = { ...before, lossPending: true };
  storage.set(GPS_STORAGE_KEYS.TRACKING_STATE, JSON.stringify(state));
  noteRideIncomplete(storage, state.activityId!, state.userId);
  noteDealtWith(storage, state, number);
  noteDeliverySaved(state.recordingSince?.wallMs, number);
  return state;
}

/**
 * All that still waits, before the stretch ends (`pause`: also a sign-out; `end`: STOP or another ride)
 * or the next one begins (`resume`). An end comes also when this fails: then they stay encrypted, for
 * this account and ride. After a pause the resume takes them, and it is refused while the store takes
 * nothing. When no later step can take them any more, the ride is noted as incomplete.
 */
function recordAllWaiting(
  storage: GpsStorageAdapter,
  state: TrackingState,
  at: 'pause' | 'resume' | 'end',
): TrackingState {
  if (!state.activityId || !(state.isTracking || state.isPaused)) return state;
  let next = state;
  let missing = false;
  try {
    // The end of the ride is recorded: nothing may be added.
    if (verifiedFinalization(storage, state, _stop ?? storedStop(storage))) return state;
    renumberAfterLoss(storage);
    ensureBufferSchema(storage);
    const waited = recordWaiting(storage, loadTrackingState(storage) ?? state);
    next = waited.state;
    tellRecorded(waited.count);
  } catch (error) {
    console.warn('[GPS] waiting deliveries not recorded', errorName(error));
    if (at === 'resume' && !(error instanceof WaitingUnreadableError)) throw error;
    missing = at !== 'pause';
    next = loadTrackingState(storage) ?? state;
  }
  // A loss that no later position has shown: the next stretch would forget it.
  if (missing || next.lossPending) {
    try {
      noteRideIncomplete(storage, state.activityId, state.userId);
    } catch (error) {
      console.warn('[GPS] missing positions not noted', errorName(error));
    }
  }
  return next;
}

/** The last delivery of this stretch that was dealt with, or 0. */
function lastNumberOf(storage: GpsStorageAdapter, state: TrackingState): number {
  const last = parseJson<LastDelivery | null>(storage.getString(GPS_STORAGE_KEYS.LAST_DELIVERY), null);
  return last?.leg === legOfState(state) ? last.n : 0;
}

/** Of one stretch of recording, as `legOf` in rideNotification.ts. */
type LastDelivery = { leg: number; n: number };

/**
 * Were deliveries of positions lost since the last one that was dealt with (#973)? Android numbers
 * them, one after another, and a new process begins far above: then nobody knows whether something
 * was lost, so it counts as lost too. The way to the next recorded position is then told apart like
 * a gap, however short, and never added to the ride as if it were recorded. The server does not know
 * of it: in the track it checks the distance against, a gap begins at 90 s.
 */
function noteLoss(storage: GpsStorageAdapter, state: TrackingState, n: unknown): TrackingState {
  if (typeof n !== 'number') return state;
  const last = parseJson<LastDelivery | null>(storage.getString(GPS_STORAGE_KEYS.LAST_DELIVERY), null);
  // The first delivery of a stretch has nothing before it. The same one twice: nothing was lost.
  const lost = last?.leg === legOfState(state) ? n !== last.n && n !== last.n + 1 : state.lastCoord != null;
  if (!lost || state.lossPending) return state;
  const next: TrackingState = { ...state, lossPending: true };
  // Before the positions: a process that ends among them must not forget it.
  storage.set(GPS_STORAGE_KEYS.TRACKING_STATE, JSON.stringify(next));
  return next;
}

/** After the positions: a delivery that broke off in the middle counts as lost. */
function noteDealtWith(storage: GpsStorageAdapter, state: TrackingState, n: unknown): void {
  if (typeof n !== 'number') return;
  storage.set(GPS_STORAGE_KEYS.LAST_DELIVERY, JSON.stringify({ leg: legOfState(state), n } satisfies LastDelivery));
}

const legOfState = (state: TrackingState) => state.recordingSince?.wallMs ?? 0;

type RideNumbers = Parameters<typeof showRideNumbers>[3];
type Position = HeldPosition['position'];

/**
 * A phone may open a ride with a position it remembers from before the start (#561).
 * The way from there is not a part of the ride. But a position that looks old may as
 * well be fresh on a phone whose clock is fast, so the first one that does is held
 * until the next one tells which it is. Held means stored with the ride, without a
 * number. Whenever it cannot be told, the position is recorded.
 */
const BEFORE_START_MS = 10_000;
/** Less than the margin above, so that a clock changed meanwhile cannot decide. */
const CLOCK_CHANGED_MS = 5_000;
/** For this long after a start, a second position from before it does not decide either (#701). */
const OLD_POSITIONS_MS = 5_000;

function isAccurateEnough(loc: Position): boolean {
  return (loc.coords.accuracy ?? 5) <= DEFAULT_GPS_FILTER_PROFILE.maxAccuracyM;
}

/** The first position since the start or resume, and older than that by the phone clock. */
function mayBeFromBeforeStart(storage: GpsStorageAdapter, state: TrackingState, loc: Position): boolean {
  return (
    state.activityId != null &&
    state.recordingSince != null &&
    !state.lastCoord &&
    !loadFilterState(storage, state.activityId).lastAccepted &&
    isAccurateEnough(loc) &&
    state.recordingSince.wallMs - loc.timestamp > BEFORE_START_MS
  );
}

/** The phone clock and the other one still tell the same as at the start or resume. */
function isSameClock(since: ClockReading, now: ClockReading): boolean {
  // Also false after a restart of the app: the other clock then begins anew.
  return Math.abs(now.offsetMs - since.offsetMs) <= CLOCK_CHANGED_MS;
}

/** `recordingSince` read by this very process; the other clock of another one began anew. */
let _sinceHere: ClockReading | undefined;

/**
 * Was the phone clock set back while the held position waited (#899)? Every position after it then
 * has an earlier time than it, for as long as the clock was set back by. Only back: the other clock
 * stops while the phone sleeps, which looks like a clock set forward. A process that did not begin
 * the ride does not know the clock: an older position is reason enough to record the held one.
 */
function isClockSetBack(state: TrackingState, held: HeldPosition, loc: Position): boolean {
  const since = state.recordingSince;
  if (!since) return false;
  if (since.wallMs !== _sinceHere?.wallMs || since.offsetMs !== _sinceHere.offsetMs) {
    return loc.timestamp < held.position.timestamp;
  }
  return since.offsetMs - readClock().offsetMs > CLOCK_CHANGED_MS;
}

/**
 * The held position is recorded, and the next one has its time by another clock: nobody knows how
 * long the way between them took. When it is more than their error, the ride goes on as after a
 * pause: from this position, after the time of the held one, and that way is not counted (#899).
 */
function afterHeldOnOtherClock(
  storage: GpsStorageAdapter,
  state: TrackingState,
  held: HeldPosition,
  loc: Position,
): TrackingState {
  const filterState = loadFilterState(storage, state.activityId!);
  if (!movedBeyondError(asPoint(held.position, filterState), asPoint(loc, filterState))) return state;
  const next: TrackingState = { ...state, lastCoord: null, resumeSegmentBreakPending: true };
  // Stored before the next position: a process killed while it is recorded must not count that way.
  storage.set(GPS_STORAGE_KEYS.TRACKING_STATE, JSON.stringify(next));
  _filterStateByActivity.set(state.activityId!, gpsFilterStateAfterPause(filterState));
  return next;
}

/**
 * The phone may hand over two remembered positions in a row, or one twice with a newer
 * time (#701): the second must not make the first one look true. A phone with a fast
 * clock loses nothing but these first seconds, and the way is counted from the held one.
 */
function tooSoonToDecide(state: TrackingState, loc: Position, held: HeldPosition): boolean {
  const since = state.recordingSince;
  if (!since) return false;
  const now = readClock();
  if (!isSameClock(since, now) || now.wallMs - since.wallMs >= OLD_POSITIONS_MS) return false;
  // The same place again, with a newer time, is the remembered position handed over twice (#701).
  const samePlace =
    loc.coords.latitude === held.position.coords.latitude &&
    loc.coords.longitude === held.position.coords.longitude;
  return samePlace || since.wallMs - loc.timestamp > BEFORE_START_MS;
}

/**
 * Nobody receives a position before it is taken, so the phone clock is fast by at most
 * the delay of the next one. What the held one is older than the start beyond that is true.
 */
function wasBeforeStart(state: TrackingState, held: HeldPosition, next: Position): boolean {
  const since = state.recordingSince;
  if (!since) return false;
  const now = readClock();
  if (!isSameClock(since, now)) return false;
  const fastAtMost = now.wallMs - next.timestamp;
  return since.wallMs - held.position.timestamp - fastAtMost > BEFORE_START_MS;
}

/** A position as this process received it. */
interface Arrived {
  position: Position;
  delivery: PointDelivery;
  wallMs: number;
  /** The one that waited before it and was left out because of it. */
  passedOver?: Arrived;
}

/** The position held after a gap by this very process; another one knows only what is stored. */
let _heldAfterGap: Arrived | null = null;

/** The first position after a start or a resume has no last coordinate before it; one after a gap has. */
function isHeldAfterGap(state: TrackingState): boolean {
  return state.heldPosition != null && state.lastCoord != null;
}

/** As the filter compares it: with the time shifted after a clock set back. */
function asPoint(loc: Position, filterState: GpsFilterState) {
  return {
    timestamp: loc.timestamp / 1000 + (filterState.timeShiftS ?? 0),
    lat: loc.coords.latitude,
    lon: loc.coords.longitude,
    accuracy_m: loc.coords.accuracy ?? 5,
  };
}

/**
 * The first position after a gap may be in a wrong place (#876). Recorded at once, it would add
 * a false way, and the true ones after it would be refused as too far from it. So it is held
 * until the next one, if it would be recorded at all.
 */
function isFirstAfterGap(storage: GpsStorageAdapter, state: TrackingState, loc: Position): boolean {
  if (state.activityId == null || !state.lastCoord || !isAccurateEnough(loc)) return false;
  const filterState = loadFilterState(storage, state.activityId);
  const last = filterState.lastAccepted;
  const point = asPoint(loc, filterState);
  return last != null && isRecordingGap(last, point) && !isTooFast(last, point);
}

/**
 * The next position after the held one. When nobody rides from there to here in that time, but
 * the way from the last point before the gap is possible, the held one is left out. Otherwise it
 * is recorded. Null: this position decides nothing.
 */
function decideAfterGap(
  storage: GpsStorageAdapter,
  state: TrackingState,
  held: HeldPosition,
  loc: Position,
): { state: TrackingState; passedOver?: Arrived } | null {
  if (!isAccurateEnough(loc)) return null;
  const laterS = (loc.timestamp - held.position.timestamp) / 1000;
  const { minTimeDeltaS, clockSkewS } = DEFAULT_GPS_FILTER_PROFILE;
  // The same one again: refused whatever is decided.
  if (laterS < minTimeDeltaS && laterS > -clockSkewS) return null;

  const filterState = loadFilterState(storage, state.activityId!);
  const last = filterState.lastAccepted;
  const tooFastFrom = (from: Position) => isTooFast(asPoint(from, filterState), asPoint(loc, filterState));
  // An older one may be a clock set back: that is for the filter, and it needs the held one recorded.
  if (laterS > 0 && last && tooFastFrom(held.position)) {
    const here = arrivedHere(held);
    const before = here?.passedOver;
    if (before && !tooFastFrom(before.position)) {
      // Two agree against the held one: it was the wrong one, not the one before it.
      _heldAfterGap = before;
      _refusals?.push('held_left_out');
      return { state: settleHeldPosition(storage, { ...state, heldPosition: { ...held, position: before.position } }) };
    }
    if (!isTooFast(last, asPoint(loc, filterState))) {
      // Left out together with the record of this position, or of the note about it, in one write.
      return { state: withoutHeld(state), passedOver: here && { ...here, passedOver: undefined } };
    }
  }
  return { state: settleHeldPosition(storage, state) };
}

function arrivedHere(held: HeldPosition): Arrived | undefined {
  return _heldAfterGap?.position.timestamp === held.position.timestamp ? _heldAfterGap : undefined;
}

/** The held position is left out: what was lost before it is then lost before the next one. */
function withoutHeld(state: TrackingState): TrackingState {
  _refusals?.push('held_left_out');
  return { ...state, heldPosition: undefined, lossPending: state.lossPending || state.heldPosition?.loss };
}

function holdPosition(storage: GpsStorageAdapter, state: TrackingState, loc: Position): TrackingState {
  const activityId = state.activityId!;
  const next: TrackingState = {
    ...state,
    lossPending: undefined,
    heldPosition: {
      position: { coords: loc.coords, timestamp: loc.timestamp },
      nextSeq: peekNextPointSeq(storage, activityId),
      segmentBreak: Boolean(state.resumeSegmentBreakPending),
      loss: state.lossPending,
    },
  };
  storage.set(GPS_STORAGE_KEYS.TRACKING_STATE, JSON.stringify(next));
  // Whichever is recorded first gets a number named after its own time, the same one
  // if the phone loses power and this is decided again.
  if (!isHeldAfterGap(next)) _numberedHere.delete(activityId);
  return next;
}

/** Nothing more will tell how old the held position is: record it, unless that was done. */
function settleHeldPosition(storage: GpsStorageAdapter, state: TrackingState): TrackingState {
  const { heldPosition: held, ...rest } = state;
  const activityId = state.activityId;
  if (!held || activityId == null) return state;
  // The process ended between the record and the end of the note about it.
  if (peekNextPointSeq(storage, activityId) > held.nextSeq) {
    storage.set(GPS_STORAGE_KEYS.TRACKING_STATE, JSON.stringify(rest));
    return rest;
  }
  const afterGap = isHeldAfterGap(state);
  const filterState = loadFilterState(storage, activityId);
  // It may know the next position, whose record the end of the process prevented.
  if (!afterGap || !filterState.lastAccepted || filterState.lastAccepted.timestamp >= asPoint(held.position, filterState).timestamp) {
    _filterStateByActivity.set(activityId, gpsFilterStateForHeld(filterState));
  }
  const asHeld = {
    ...rest,
    resumeSegmentBreakPending: held.segmentBreak ?? rest.resumeSegmentBreakPending,
    lossPending: held.loss,
  };
  // After a gap it is recorded as if at once, when it came: that is when a stop may have begun.
  const here = afterGap ? arrivedHere(held) : undefined;
  const cameAtMs = afterGap ? (here?.wallMs ?? held.position.timestamp) : undefined;
  const settled = recordPosition(storage, asHeld, activityId, held.position, here?.delivery, cameAtMs).state;
  // Another process may have recorded it and sent what followed before the power was lost.
  if (!here) _numberedHere.delete(activityId);
  if (!rest.lossPending || settled.lossPending) return settled;
  // Lost after the held position, so it is for the next one.
  const next: TrackingState = { ...settled, lossPending: true };
  storage.set(GPS_STORAGE_KEYS.TRACKING_STATE, JSON.stringify(next));
  return next;
}

/** A shorter way between two points is only their error. */
const COUNTED_WAY_M = 2;

let _deliveryCounter = 0;
/** The positions of one call are one delivery: the filter compares deliveries, not positions. */
function newDelivery(locations: Position[], cameMs = monotonicNowMs()): PointDelivery {
  // The last one, not the greatest: after a clock set back in the middle of a batch the greatest
  // time is from before it, and the next delivery would not follow it.
  const newest = locations.length ? locations[locations.length - 1]!.timestamp : 0;
  return { id: ++_deliveryCounter, newestRaw: newest / 1000, perfMs: cameMs };
}

/** One position of the ride in the slot: filtered, numbered, counted and stored. */
function recordPosition(
  storage: GpsStorageAdapter,
  state: TrackingState,
  activityId: number,
  loc: Position,
  delivery?: PointDelivery,
  /** When it came by the phone clock, if it waited since. */
  cameAtMs?: number,
  guard?: () => void,
): { state: TrackingState; numbers: RideNumbers | null } {
  const currentStats = loadCurrentStats(storage);

  const filterState = loadFilterState(storage, activityId);
  const filterBefore = JSON.stringify(filterState);
  const prevAccepted = filterState.lastAccepted;
  const prevAcceptedTs = prevAccepted?.timestamp ?? 0;
  const resumeSegmentBreak = Boolean(state.resumeSegmentBreakPending);
  const lastHere = _numberedHere.get(activityId);
  const seq = lastHere != null
    ? Math.max(peekNextPointSeq(storage, activityId), lastHere + 1)
    : firstPointSeqOfProcess(storage, activityId, loc.timestamp);
  // The phone clock set back (#696): the times of the ride go on from the last point.
  const timing = timeForPoint(
    {
      timestamp: loc.timestamp / 1000,
      lat: loc.coords.latitude,
      lon: loc.coords.longitude,
      accuracy_m: loc.coords.accuracy ?? 5,
    },
    filterState,
    undefined,
    // How late it was is known only to the process that received it.
    cameAtMs === undefined ? undefined : delivery?.perfMs,
    delivery ? cameAtMs : undefined,
    delivery,
  );
  const candidate = buildGpsPoint(
    {
      device_id: state.deviceId,
      user_id: state.userId,
      activity_id: activityId,
      lat: loc.coords.latitude,
      lon: loc.coords.longitude,
      // Android gives exactly 0 when it does not know the altitude.
      altitude_m: loc.coords.altitude || null,
      speed_ms: loc.coords.speed ?? 0,
      accuracy_m: loc.coords.accuracy ?? 5,
      timestamp: timing.timestamp,
    },
    seq,
  );
  if (!acceptGpsPoint(candidate, filterState, undefined, timing)) {
    // On a copy: it counts what it refuses.
    _refusals?.push(evaluateGpsPoint(candidate, { ...filterState }, undefined, timing.backS !== undefined).reason ?? 'filter');
    persistFilterStates(storage);
    return { state, numbers: null };
  }

  const gpsActiveTimeS =
    (currentStats.gpsActiveTimeS ?? 0) +
    (prevAcceptedTs > 0
      ? Math.max(0, candidate.timestamp - prevAcceptedTs)
      : 0);

  // The point up to which the ride is counted is stored together with the
  // distance: a process that dies between two writes counts no way twice.
  // Without a last coordinate (start, resume) there is nothing to count from.
  const countedTo: CountedPoint | null = !state.lastCoord
    ? null
    : (currentStats.countedTo ?? {
        lon: state.lastCoord[0],
        lat: state.lastCoord[1],
        accuracy_m: prevAccepted?.accuracy_m ?? 0,
        timestamp: prevAccepted?.timestamp ?? candidate.timestamp,
      });
  const increment = countedTo
    ? calculateDistance([countedTo.lon, countedTo.lat], [candidate.lon, candidate.lat])
    : 0;
  const afterBack = timing.backS !== undefined;
  // After a set-back the way is a gap whatever the time: it is not known how long it took. After a
  // loss too, when it is a way at all.
  const afterGap =
    countedTo != null &&
    (isRecordingGap(countedTo, candidate) ||
      (afterBack && movedBeyondError(countedTo, candidate)) ||
      (Boolean(state.lossPending) && increment > COUNTED_WAY_M));
  // Nobody knows the way through a gap: it is told apart, not added to the ride.
  const unrecordedM = (currentStats.unrecordedM ?? 0) + (afterGap ? increment : 0);
  // An earlier gap without a time (an older version) leaves the whole time unknown.
  let unrecordedS = currentStats.unrecordedM ? currentStats.unrecordedS : 0;
  if (afterGap && unrecordedS !== undefined) {
    // The first position may be from before the start: then the gap is longer than the ride.
    unrecordedS =
      (state.recordingSince?.wallMs ?? 0) - countedTo.timestamp * 1000 > BEFORE_START_MS ||
      (afterBack && !timing.elapsedKnown)
        ? undefined
        : unrecordedS + candidate.timestamp - countedTo.timestamp;
  }

  const sinceCountedS = countedTo ? candidate.timestamp - countedTo.timestamp : 0;
  const stood = !afterGap && !afterBack && isStop(increment, sinceCountedS);

  // Nothing is known about the climb through a gap, or a pause in which the phone went on.
  const before = currentStats.countedTo;
  const sameRoad = countedTo
    ? !afterGap
    : before != null &&
      calculateDistance([before.lon, before.lat], [candidate.lon, candidate.lat]) < ELEVATION.STEP_M;
  // After a pause on the spot the first altitude may stand on another level: that is not a climb.
  const resumed = countedTo == null && sameRoad && currentStats.elevation;
  const climb = climbWith(
    resumed ? { ...currentStats, elevation: { ...currentStats.elevation!, resumed: true } } : currentStats,
    sameRoad,
    candidate,
    loc,
  );
  const way = !afterGap && increment > COUNTED_WAY_M ? increment : 0;
  const counted = {
    startFix: currentStats.startFix,
    distanceM: currentStats.distanceM + way,
    unrecordedM,
    unrecordedS,
    stoppedS: (currentStats.stoppedS ?? 0) + (stood ? sinceCountedS : 0),
    stoppedM: (currentStats.stoppedM ?? 0) + (stood ? way : 0),
    countedAtMs: cameAtMs ?? Date.now(),
    countedTo: {
      lon: candidate.lon,
      lat: candidate.lat,
      accuracy_m: candidate.accuracy_m,
      timestamp: candidate.timestamp,
    } satisfies CountedPoint,
    elevationGainM: climb.gainM,
    elevation: climb.state,
    climbKnown:
      climb.failed || currentStats.climbKnown === undefined
        ? undefined
        : currentStats.climbKnown || climb.state !== undefined,
    climbMissedM:
      currentStats.climbMissedM === undefined
        ? undefined
        : currentStats.climbMissedM + (knownAltitude(loc.coords.altitude) === null ? way : 0),
    speedMs: loc.coords.speed ?? 0,
    paceSecPerKm:
      (loc.coords.speed ?? 0) > 0.5 ? 1000 / (loc.coords.speed ?? 0) : 0,
    batteryPct: 1.0,
    pendingPoints: 0,
    gpsActiveTimeS,
  };
  // The ride time at which this position was taken, also when it came late: its age is told by
  // the phone clock, the ride time by the ride's own one, as on the screen (#772).
  const ageMs = Math.max(0, Date.now() - loc.timestamp);
  const rideS = rideElapsedSeconds(state, loadWallStartMs(storage), rideNowMs(storage) - ageMs);
  const newStats = countFromStartFix(counted, candidate, rideS);

  try {
    persistFilterStates(storage);
    guard?.();
    appendToBuffer(storage, {
      ...candidate,
      segment_break: resumeSegmentBreak || afterGap || afterBack || undefined,
    });
  } catch (error) {
    // Not recorded: when it comes again (`recordWaiting`), the filter must not know it yet.
    _filterStateByActivity.set(activityId, JSON.parse(filterBefore) as GpsFilterState);
    throw error;
  }
  _numberedHere.set(activityId, seq);
  commitPointSeq(storage, activityId, seq);
  if (afterBack) logGpsBackgroundProof('CLOCK_SET_BACK', { activityId, backS: Math.round(timing.backS!) });

  state = {
    ...state,
    lastCoord: [loc.coords.longitude, loc.coords.latitude],
    // Only for an older version of the app, which would count the way up from an unknown 0.
    lastAltitude: knownAltitude(loc.coords.altitude) ?? state.lastAltitude,
    resumeSegmentBreakPending: false,
    lossPending: undefined,
  };
  if (afterGap) saveRideGap(storage, { activityId, owner: state.userId, metres: unrecordedM, seconds: unrecordedS });
  storage.set(GPS_STORAGE_KEYS.CURRENT_STATS, JSON.stringify(newStats));
  storage.set(GPS_STORAGE_KEYS.TRACKING_STATE, JSON.stringify(state));

  logGpsBackgroundProof('POINT_ACCEPTED', {
    activityId,
    seq,
    pendingPoints: pendingPointCount(storage),
  });
  return {
    state,
    numbers: { distanceM: newStats.distanceM, speedMs: loc.coords.speed, gpsTimeMs: loc.timestamp },
  };
}

/** The elevation gain with this position. A fault in it must not stop the recording. */
function climbWith(stats: StoredStats, goesOn: boolean, point: GpsPoint, loc: Position): ReturnType<typeof countElevation> & { failed?: true } {
  try {
    return countElevation(stats.elevationGainM, goesOn ? stats.elevation : undefined, {
      lat: point.lat,
      lon: point.lon,
      accuracyM: point.accuracy_m,
      altitude: loc.coords.altitude,
      altitudeAccuracy: loc.coords.altitudeAccuracy,
    });
  } catch (error) {
    console.warn('[GPS] elevation not counted', errorName(error));
    return { gainM: stats.elevationGainM, state: undefined, failed: true };
  }
}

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

type StopResult = {
  finalized: boolean;
  pendingUpload: number;
  /** The ride whose end was recorded. */
  rideId?: number;
  /** The ride time recorded with the STOP; the server gets the same one. */
  rideSeconds?: number;
  /** The same sending still going on; its result, null when it failed. Never rejects. */
  sending?: Promise<StopResult | null>;
  /** Recorded with the end of the ride, so the summary shows what the server gets. */
  elevationGainM?: number;
  /** Standing without a pause, in ride seconds; only the summary's average needs it. */
  stoppedSeconds?: number;
  /** The distance recorded with the end of the ride; the screen may be a few seconds older. */
  distanceM?: number;
  /** The way through the gaps and its time at the same moment; without a time it is not known. */
  unrecordedM?: number;
  unrecordedS?: number;
  /** The way counted while standing; the summary's average leaves it out with that time. */
  stoppedMeters?: number;
};

/** The sending begun by STOP that is still going on, and the session it belongs to. */
let _stopSending: { epoch: number; done: Promise<unknown> } | null = null;

export class GpsSyncManager {
  private _deviceId: string;
  private _userId: number | null;
  private _statsCheckTimer: ReturnType<typeof setInterval> | null = null;
  private _onUpdate: ((stats: TrackingStats | null) => void) | null = null;

  constructor(deviceId: string, userId: number | null = null) {
    this._deviceId = deviceId;
    this._userId = userId;
  }

  setUserId(userId: number | null): void {
    this._userId = userId;
  }

  /** The callback gets null when the store cannot be read. */
  setUpdateCallback(cb: (stats: TrackingStats | null) => void): void {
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

  /** Never throws: it runs from a timer during the whole ride. */
  private _emitStats(): void {
    if (!this._onUpdate) return;
    let stats: TrackingStats | null = null;
    try {
      const storage = getGpsStorage();
      if (!storage) return;
      stats = this._readStats(storage);
    } catch (error) {
      console.warn('[GPS] ride statistics unreadable', errorName(error));
    }
    this._onUpdate(stats);
  }

  private _readStats(storage: GpsStorageAdapter): TrackingStats {

    const stored = loadCurrentStats(storage);
    const { countedTo: _countedTo, countedAtMs: _countedAtMs, startFix: _startFix, ...currentStats } = stored;
    const tracking = loadTrackingState(storage);
    // The ride in the single tracking slot may belong to another account (or to
    // nobody known): its distance and position are not the signed-in rider's.
    // That holds after the ride was finished too: the slot then has no
    // activityId, but the last distance and position in it are still theirs.
    const foreignRide = !isActiveGpsOwner(tracking?.userId);
    const rideWallClockS = foreignRide
      ? 0
      : rideElapsedSeconds(tracking, loadWallStartMs(storage), rideNowMs(storage));

    const owner = getActiveGpsOwner();
    const waiting = undeliveredOf(storage, owner);
    const rideUndelivered = owner != null && hasUndeliveredRide(storage, owner, waiting);
    // The stored speed is the one of the last recorded point, however old it is.
    const speedMs = foreignRide || !tracking?.isTracking ? 0 : currentSpeedMs();

    return {
      ...(foreignRide ? { distanceM: 0, elevationGainM: 0, batteryPct: 1 } : currentStats),
      speedMs,
      paceSecPerKm: speedMs > 0.5 ? 1000 / speedMs : 0,
      pendingPoints: waiting.batches.reduce((n, e) => n + e.points.length, waiting.buffered.length),
      deliveryOverdue: isRunningRideLate(storage, waiting) || rideUndelivered,
      rideUndelivered,
      gpsSignal: foreignRide || !tracking?.isTracking ? undefined : hasGpsSignal(),
      ingestPaused: isGlobalIngestPaused(),
      lastAckAt: getLastAckAt(),
      rideWallClockS,
      stoppedS: foreignRide ? undefined : (stored.stoppedS ?? 0) + openStopS(stored, tracking, Date.now()),
      stoppedM: foreignRide ? undefined : (stored.stoppedM ?? 0),
      gpsActiveTimeS: foreignRide ? undefined : currentStats.gpsActiveTimeS,
      lastCoord: foreignRide ? null : (tracking?.lastCoord ?? null),
      headingDeg: null,
    };
  }

  private _rideState(
    activityId: number,
    owner: number | null,
    isTracking: boolean,
    resolution: PollingResolution,
  ): TrackingState & { activityId: number } {
    _sinceHere = readClock();
    return {
      isTracking,
      isPaused: false,
      pausedAtMs: null,
      pausedWallMs: null,
      accumulatedPausedMs: 0,
      resumeSegmentBreakPending: false,
      activityId,
      deviceId: this._deviceId,
      userId: owner,
      lastCoord: null,
      lastAltitude: null,
      resolution,
      recordingSince: _sinceHere,
    };
  }

  async startTracking(
    activityId: number,
    resolution: PollingResolution = PollingResolution.BALANCED,
    intent?: PendingSessionPayload,
  ): Promise<void> {
    // The manager is shared and its user id changes with the account: the ride
    // belongs to whoever pressed start.
    const owner = this._userId;
    const epoch = getGpsSessionEpoch();
    const storage = await initializeGpsStorage();
    if (!storage) {
      throw new Error('Durable encrypted GPS storage unavailable');
    }

    const requireSameSession = () => {
      if (getGpsSessionEpoch() === epoch) return;
      // The slot may already hold the next account's ride: only queue this one.
      queueUnrecordedRide(storage, activityId, owner);
      throw new Error('Signed-in account changed before the ride started');
    };
    const refuse = async (error: LocationPermissionError): Promise<never> => {
      requireSameSession();
      assertRideStartAllowed(storage, activityId, owner);
      queueUnrecordedRide(storage, activityId, owner);
      takeRideSlot(storage, this._rideState(activityId, owner, false, resolution), intent);
      await retryPendingFinalization();
      continueDelivery();
      throw error;
    };

    requireSameSession();
    // A restart/refused intent clear may leave exactly this ride in the durable
    // slot. Restore rather than allocating it again. A paused ride stays paused.
    const stored = readTrackingStateForStart(storage);
    if (intent && stored?.activityId === activityId && isOpen(stored) &&
        matchesStartSlot(storage, stored, intent) && readStopFinalization(storage, activityId).status === 'not-ended') {
      const restored = await restoreRideTrackingAfterRelaunch(owner);
      if (!restored) throw new Error('Ride was stopped or suspended before GPS started');
      this.startStatsUpdates();
      return;
    }
    assertRideStartAllowed(storage, activityId, owner);
    // Asked before the ride was created too (startRideSession); the answer may
    // have changed since.
    try {
      await requireRideLocationPermissions(requireSameSession);
    } catch (error) {
      if (error instanceof LocationPermissionError) await refuse(error);
      throw error;
    }

    if (_ownerStopRequired && !(await stopProducerForOwnerBoundary())) {
      throw new Error('Previous GPS producer could not be stopped');
    }
    requireSameSession();
    // The target slot must still be free; owner alone cannot establish that this is the same START.
    assertRideStartAllowed(storage, activityId, owner);

    if (peekNextPointSeq(storage, activityId) === 1) _numberedHere.set(activityId, 0);
    takeRideSlot(storage, this._rideState(activityId, owner, true, resolution), intent);
    // Earlier rides' finalization records and undelivered points are durable
    // work owned by retryPendingFinalization; starting a ride never discards them.
    setRecoveryPending(
      storage,
      loadPendingFinalizations(storage).length > 0 || pendingPointCount(storage) > 0,
    );

    let started: boolean;
    try {
      started = await startProducerForRide(storage, activityId, resolution);
    } catch (error) {
      queueUnrecordedRide(storage, activityId, owner);
      const state = loadTrackingState(storage);
      if (state?.activityId === activityId) {
        storage.set(
          GPS_STORAGE_KEYS.TRACKING_STATE,
          JSON.stringify({ ...state, isTracking: false, isPaused: false, pausedAtMs: null, pausedWallMs: null }),
        );
      }
      await undoFailedStart(storage);
      await retryPendingFinalization();
      continueDelivery();
      throw error;
    }
    if (!started) throw new Error('Ride was stopped or suspended before GPS started');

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
    if (!state?.isTracking || !state.activityId || !isActiveGpsOwner(state.userId)) return;

    storage.set(
      GPS_STORAGE_KEYS.TRACKING_STATE,
      JSON.stringify({ ...state, resolution }),
    );
    await startProducerForRide(storage, state.activityId, resolution);
  }

  async pauseTracking(): Promise<boolean> {
    const epoch = getGpsSessionEpoch();
    const storage = await initializeGpsStorage();
    if (!storage) {
      throw new Error('Durable encrypted GPS storage unavailable while pausing ride');
    }
    // Pressed in a session that is over: it says nothing about the current ride.
    if (getGpsSessionEpoch() !== epoch) return false;

    reconcileOwnerBoundary(storage);
    let state = loadTrackingState(storage);
    if (!state?.activityId) return false;
    // Only the account that started the ride may pause it.
    if (!isActiveGpsOwner(state.userId)) return false;
    if (state.isPaused) {
      this._emitStats();
      return true;
    }
    if (!state.isTracking) return false;

    // Before the stop is closed: after a gap it begins at the held position.
    state = recordAllWaiting(storage, state, 'pause');
    if (isHeldAfterGap(state)) state = settleHeldPosition(storage, state);
    noteOpenRideTime(storage);
    const pausedState = pauseTrackingState(state, rideNowMs(storage));

    // Persist PAUSED before touching the native producer. A late TaskManager
    // callback will observe isTracking=false/isPaused=true and cannot append.
    storage.set(GPS_STORAGE_KEYS.TRACKING_STATE, JSON.stringify(pausedState));

    try {
      const currentStats = closeStop(loadCurrentStats(storage), pausedState, Date.now());
      storage.set(
        GPS_STORAGE_KEYS.CURRENT_STATS,
        JSON.stringify({ ...currentStats, speedMs: 0, paceSecPerKm: 0 }),
      );
    } catch (error) {
      // Only what the screen shows. The pause is recorded, so GPS must go off.
      console.warn('[GPS] pause statistics not saved', errorName(error));
    }

    await stopProducerIfIdle(storage, 'GPS_LOCATION_PAUSE_STOP_FAILED');

    this._emitStats();
    return true;
  }

  async resumeTracking(): Promise<boolean> {
    const epoch = getGpsSessionEpoch();
    const storage = await initializeGpsStorage();
    if (!storage) {
      throw new Error('Durable encrypted GPS storage unavailable while resuming ride');
    }
    // Pressed in a session that is over: it says nothing about the current ride.
    if (getGpsSessionEpoch() !== epoch) return false;

    reconcileOwnerBoundary(storage);
    let state = loadTrackingState(storage);
    if (!state?.activityId) return false;
    // Only the account that started the ride may resume it.
    if (!isActiveGpsOwner(state.userId)) return false;
    if (state.isTracking && !state.isPaused) {
      this._emitStats();
      return true;
    }
    if (!state.isPaused) return false;
    if (pressedStop(storage, state)) return false;

    // The pause took the location task away, so it is ordered anew here, as at START (#911).
    // Nothing of the ride has changed yet: refused, it stays paused.
    const pausedRide = state.activityId;
    const pausedKey = rideKey(storage, state);
    const pausedLeg = legOfState(state);
    await requireRideLocationPermissions(() => undefined);
    const waitedForOwnerStop = _ownerStopRequired;
    if (waitedForOwnerStop && !(await stopProducerForOwnerBoundary())) return false;
    // The phone's question can wait for minutes: meanwhile the ride may have ended or resumed.
    state = loadTrackingState(storage);
    if (getGpsSessionEpoch() !== epoch || !state || state.activityId !== pausedRide ||
        (waitedForOwnerStop && (rideKey(storage, state) !== pausedKey || legOfState(state) !== pausedLeg)) ||
        !isActiveGpsOwner(state.userId)) {
      return false;
    }
    if (!state.isPaused) return state.isTracking;
    if (pressedStop(storage, state)) return false;

    state = settleHeldPosition(storage, recordAllWaiting(storage, state, 'resume'));
    const activityId = state.activityId!;
    noteOpenRideTime(storage);
    const now = rideNowMs(storage);
    // A ride suspended without pauseTracking (sign-out) still has its stop to keep.
    try {
      storage.set(GPS_STORAGE_KEYS.CURRENT_STATS, JSON.stringify(closeStop(loadCurrentStats(storage), state, Date.now())));
    } catch (error) {
      console.warn('[GPS] stops not saved', errorName(error));
    }
    const pauseStarted = state.pausedAtMs ?? now;
    const resolution =
      (state.resolution as PollingResolution) ?? PollingResolution.BALANCED;

    // Reset local point comparison so the pause interval is excluded from
    // gpsActiveTime and the first resumed point cannot create a distance jump.
    _filterStateByActivity.set(activityId, gpsFilterStateAfterPause(loadFilterState(storage, activityId)));
    persistFilterStates(storage);

    const activeState: TrackingState = {
      ...resumeTrackingState(state, now),
      resolution,
    };
    _sinceHere = activeState.recordingSince;
    storage.set(GPS_STORAGE_KEYS.TRACKING_STATE, JSON.stringify(activeState));

    try {
      let started = false;
      try {
        started = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
      } catch {
        started = false;
      }

      if (!started) started = await startProducerForRide(storage, activityId, resolution);
      else watchRideSaving(activeState.recordingSince?.wallMs, rideKey(storage, activeState));
      // Suspended or stopped while this waited: that decision stands.
      if (!started || !isRecordingRide(storage, activityId)) return false;
    } catch (error) {
      if (isRecordingRide(storage, activityId)) {
        storage.set(
          GPS_STORAGE_KEYS.TRACKING_STATE,
          JSON.stringify({
            ...state,
            isTracking: false,
            isPaused: true,
            pausedAtMs: pauseStarted,
          } satisfies TrackingState),
        );
      }
      firebaseCapture(error, 'GPS_LOCATION_RESUME_FAILED');
      await undoFailedStart(storage);
      throw error;
    }

    startGpsBackgroundSync();
    this._emitStats();
    return true;
  }

  async stopTracking(): Promise<StopResult> {
    const pressed: { stop?: PressedStop | null } = {};
    try {
      return await this._stopTracking(pressed);
    } catch (error) {
      const storage = getGpsStorage();
      if (storage) await settleFailedStop(storage, pressed.stop);
      await this._afterFailedStop();
      throw error;
    }
  }

  /**
   * STOP failed. If it was recorded first, the ride is over: turn off what the
   * failure left running and keep sending, without a restart of the app. If it
   * was not, the ride goes on and stays as it is.
   */
  private async _afterFailedStop(): Promise<void> {
    try {
      const storage = getGpsStorage();
      if (!storage) return;
      if (_retryStop) await finishPressedStop(storage);
      // Another ride may have been started while STOP was still sending.
      const idle = getOpenRideState() === null;
      if (idle) this._stopBackgroundWork();
      // Its first step completes the STOP in the store (normalizeStopIntent).
      continueDelivery();
      if (idle) await stopProducerIfIdle(storage, 'GPS_LOCATION_STOP_FAILED');
    } catch (error) {
      console.warn('[GPS] failed STOP not continued', errorName(error));
    }
  }

  private async _stopTracking(pressed: { stop?: PressedStop | null }): Promise<StopResult> {
    const press = pressNow();
    const storage = getGpsStorage() ?? (await initializeGpsStorage());
    if (!storage) {
      this._stopBackgroundWork();
      throw new Error('Durable encrypted GPS storage unavailable while stopping ride');
    }
    // Stops are counted against the times of the points, on the phone clock; the end and the ride
    // time are on the ride's own clock (#772).
    const stopWallMs = Date.now();
    const stopRequestedMs = rideNowMs(storage, press);

    reconcileOwnerBoundary(storage);
    let state = loadTrackingState(storage);

    // Another account's ride (or one with no known owner) is not this rider's
    // to end. STOP still always silences a working GPS: the ride is paused and
    // waits for its owner.
    if (state?.activityId != null && !isActiveGpsOwner(state.userId)) {
      suspendRecordingRide(storage);
      await stopProducerIfIdle(storage, 'GPS_LOCATION_STOP_FAILED');
      return { finalized: false, pendingUpload: 0 };
    }

    const ctx = captureGpsDeliveryContext();
    const stop = noteStop(storage, state, press, stopRequestedMs);
    const previousStop = stop ? null : _stop ?? storedStop(storage);
    if (previousStop) {
      // The slot may already be closed while the stored note still needs cleanup.
      await finishPressedStop(storage);
      state = loadTrackingState(storage);
      if (!state || !matchesStop(storage, state, previousStop)) {
        return { finalized: false, pendingUpload: 0 };
      }
    }
    pressed.stop = stop;
    if (state?.activityId) verifiedFinalization(storage, state, stop);
    const catchingUp = stop && catchUpBeforeEnd(storage);
    if (catchingUp) {
      await catchingUp;
      state = loadTrackingState(storage);
      // Another ride began meanwhile; that START recorded the end of this one. After a sign-out
      // it is still this ride: STOP was pressed by its owner.
      if (!state || !matchesStop(storage, state, stop)) {
        forgetStop(storage, stop);
        return { finalized: false, pendingUpload: 0 };
      }
    }
    const activityId = state?.activityId ?? null;

    // Everything that describes the stopped ride is read and persisted BEFORE
    // the next await: GPS stopping, the route PATCH and uploads can each take
    // long enough for the process to be killed or for another ride to own the
    // shared slots. The flag below also fences the producer, so the distance
    // is final.
    const rideOwner = state?.userId ?? null;
    // Before the STOP is recorded: from then on the ride is only sent.
    if (state) state = settleHeldPosition(storage, recordAllWaiting(storage, state, 'end'));
    let rideSeconds: number | undefined;
    let elevationGainM: number | undefined;
    let stoppedSeconds: number | undefined;
    let stoppedMeters: number | undefined;
    let distanceM: number | undefined;
    let unrecordedM: number | undefined;
    let unrecordedS: number | undefined;
    try {
      let stats = loadCurrentStats(storage);
      // No accurate position came before STOP: the ride is counted from the first one.
      if (stats.startFix && activityId != null) {
        stats = countFromFirst(stats);
        storage.set(GPS_STORAGE_KEYS.CURRENT_STATS, JSON.stringify(stats));
      }
      stoppedSeconds = (stats.stoppedS ?? 0) + openStopS(stats, state, stop?.press.wallMs ?? stopWallMs);
      stoppedMeters = stats.stoppedM ?? 0;
      unrecordedM = stats.unrecordedM ?? 0;
      unrecordedS = stats.unrecordedS;
    } catch (error) {
      // Only the average and the gaps on the summary. The ride must still end.
      console.warn('[GPS] stops not counted', errorName(error));
    }
    if (activityId != null) {
      // The first recorded STOP is authoritative: a repeated STOP (after a
      // restart that found the intent) never moves the end time.
      const firstStop = state && verifiedFinalization(storage, state, stop);
      const end = endOfRide(storage, state, stop?.endMs ?? stopRequestedMs);
      rideSeconds = firstStop ? firstStop.ride_seconds : end.ride_seconds;
      elevationGainM = firstStop ? firstStop.elevation_gain_m : currentClimbM(storage);
      distanceM = currentDistanceM(storage);
      if (!firstStop) {
        savePendingFinalization(storage, {
          activity_id: activityId,
          distance_m: distanceM,
          attempts: 0,
          end_time: end.end_time,
          ride_seconds: rideSeconds,
          elevation_gain_m: elevationGainM,
          owner_user_id: rideOwner,
          stop_scope: stop ? { ride: stop.ride, leg: stop.leg } : undefined,
        });
      }
      if (stop) stop.endSaved = true;
      // Before anything is sent: the app may be closed at any moment from now on.
      scheduleRideDelivery();
    }
    if (state) {
      storage.set(
        GPS_STORAGE_KEYS.TRACKING_STATE,
        JSON.stringify({ ...state, isTracking: false, isPaused: false, pausedAtMs: null, pausedWallMs: null }),
      );
    }
    if (!forgetStop(storage, stop)) throw new Error('STOP cleanup could not be verified');
    this._stopBackgroundWork();
    if (stop) await forgetAfterEnd(storage, stop);
    await stopProducerIfIdle(storage, 'GPS_LOCATION_STOP_FAILED');

    // The ride is ended and stored. The rest needs the server, which may not answer for minutes.
    const recorded = {
      rideId: activityId ?? undefined, rideSeconds, elevationGainM, stoppedSeconds, stoppedMeters, distanceM, unrecordedM, unrecordedS,
    };
    const sending = this._sendStoppedRide(storage, ctx, activityId, rideOwner, recorded);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tooLong = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), STOP_SENDING_WAIT_MS);
    });
    const sent = await Promise.race([sending, tooLong]).finally(() => clearTimeout(timer));
    if (sent) return sent;

    const later = sending.catch(async (error) => {
      console.warn('[GPS] sending after STOP failed', errorName(error));
      await this._afterFailedStop();
      return null;
    });
    const running = { epoch: ctx?.epoch ?? getGpsSessionEpoch(), done: later };
    _stopSending = running;
    void later.then(() => {
      if (_stopSending === running) _stopSending = null;
    });
    const pendingUpload = activityId == null ? 0 : pendingPointCountForActivity(storage, activityId);
    return { finalized: false, pendingUpload, ...recorded, sending: later };
  }

  /** What STOP does after the ride is ended in the store: send it and finish it on the server. */
  private async _sendStoppedRide(
    storage: GpsStorageAdapter,
    ctx: GpsDeliveryContext | null,
    activityId: number | null,
    rideOwner: number | null,
    recorded: Omit<StopResult, 'finalized' | 'pendingUpload' | 'sending'>,
  ): Promise<StopResult> {
    if (activityId != null) {
      // The buffer is shared by every ride/account on the device: only this
      // ride's points may leave through its route PATCH or local snapshot.
      const ownRideSnapshot = loadBuffer(storage).filter(
        (p) => p.activity_id === activityId && (p.user_id ?? null) === rideOwner,
      );
      if (ownRideSnapshot.length >= 2) await saveLocalRideSnapshot(activityId, ownRideSnapshot);
      if (ownRideSnapshot.length > 0) await syncRoutePath(activityId, ownRideSnapshot, ctx);
    }

    // Delivery belongs to the session STOP was pressed in. After an account
    // change the queued record waits for the owner's own recovery.
    if (isGpsDeliveryContextCurrent(ctx)) await processGpsOutbox();
    if (isGpsDeliveryContextCurrent(ctx)) await uploadBufferSnapshot();

    // Decide on THIS ride's undelivered points; other rides' leftovers must
    // neither block nor be counted as this ride's.
    const pendingUpload =
      activityId != null
        ? pendingPointCountForActivity(storage, activityId)
        : pendingPointCountForOwner(storage, ctx?.owner ?? null);

    if (activityId != null && pendingUpload === 0 && isGpsDeliveryContextCurrent(ctx)) {
      await retryPendingFinalization();
    }
    const queued = activityId != null && loadPendingFinalization(storage, activityId) != null;

    // The slot may hold another ride by now; only this ride's entry is released.
    const latest = loadTrackingState(storage);
    if (activityId != null && latest?.activityId === activityId && pendingUpload === 0 && !queued) {
      storage.set(
        GPS_STORAGE_KEYS.TRACKING_STATE,
        JSON.stringify({ ...latest, activityId: null }),
      );
    }

    setRecoveryPending(
      storage,
      pendingPointCount(storage) > 0 || loadPendingFinalizations(storage).length > 0,
    );
    // Also for what STOP above could not deliver, whichever ride it belongs to.
    continueDelivery();
    return { finalized: activityId != null && !queued, pendingUpload, ...recorded };
  }

  private _stopBackgroundWork(): void {
    stopGpsBackgroundSync();
    if (this._statsCheckTimer) {
      clearInterval(this._statsCheckTimer);
      this._statsCheckTimer = null;
    }
  }
}
