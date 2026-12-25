import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlpineRideActions, type RideAction } from '../../components/ride/alpine/AlpineRideActions';
import { useBrightnessBelt } from '../../components/ride/brightness/useBrightnessBelt';
import { RideLocationNotice, type RideLocationProblem } from '../../components/ride/alpine/RideLocationNotice';
import { RideField } from '../../components/ride/alpine/RideField';
import { RideMetricGrid } from '../../components/ride/alpine/RideMetricGrid';
import { RideStatus } from '../../components/ride/alpine/RideStatus';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineScreen } from '../../presentation/alpine/AlpineScreen';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { UnsentNotice } from '../../presentation/alpine/AppParts';
import { averageSpeedKmh } from '../../presentation/alpine/rideFormat';
import { recordedSeconds } from '../../utils/activityMetrics';
import { alpineColumnWidth, alpineGradient } from '../../presentation/alpine/styleHelpers';
import { RiderPreferencesService } from '../../services/RiderPreferencesService';
import { HapticService } from '../../services/HapticService';
import { VoiceCueService } from '../../services/VoiceCueService';
import {
  ALPINE_DAY,
  ALPINE_DAY_COMPONENT,
  ALPINE_NIGHT_RIDE,
  ALPINE_TYPE,
} from '../../theme/alpineIvory';
import {
  ALPINE_MAX_WIDTH,
  ALPINE_TITLE_MAX_SCALE,
} from '../../theme/alpineIvoryParts';
import { useAlpineFonts } from '../../theme/useAlpineFonts';
import { formatDecimal } from '../../utils/activityFormat';

/**
 * ALPINE IVORY ride screen with its pause (#424 PR-10): a status bar and a plain readable counter,
 * no map and no decoration. Same facts, voice cues and testIDs as
 * `ActiveRideHUDScreen`. What is not measured is shown as "—", never as a number:
 * a speed without GPS is not a speed. Heart rate comes back together with sensors.
 */
interface RideAlpineProps {
  isRecording: boolean;
  isPaused?: boolean;
  /** STOP was pressed and has no result yet; without a server that takes about 30 s. */
  isStopping?: boolean;
  /** The last action failed and the ride is as it was before it. */
  failedAction?: RideAction | null;
  /** What of the phone's location stops the recording, as the last START or resume found it. */
  locationProblem?: RideLocationProblem | null;
  onPause?: () => void;
  onResume?: () => void;
  onStop?: () => void;
  /** m/s */
  liveSpeed?: number;
  liveDistanceKm?: number;
  /** Way the phone did not record; not a part of the distance. */
  unrecordedKm?: number;
  /** The time of it, included in `liveElapsedS`; absent when not known. */
  unrecordedS?: number;
  /** Standing without a pause, left out of the average. */
  stoppedS?: number;
  stoppedM?: number;
  liveElapsedS?: number;
  liveCoord?: [number, number] | null;
  /** The phone receives GPS now. Points waiting to be sent have their own banner. */
  gpsSignal: boolean;
  gpsRecoveryVisible?: boolean;
  /** Points that wait longer than usual. The status bar says it; it is no alarm. */
  unsentPoints?: number;
  gpsRecoveryBusy?: boolean;
  onGpsRecoveryPress?: () => void;
  /** Another tab may cover the ride, which stays mounted behind it. */
  visible?: boolean;
  /** Night palette (the app's own day/night, not a separate setting). */
  night?: boolean;
  /** The way out when the screen is opened without a ride (link, old notification). */
  onBackToToday?: () => void;
}

const NO_VALUE = '—';
/** The average is shown from this much ride time and way on. */
const AVERAGE_AFTER_S = 60;
const AVERAGE_AFTER_KM = 0.2;
/** Below this height, or with a large text, every field gives up some room around its number. */
const COMPACT_BELOW_HEIGHT = 700;
/** From this height the numbers grow together with their fields. */
const ROOMY_FROM_HEIGHT = 780;
const ROOMY_NUMBERS = 1.2;

