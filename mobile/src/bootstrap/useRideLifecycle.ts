import { useCallback, useEffect, useRef, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';

import {
  getRideGpsManager,
  pauseRideSession,
  restoreRideSessionIfNeeded,
  resumeRideSession,
  startRideSession,
  stopRideSession,
} from '../services/rideSessionService';
import type { ActivitySportType } from '../services/api';
import {
  getOpenRideId,
  getOpenRideState,
  getGpsSyncStatus,
  hasUnfinishedRideOf,
  isTrackingRecoveryPending,
  recoverGpsDataOnLaunch,
  runManualGpsRecovery,
  startGpsBackgroundSync,
  subscribeGpsDelivered,
  setActiveGpsOwner,
  setOfflineGpsOwner,
  type TrackingStats,
} from '../services/GpsSyncManager';
import { getGpsSessionEpoch, subscribeActiveGpsOwner } from '../services/gpsOwner';
import { errorName, isNoConnection } from '../services/appError';
import { HapticService } from '../services/HapticService';
import { isLocationApproximate, LocationPermissionError } from '../services/locationPermission';
import { AppRestartingError, LocalRideNotSavedError } from '../services/rideActions';
import { recordRideComplete } from '../game/progression';
import { syncRideQuestProgress } from '../game/quests';
import type { RideEdgeMessage } from '../services/apiRetry';
import { useI18n } from '../i18n/useI18n';
import {
  classifyRideFinishState,
  classifyRideRecoveryAfterLaunch,
  type RideFinishState,
  type RideSummaryPayload,
} from '../features/ride/model/RideFinishState';
import type { OfflineAccountResult, RideStopResult } from '../features/ride/controller/RideController';
import { applyDurableRideCompletionEffects } from '../features/ride/controller/applyRideCompletionEffects';
import { runE2eGpsRecoveryHarnessIfEnabled } from './e2eGpsRecoveryHarness';
import { e2eConfig } from './e2eConfig';

export type RideLifecycleOptions = {
  onStartRideError?: (message: string | null) => void;
  onStartRideSuccess?: () => void;
  onEdgeMessage?: (message: RideEdgeMessage | null) => void;
};

/**
 * The rider feels what happened, not what was pressed: called only after the
 * recording has answered, so it can neither delay nor fail it.
 */
function vibrate(pattern: 'ride_start' | 'ride_pause' | 'ride_resume' | 'ride_warning') {
  try {
    HapticService.trigger(pattern);
  } catch (e) {
    console.warn('[ride] vibration failed', errorName(e));
  }
}

/** Only when the phone says so: otherwise the server may just be slow or down. */
async function isPhoneOffline(): Promise<boolean> {
  try {
    const { isConnected, isInternetReachable } = await NetInfo.fetch();
    return isConnected === false || isInternetReachable === false;
  } catch {
    return false;
  }
}

export function useRideLifecycle(options: RideLifecycleOptions = {}) {
  const { t } = useI18n();
  const userIdRef = useRef<number | null>(null);
  /** Advances whenever the screen starts or stops showing a ride. */
  const rideViewRef = useRef(0);
  /** The STOP being carried out, if any, and whether the screen still shows its ride. */
  const stoppingRef = useRef<{ sameRide: () => boolean; done: Promise<RideStopResult> } | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [ridePaused, setRidePaused] = useState(false);
  /** Always set together with `isRecording`: a ride is never shown before its number. */
  const [rideId, setRideId] = useState<string | null>(null);
  /** From pressing STOP until its result. */
  const [rideStopping, setRideStopping] = useState(false);
  const [liveSpeed, setLiveSpeed] = useState(0);
  const [liveDistanceKm, setLiveDistanceKm] = useState(0);
  const [unrecordedKm, setUnrecordedKm] = useState(0);
  const [unrecordedS, setUnrecordedS] = useState<number>();
  const [stoppedS, setStoppedS] = useState(0);
  const [stoppedM, setStoppedM] = useState(0);
  const [liveElevationGainM, setLiveElevationGainM] = useState(0);
  const [liveElapsedS, setLiveElapsedS] = useState(0);
  const [unsentPoints, setUnsentPoints] = useState(0);
  const [liveCoord, setLiveCoord] = useState<[number, number] | null>(null);
  const [gpsSignal, setGpsSignal] = useState(false);
  const [gpsRecoveryVisible, setGpsRecoveryVisible] = useState(false);
  const [gpsRecoveryBusy, setGpsRecoveryBusy] = useState(false);
  const [rideFinishState, setRideFinishState] = useState<RideFinishState | null>(null);

  const pushEdge = useCallback(
    (msg: RideEdgeMessage | null) => {
      options.onEdgeMessage?.(msg);
    },
    [options.onEdgeMessage],
  );

  /**
   * Remember whose screen and which ride an action was started on. After every
   * await the action may touch the view only while the same account is signed
   * in, and the live ride view only while it still shows the same ride.
   */
  const captureView = useCallback(() => {
    const epoch = getGpsSessionEpoch();
    const view = rideViewRef.current;
    const sameAccount = () => getGpsSessionEpoch() === epoch;
    return { sameAccount, sameRide: () => sameAccount() && rideViewRef.current === view };
  }, []);

  const refreshGpsRecoveryFlag = useCallback(() => {
    try {
      setGpsRecoveryVisible(isTrackingRecoveryPending());
    } catch (e) {
      // Unreadable store: the banner stays as it is, the caller goes on.
      console.warn('[GPS] recovery state unreadable', errorName(e));
    }
  }, []);

  useEffect(() => subscribeGpsDelivered(refreshGpsRecoveryFlag), [refreshGpsRecoveryFlag]);

  const wireGpsStatsCallback = useCallback((uid: number | null) => {
    const manager = getRideGpsManager(uid);
    manager.setUpdateCallback((stats: TrackingStats | null) => {
      if (!stats) {
        // Unreadable store: nothing is known now, so no speed and no "GPS OK".
        // The distance and the unsent banner stay as last read.
        setLiveSpeed(0);
        setGpsSignal(false);
        return;
      }
      setLiveSpeed(stats.speedMs ?? 0);
      setLiveDistanceKm((stats.distanceM ?? 0) / 1000);
      setUnrecordedKm((stats.unrecordedM ?? 0) / 1000);
      setUnrecordedS(stats.unrecordedS);
      setStoppedS(stats.stoppedS ?? 0);
      setStoppedM(stats.stoppedM ?? 0);
      setLiveElevationGainM(stats.elevationGainM ?? 0);
      setLiveElapsedS(stats.rideWallClockS ?? stats.gpsActiveTimeS ?? 0);
      setLiveCoord(stats.lastCoord ?? null);
      // Both follow the facts in both directions. Absent: the ride is paused.
      if (stats.gpsSignal !== undefined) setGpsSignal(stats.gpsSignal);
      setGpsRecoveryVisible(stats.rideUndelivered ?? false);
      setUnsentPoints(stats.deliveryOverdue ? (stats.pendingPoints ?? 0) : 0);
    });
  }, []);

  const applyRestoredRideState = useCallback(
    (restored: 'active' | 'paused' | null) => {
      if (!restored) return false;
      const id = getOpenRideId();
      setRideId(id === null ? null : String(id));
      setIsRecording(true);
      setRidePaused(restored === 'paused');
      if (restored === 'paused') setLiveSpeed(0);
      return true;
    },
    [],
  );

  const clearLiveRide = useCallback(() => {
    rideViewRef.current += 1;
    setIsRecording(false);
    setRideId(null);
    setRidePaused(false);
    setRideStopping(false);
    setLiveSpeed(0);
    setLiveDistanceKm(0);
    setUnrecordedKm(0);
    setUnrecordedS(undefined);
    setStoppedS(0);
    setStoppedM(0);
    setLiveElevationGainM(0);
    setLiveElapsedS(0);
    setLiveCoord(null);
    setGpsSignal(false);
  }, []);

  // Whatever the screen shows belongs to the account that was signed in. On
  // every change (sign-out, expiry, another account) it is cleared; the next
  // account's own ride, if any, is restored from the store afterwards.
  const resetRideView = useCallback(() => {
    clearLiveRide();
    setGpsRecoveryVisible(false);
    setGpsRecoveryBusy(false);
    setRideFinishState(null);
  }, [clearLiveRide]);

  useEffect(
    () =>
      subscribeActiveGpsOwner(() => {
        resetRideView();
        pushEdge(null); // the message was for that account too
      }),
    [pushEdge, resetRideView],
  );

  const recoverForAccount = useCallback(async (restored: boolean) => {
    const { sameAccount, sameRide } = captureView();
    try {
      const result = await recoverGpsDataOnLaunch();
      if (!sameAccount()) return;
      refreshGpsRecoveryFlag();
      // A ride started or finished meanwhile shows its own state.
      if (!restored && sameRide()) {
        const recovered = classifyRideRecoveryAfterLaunch(result.pendingFinalization);
        setRideFinishState((current) =>
          recovered ??
          (current?.kind === 'recovery-required' &&
          current.reason === 'pending-finalization-after-relaunch'
            ? null
            : current),
        );
      }
    } catch (e) {
      console.warn('[GPS] account recovery failed', e);
    }
  }, [captureView, refreshGpsRecoveryFlag]);

  const onUserSessionReady = useCallback(
    async (uid: number | null) => {
      userIdRef.current = uid;
      // Delivery is allowed only for the signed-in account; data recorded under
      // another account waits on the device for its owner.
      setActiveGpsOwner(uid);
      const { sameAccount } = captureView();
      wireGpsStatsCallback(uid);
      const restoredState = await restoreRideSessionIfNeeded(uid);
      // The account changed while the ride was being restored: not this view's any more.
      if (!sameAccount()) return;
      const restored = applyRestoredRideState(restoredState);
      if (uid != null) {
        // Delivery of what is pending runs in the background: the ride screen
        // (pause/STOP) must not wait for the network. Its result is applied
        // only if the same account is still signed in.
        void recoverForAccount(restored);
      }
    },
    [applyRestoredRideState, captureView, recoverForAccount, wireGpsStatsCallback],
  );

  /**
   * The stored tokens belong to `uid`, but the server cannot be asked now. Show
   * this account's unfinished ride with pause and STOP, or only that a stopped one
   * waits; nothing is delivered until onUserSessionReady confirms the account.
   * While somebody else's ride is being recorded (or the store cannot be read) the
   * session stays locked: signing in would pause that ride.
   */
  const onOfflineAccount = useCallback(
    async (uid: number, rideOnly: boolean): Promise<OfflineAccountResult> => {
      const locked = captureView();
      const own = await hasUnfinishedRideOf(uid);
      if (!locked.sameAccount()) return 'superseded';
      if (!own) {
        const open = getOpenRideState();
        if (rideOnly || open === 'active' || open === 'unknown') return 'locked';
      }
      userIdRef.current = uid;
      setOfflineGpsOwner(uid);
      const { sameAccount } = captureView();
      wireGpsStatsCallback(uid);
      let restored: 'active' | 'paused' | null = null;
      try {
        if (own) restored = await restoreRideSessionIfNeeded(uid);
      } catch (e) {
        // Only the native GPS start of an active ride can fail here. The ride is
        // still this account's and unfinished: pause and STOP must be available.
        console.warn('[GPS] offline ride restore failed', errorName(e));
        restored = 'active';
      }
      if (!sameAccount()) return 'superseded';
      if (applyRestoredRideState(restored)) return 'shown';
      return 'signed-in';
    },
    [applyRestoredRideState, captureView, wireGpsStatsCallback],
  );

  useEffect(() => {
    // The destructive lost-key proof owns GPS storage exclusively. Running
    // normal launch recovery/background sync in parallel would invalidate the
    // physical acceptance test and could race key deletion.
    if (e2eConfig.gpsLostKeyDestructive) return;

    void (async () => {
      try {
        await runE2eGpsRecoveryHarnessIfEnabled();
      } catch (e) {
        console.warn('[E2E GPS RECOVERY] FAILED', e);
      }

      const { sameAccount } = captureView();
      try {
        const result = await recoverGpsDataOnLaunch();
        // Somebody signed in meanwhile: onUserSessionReady shows their state.
        if (!sameAccount()) return;
        const restored = await restoreRideSessionIfNeeded(null);
        if (!sameAccount()) return;
        refreshGpsRecoveryFlag();
        if (!applyRestoredRideState(restored)) {
          const recoveredFinishState = classifyRideRecoveryAfterLaunch(
            result.pendingFinalization,
          );
          if (recoveredFinishState) {
            setRideFinishState(recoveredFinishState);
          }
        }
      } catch (e) {
        console.warn('[GPS] launch recovery failed', e);
      }
    })();

    startGpsBackgroundSync();
  }, [applyRestoredRideState, captureView, refreshGpsRecoveryFlag]);

  const handleGpsRecoveryPress = useCallback(async () => {
    const { sameAccount } = captureView();
    setGpsRecoveryBusy(true);
    try {
      // `runManualGpsRecovery` tells only whether a stopped ride waits.
      const waiting = () => getGpsSyncStatus().pendingPoints > 0 || isTrackingRecoveryPending();
      const hadData = waiting();
      const ok = (await runManualGpsRecovery({ resetRefused: true })) && !waiting();
      if (!sameAccount()) return;
      if (ok) {
        setGpsRecoveryVisible(false);
        pushEdge({
          title: hadData ? t.rideMessages.gpsRecovered : t.rideMessages.gpsNothingToSend,
          message: hadData ? t.rideMessages.gpsRecovered : t.rideMessages.gpsNothingToSend,
          variant: 'success',
        });
      } else {
        pushEdge({
          title: t.rideMessages.gpsRecoverFail,
          message: waiting() ? t.rideMessages.gpsRecoverFailBody : t.rideMessages.gpsRecoverFail,
          variant: 'warning',
        });
        refreshGpsRecoveryFlag();
      }
    } catch (e: unknown) {
      if (!sameAccount()) return;
      const msg = e instanceof Error ? e.message : t.rideMessages.gpsRecoverError;
      pushEdge({ title: t.rideMessages.gpsRecoverError, message: msg, variant: 'error' });
    } finally {
      if (sameAccount()) setGpsRecoveryBusy(false);
    }
  }, [captureView, pushEdge, refreshGpsRecoveryFlag, t]);

  /** The ride goes on, but the phone gives only an approximate place, which is not recorded. */
  const warnIfApproximate = useCallback(
    async (still: () => boolean) => {
      if (!(await isLocationApproximate()) || !still()) return;
      pushEdge({ title: t.gpsAlpine.preciseTitle, message: t.gpsAlpine.preciseBody, variant: 'warning' });
    },
    [pushEdge, t],
  );

  const handleStartRide = useCallback(
    async (activityType: ActivitySportType = 'BIKE', eventId?: number) => {
      const userId = userIdRef.current;
      const { sameAccount } = captureView();
      try {
        wireGpsStatsCallback(userId);
        const id = await startRideSession({
          type: activityType,
          event_id: eventId,
          userId,
        });
        if (!sameAccount()) return false;
        // A durable retry may restore the same paused ride rather than start GPS.
        const open = getOpenRideState();
        if (open !== 'active' && open !== 'paused') throw new Error(t.errors.startRide);
        rideViewRef.current += 1;
        setRideId(String(id));
        setIsRecording(true);
        setRidePaused(open === 'paused');
        if (open === 'paused') setLiveSpeed(0);
        setRideStopping(false);
        refreshGpsRecoveryFlag();
        vibrate('ride_start');
        options.onStartRideSuccess?.();
        if (open === 'active') void warnIfApproximate(captureView().sameRide);
        return true;
      } catch (e: unknown) {
        if (!sameAccount()) return false;
        let msg = e instanceof Error ? e.message : t.errors.startRide;
        if (e instanceof LocationPermissionError) {
          msg = {
            foreground: t.rideMessages.locationOff,
            background: t.rideMessages.locationAlways,
            services: t.rideMessages.locationServicesOff,
          }[e.missing];
        }
        if (e instanceof AppRestartingError) msg = t.appUpdate.restarting;
        if (e instanceof LocalRideNotSavedError) msg = t.errors.startRide;
        if (isNoConnection(e)) {
          msg = (await isPhoneOffline()) ? t.rideMessages.startNeedsInternet : t.rideMessages.startNoAnswer;
          if (!sameAccount()) return false;
        }
        vibrate('ride_warning');
        options.onStartRideError?.(msg);
        refreshGpsRecoveryFlag();
        return false;
      }
    },
    [captureView, refreshGpsRecoveryFlag, warnIfApproximate, wireGpsStatsCallback, options, t],
  );

  const pause = useCallback(async () => {
    if (!isRecording) return false;
    if (ridePaused) return true;

    const { sameRide } = captureView();
    pushEdge(null); // what the previous attempt said is no longer true
    try {
      const ok = await pauseRideSession(userIdRef.current);
      if (!sameRide()) return false;
      if (!ok) {
        vibrate('ride_warning');
        pushEdge({
          title: t.rideMessages.pauseError,
          message: t.rideMessages.pauseErrorBody,
          variant: 'warning',
        });
        return false;
      }
      setRidePaused(true);
      setLiveSpeed(0);
      vibrate('ride_pause');
      return true;
    } catch (e) {
      console.warn('[GPS] pause ride failed', e);
      if (!sameRide()) return false;
      // It failed after the pause was recorded: the ride is paused.
      if (getOpenRideState() === 'paused') {
        setRidePaused(true);
        setLiveSpeed(0);
        vibrate('ride_pause');
        return true;
      }
      vibrate('ride_warning');
      pushEdge({
        title: t.rideMessages.pauseError,
        message: t.rideMessages.pauseErrorBody,
        variant: 'warning',
      });
      return false;
    }
  }, [isRecording, pushEdge, ridePaused, t]);

  const resume = useCallback(async () => {
    if (!isRecording) return false;
    if (!ridePaused) return true;

    const { sameRide } = captureView();
    pushEdge(null);
    try {
      const ok = await resumeRideSession(userIdRef.current);
      if (!sameRide()) return false;
      if (!ok) {
        vibrate('ride_warning');
        pushEdge({
          title: t.rideMessages.resumeError,
          message: t.rideMessages.resumeErrorBody,
          variant: 'warning',
        });
        return false;
      }
      setRidePaused(false);
      vibrate('ride_resume');
      void warnIfApproximate(sameRide);
      return true;
    } catch (e) {
      console.warn('[GPS] resume ride failed', e);
      if (!sameRide()) return false;
      vibrate('ride_warning');
      const told = !(e instanceof LocationPermissionError)
        ? { title: t.rideMessages.resumeError, message: t.rideMessages.resumeErrorBody }
        : e.missing === 'services'
          ? { title: t.rideMessages.resumeLocationOff, message: t.rideMessages.resumeLocationOffBody }
          : { title: t.gpsAlpine.permissionTitle, message: t.gpsAlpine.permissionBody };
      pushEdge({ ...told, variant: 'warning' });
      return false;
    }
  }, [isRecording, pushEdge, ridePaused, t, warnIfApproximate]);

  const stopRideOnce = useCallback(async (): Promise<RideStopResult> => {
    const userId = userIdRef.current;
    const distanceKm = liveDistanceKm;
    const elapsedS = liveElapsedS;
    // Also without any movement (#569). STOP pressed with no ride sums up nothing.
    const summary: RideSummaryPayload | null =
      isRecording || distanceKm > 0 || unrecordedKm > 0
        ? { distanceKm, unrecordedKm, unrecordedS, stoppedS, stoppedM, elapsedS }
        : null;

    let stopResult: Awaited<ReturnType<typeof stopRideSession>> | null = null;
    let errorReason: string | undefined;

    // A pause/resume still waiting must not touch the view of a stopped ride.
    rideViewRef.current += 1;
    const { sameAccount, sameRide } = captureView();
    setRideStopping(true);

    try {
      stopResult = await stopRideSession(userId);
      // The numbers on the screen may be a few seconds older than the STOP.
      if (summary) {
        summary.elapsedS = stopResult.rideSeconds ?? summary.elapsedS;
        // Only the recorded one: the number on the screen may be from an older version.
        summary.elevationGainM = stopResult.elevationGainM;
        summary.stoppedS = stopResult.stoppedSeconds ?? summary.stoppedS;
        summary.stoppedM = stopResult.stoppedMeters ?? summary.stoppedM;
        if (stopResult.distanceM != null) summary.distanceKm = stopResult.distanceM / 1000;
        if (stopResult.unrecordedM != null) {
          summary.unrecordedKm = stopResult.unrecordedM / 1000;
          summary.unrecordedS = stopResult.unrecordedS;
        }
      }
    } catch (e) {
      console.warn('[GPS] stop ride failed', e);
      errorReason = e instanceof Error ? e.message : t.rideMessages.stopErrorBody;
    }

    // The ride is safe in its owner's queue; its summary, messages and game
    // rewards are not the next account's.
    if (!sameAccount()) return { navigated: false };

    // STOP failed before it ended the ride: it goes on, so it stays on the
    // screen, where it can be ended again, and there is nothing to sum up yet.
    const openRide = errorReason !== undefined && sameRide() ? getOpenRideState() : null;
    if (openRide) {
      setRideStopping(false);
      if (openRide !== 'unknown') setRidePaused(openRide === 'paused');
      setRideFinishState(null);
      pushEdge({
        title: t.rideMessages.stopError,
        message: t.rideMessages.stopRetryBody,
        variant: 'error',
      });
      // STOP may have switched these off before it failed.
      startGpsBackgroundSync();
      refreshGpsRecoveryFlag();
      getRideGpsManager(userId).startStatsUpdates();
      return { navigated: false };
    }

    if (errorReason !== undefined) {
      // The end of the ride was recorded before the failure.
      pushEdge({
        title: t.rideMessages.stopPending,
        message: t.rideMessages.stopErrorBody,
        variant: 'offline',
      });
    } else if (stopResult) {
      if (stopResult.pendingUpload > 0 || !stopResult.finalized) {
        pushEdge({
          title: t.rideMessages.stopPending,
          message: t.rideMessages.stopPendingBody,
          variant: 'offline',
        });
      } else {
        pushEdge({
          title: t.rideMessages.stopSaved,
          message: t.rideMessages.stopSavedBody,
          variant: 'success',
        });
      }
    }
    if (sameRide()) clearLiveRide();
    refreshGpsRecoveryFlag();

    const finishState = classifyRideFinishState(summary, stopResult, errorReason);

    const effects = { recordRideComplete, syncRideQuestProgress };
    applyDurableRideCompletionEffects(finishState, effects);
    // A slow server: the ride counts once the same sending ends, as it did when STOP waited for it.
    void stopResult?.sending?.then((sent) => {
      if (!sameAccount()) return;
      refreshGpsRecoveryFlag();
      if (sent) applyDurableRideCompletionEffects(classifyRideFinishState(summary, sent), effects);
    });

    setRideFinishState(finishState);

    if (finishState) {
      return { navigated: false };
    }

    return { navigated: true, target: 'Today' };
  }, [
    captureView,
    clearLiveRide,
    isRecording,
    liveDistanceKm,
    liveElapsedS,
    liveElevationGainM,
    pushEdge,
    refreshGpsRecoveryFlag,
    t,
    unrecordedKm,
    unrecordedS,
    stoppedS,
    stoppedM,
  ]);

  /**
   * STOP can wait for the network, and a screen reader can press it twice at
   * once. A second press on the same ride gets the result of the first; it ends
   * nothing and earns nothing again. The next ride, another account and a STOP
   * after a failed one are new.
   */
  const handleStopRide = useCallback((): Promise<RideStopResult> => {
    if (stoppingRef.current?.sameRide()) return stoppingRef.current.done;
    const done = stopRideOnce();
    // After the call: STOP itself marks the beginning of a new view.
    const stopping = { sameRide: captureView().sameRide, done };
    stoppingRef.current = stopping;
    const release = () => {
      if (stoppingRef.current === stopping) stoppingRef.current = null;
    };
    done.then(release, release);
    return done;
  }, [captureView, stopRideOnce]);

  return {
    isRecording,
    rideId,
    ridePaused,
    rideStopping,
    pause,
    resume,
    liveSpeed,
    liveDistanceKm,
    unrecordedKm,
    unrecordedS,
    stoppedS,
    stoppedM,
    liveElevationGainM,
    liveElapsedS,
    liveCoord,
    gpsSignal,
    gpsRecoveryVisible,
    unsentPoints,
    gpsRecoveryBusy,
    rideFinishState,
    setRideFinishState,
    onUserSessionReady,
    onOfflineAccount,
    handleGpsRecoveryPress,
    handleStartRide,
    handleStopRide,
    clearEdgeMessage: () => pushEdge(null),
  };
}
