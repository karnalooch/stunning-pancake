import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlpineRideActions, type RideAction } from '../../components/ride/alpine/AlpineRideActions';
import { useBrightnessBelt } from '../../components/ride/brightness/useBrightnessBelt';
import { RideLocationNotice, type RideLocationProblem } from '../../components/ride/alpine/RideLocationNotice';
import { RideNumbers, type RideNumbersProps } from '../../components/ride/alpine/RideNumbers';
import { RideStatus } from '../../components/ride/alpine/RideStatus';
import { rideReading } from '../../components/ride/alpine/rideReading';
import { RideGrid } from '../../components/ride/grid/RideGrid';
import { RideGridBoundary } from '../../components/ride/grid/RideGridBoundary';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineScreen } from '../../presentation/alpine/AlpineScreen';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { UnsentNotice } from '../../presentation/alpine/AppParts';
import { alpineColumnWidth, alpineGradient } from '../../presentation/alpine/styleHelpers';
import { useRideGrid } from '../../ride/rideGrid';
import { RiderPreferencesService } from '../../services/RiderPreferencesService';
import { HapticService } from '../../services/HapticService';
import { VoiceCueService } from '../../services/VoiceCueService';
import {
  ALPINE_DAY,
  ALPINE_DAY_COMPONENT,
  ALPINE_NIGHT_RIDE,
} from '../../theme/alpineIvory';
import {
  ALPINE_MAX_WIDTH,
  ALPINE_TITLE_MAX_SCALE,
} from '../../theme/alpineIvoryParts';
import { useAlpineFonts } from '../../theme/useAlpineFonts';

/**
 * ALPINE IVORY ride screen with its pause (#424 PR-10): a status bar and a plain readable counter,
 * no map and no decoration. Same facts, voice cues and testIDs as
 * `ActiveRideHUDScreen`. What is not measured is shown as "—", never as a number:
 * a speed without GPS is not a speed. Heart rate comes back together with sensors.
 */
interface RideAlpineProps {
  isRecording: boolean;
  /** The number of the ride in progress; without it there is no configurable grid. */
  rideId?: string | null;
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
  /** Only the configurable grid shows it. */
  liveElevationGainM?: number;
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

/** Below this height, or with a large text, every field gives up some room around its number. */
const COMPACT_BELOW_HEIGHT = 700;
/** From this height the numbers grow together with their fields. */
const ROOMY_FROM_HEIGHT = 780;
const ROOMY_NUMBERS = 1.2;

export const RideAlpine: React.FC<RideAlpineProps> = ({
  isRecording,
  rideId = null,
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
  liveElevationGainM = 0,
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
  const grid = useRideGrid(rideId);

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
  const reading = rideReading(
    {
      isPaused, isStopping, gpsSignal, liveSpeed, liveDistanceKm, unrecordedKm, unrecordedS, stoppedS, stoppedM,
      liveElapsedS, liveCoord,
    },
    { t, locale },
  );
  const fields: RideNumbersProps = { reading, compact, numbers, visible, night };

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

            {grid.on ? (
              <>
                <RideGridBoundary key={rideId} fallback={<RideNumbers {...fields} />} onError={grid.fail}>
                  <RideGrid
                    {...fields}
                    elevationGainM={liveElevationGainM}
                    locked={brightness.open}
                    onError={grid.fail}
                  />
                </RideGridBoundary>
                {/* The rider's layout may have no average, but the reason for its absence always shows. */}
                {reading.noAverage ? (
                  <AlpineText
                    testID="ride-no-average"
                    color={night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.ink}
                    style={styles.noAverage}
                  >
                    {`${text.avgSpeed}: ${t.rideGap.noAverage}`}
                  </AlpineText>
                ) : null}
              </>
            ) : (
              <RideNumbers {...fields} />
            )}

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
  noAverage: { textAlign: 'center' },
  noRide: { marginTop: 12, marginBottom: 20 },
  unsent: { marginTop: 12 },
});