export const RideAlpine: React.FC<RideAlpineProps> = ({
  isRecording,
  isPaused = false,
  isStopping = false,
  failedAction = null,
  locationProblem = null,
  onPause,
  onResume,
  onStop,
  liveSpeed = 0,
  liveDistanceKm = 0,
  unrecordedKm = 0,
  unrecordedS,
  stoppedS = 0,
  stoppedM = 0,
  liveElapsedS = 0,
  liveCoord = null,
  gpsSignal,
  gpsRecoveryVisible = false,
  unsentPoints = 0,
  gpsRecoveryBusy = false,
  onGpsRecoveryPress,
  visible = true,
  night = false,
  onBackToToday,
}) => {
  useAlpineFonts();
  const { t, locale } = useI18n();
  const { width, height, fontScale = 1 } = useWindowDimensions();
  const didMountRef = useRef(false);

  // An ended ride waits for the server during its usual sending: no alarm, and no button here.
  const unsentOnScreen = gpsRecoveryVisible && (isRecording || isPaused) && !isStopping;

  useEffect(() => {
    VoiceCueService.setLanguage(locale === 'pl' ? 'pl-PL' : 'en-US');
    VoiceCueService.setEnabled(RiderPreferencesService.isVoiceCuesEnabled());
  }, [locale]);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (unsentOnScreen) {
      HapticService.trigger('ride_warning'); // the voice is off by default
      void VoiceCueService.speak(t.rideAlpine.unsentVoice);
    }
  }, [unsentOnScreen, t.rideAlpine.unsentVoice]);

  useEffect(() => {
    if (isPaused) {
      void VoiceCueService.speak(t.ride.paused.title);
    }
  }, [isPaused, t.ride.paused.title]);

  const text = t.rideAlpine;
  const ending = t.ride.actions.alpineEnding;
  useEffect(() => {
    if (isStopping) AccessibilityInfo.announceForAccessibility(ending);
  }, [isStopping, ending]);

  const brightness = useBrightnessBelt({
    active: visible && (isRecording || isPaused) && !isStopping,
    isPaused,
    night,
  });

  if (!isRecording && !isPaused) {
    return (
      <AlpineScreen testID="ride-none">
        <AlpineText variant="title" maxFontSizeMultiplier={ALPINE_TITLE_MAX_SCALE}>
          {text.title}
        </AlpineText>
        <AlpineText style={styles.noRide}>{text.noRide}</AlpineText>
        <AlpineButton
          label={t.startAlpine.backToToday}
          arrow="left"
          tone="secondary"
          onPress={onBackToToday}
          testID="ride-none-back"
        />
      </AlpineScreen>
    );
  }

  // The notices with a button need the room too.
  const compact = unsentOnScreen || locationProblem != null || height / fontScale < COMPACT_BELOW_HEIGHT;
  const numbers = !compact && height / fontScale >= ROOMY_FROM_HEIGHT ? ROOMY_NUMBERS : 1;
  const column = alpineColumnWidth(width);
  const { minRem, cqw, maxRem } = ALPINE_TYPE.rideSpeed;
  const speedSize = Math.min(Math.max(minRem * 16, (column * cqw) / 100), maxRem * 16) * numbers;

  // After a restart the distance is known before the first new reading.
  const measured = liveCoord != null || liveDistanceKm > 0;
  // The ride time has the gap in it and the distance does not.
  const recordedS = recordedSeconds(liveElapsedS, unrecordedKm, unrecordedS);
  const noAverage = unrecordedKm > 0 && recordedS == null;
  // Right after the start a few metres of GPS error make a false average (#701).
  const settled = recordedS != null && recordedS >= AVERAGE_AFTER_S && liveDistanceKm >= AVERAGE_AFTER_KM;
  const average = measured && settled ? averageSpeedKmh(Math.max(0, liveDistanceKm - stoppedM / 1000), recordedS - stoppedS) : null;
  const measuring = !isPaused && !isStopping;
  const searching = measuring && !gpsSignal;
  const speed =
    !measuring || searching || liveCoord == null ? NO_VALUE : formatDecimal(Math.max(0, liveSpeed) * 3.6, locale);
  // Written in the bar above; a second time here it would move the fields.
  const speedNote = isStopping ? null : isPaused ? text.pausedNote : searching ? text.waitingForGps : null;

  return (
    <View
      testID="active-ride-screen"
      style={[
        styles.root,
        { backgroundColor: night ? ALPINE_NIGHT_RIDE.screenFace.colors[0] : ALPINE_DAY.bgTop },
        alpineGradient(night ? ALPINE_NIGHT_RIDE.screenFace : ALPINE_DAY_COMPONENT.screenFaceFlat),
      ]}
    >
      <SafeAreaView
        testID={isPaused ? 'ride-paused-screen' : undefined}
        style={[styles.column, { paddingHorizontal: column * 0.045 }]}
        edges={['top', 'bottom']}
      >
        {/* No padding here: the belt is placed by where the sun button is. */}
        <View style={styles.scroll}>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            <RideStatus
              isPaused={isPaused}
              isStopping={isStopping}
              gpsSignal={gpsSignal}
              unsent={unsentOnScreen || unsentPoints > 0}
              unsentPoints={unsentPoints}
              shown={visible}
              night={night}
            />

            <RideField
              testID="ride-speed"
              main
              compact={compact}
              label={text.speed}
              value={speed}
              unit="km/h"
              accessibilityLabel={[`${text.speed}: ${speed === NO_VALUE ? text.noReading : `${speed} km/h`}`, speedNote]
                .filter(Boolean)
                .join('. ')}
              // A fifth character next to an enlarged unit would push the unit to another line.
              size={fontScale > 1 && speed.length > 4 ? speedSize * 0.84 : speedSize}
              night={night}
              style={[
                styles.speed,
                compact ? styles.speedCompact : { minHeight: Math.min(Math.max(140, column * 0.48), 208) },
              ]}
            />

            <View testID="active-ride-metrics" style={styles.metrics}>
              <RideMetricGrid
                fields
                compact={compact}
                numbers={numbers}
                night={night}
                metrics={[
                  {
                    label: text.distance,
                    value: measured ? formatDecimal(liveDistanceKm, locale) : NO_VALUE,
                    unit: 'km',
                    testID: 'ride-metric-distance',
                  },
                  {
                    label: text.time,
                    value: '',
                    clock: { elapsedS: liveElapsedS, running: measuring, visible },
                    testID: 'ride-metric-time',
                  },
                  {
                    label: text.avgSpeed,
                    value: average == null ? NO_VALUE : formatDecimal(average, locale),
                    unit: 'km/h',
                    spoken: noAverage ? t.rideGap.noAverage : undefined,
                    cause: noAverage ? t.rideGap.noAverageShort : undefined,
                    testID: 'ride-metric-average',
                  },
                ]}
              />
            </View>

            {locationProblem ? (
              <View style={styles.unsent}>
                <RideLocationNotice key={locationProblem} problem={locationProblem} />
              </View>
            ) : null}
            {/* The status bar says it first; the numbers stay where they are. */}
            {unsentOnScreen ? (
              <View style={styles.unsent}>
                <UnsentNotice visible busy={gpsRecoveryBusy} onPress={onGpsRecoveryPress} />
              </View>
            ) : null}
          </ScrollView>
          {brightness.backdrop}
          <AlpineRideActions
            sun={brightness.sun}
            onRowLayout={brightness.onRowLayout}
            onActionTouch={brightness.close}
            isPaused={isPaused}
            stopping={isStopping}
            failed={failedAction}
            night={night}
            onPause={onPause}
            onResume={onResume}
            onStop={() => onStop?.()}
            resumeTestID="ride-paused-resume"
            stopTestID={isPaused ? 'ride-paused-stop' : 'ride-stop-button'}
          />
          {brightness.belt}
        </View>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  column: { flex: 1, width: '100%', maxWidth: ALPINE_MAX_WIDTH, alignSelf: 'center', paddingBottom: 12 },
  scroll: { flex: 1 },
  content: { flexGrow: 1, paddingTop: 18.4, paddingBottom: 8 },
  noRide: { marginTop: 12, marginBottom: 20 },
  speed: { marginTop: 9.6, marginBottom: 9.6, flexGrow: 3 },
  speedCompact: { minHeight: 116 },
  metrics: { flexGrow: 2 },
  unsent: { marginTop: 12 },
});
