import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlpineRideActions, type RideAction } from '../../components/ride/alpine/AlpineRideActions';
import { useBrightnessBelt } from '../../components/ride/brightness/useBrightnessBelt';
import { RideLocationNotice, useRideLocationProblem, type RideLocationProblem } from '../../components/ride/alpine/RideLocationNotice';
import { RideNumbers, type RideNumbersProps } from '../../components/ride/alpine/RideNumbers';
import { RideStatus } from '../../components/ride/alpine/RideStatus';
import { RouteGuideBar } from '../../components/ride/alpine/RouteGuideBar';
import { rideReading } from '../../components/ride/alpine/rideReading';
import { RideGridBoundary } from '../../components/ride/grid/RideGridBoundary';
import { EditableRideGrid } from '../../components/ride/layoutEditor/EditableRideGrid';
import { LayoutNotice } from '../../components/ride/layoutEditor/LayoutNotice';
import { useGuideRoute } from '../../hooks/useGuideRoute';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineScreen } from '../../presentation/alpine/AlpineScreen';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { UnsentNotice } from '../../presentation/alpine/AppParts';
import { alpineColumnWidth, alpineGradient } from '../../presentation/alpine/styleHelpers';
import { useRideGrid } from '../../ride/rideGrid';
import { RIDE_GRID_ENABLED } from '../../ride/rideViews';
import { ROUTE_GUIDE_ENABLED } from '../../ride/routeGuideSwitch';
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
 * no decoration; a map only as a field of the grid, in a version that has it. Same facts, voice cues and testIDs as
 * `ActiveRideHUDScreen`. What is not measured is shown as "—", never as a number:
 * a speed without GPS is not a speed. Heart rate comes back together with sensors.
 */
interface RideAlpineProps {
  isRecording: boolean;
  /** The number of the ride in progress; without it there is no configurable grid. */
  rideId?: string | null;
  /** Whose ride it is; the line on the map is kept for one account. */
  accountId?: number | null;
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
  /** Opens the part of Settings about rides; offered on pause only. */
  onSetUpScreen?: () => void;
  /** The way out when the screen is opened without a ride (link, old notification). */
  onBackToToday?: () => void;
}

/** Below this height, or with a large text, every field gives up some room around its number. */
const COMPACT_BELOW_HEIGHT = 700;
/** From this height the numbers grow together with their fields. */
const ROOMY_FROM_HEIGHT = 780;
const ROOMY_NUMBERS = 1.2;
/** The place of the route line on the map while there is none; undefined: the map has no such line. */
const NO_GUIDE_LINE: [number, number][][] | undefined = ROUTE_GUIDE_ENABLED ? [] : undefined;

export const RideAlpine: React.FC<RideAlpineProps> = ({
  isRecording,
  rideId = null,
  accountId = null,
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
  onSetUpScreen,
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
  const guide = useGuideRoute(isRecording || isPaused, accountId, rideId);
  /** The ride whose layout is being edited. */
  const [edited, setEdited] = useState<string | null>(null);
  /** Two fingers are on the map: nothing under them scrolls. */
  const [mapHeld, setMapHeld] = useState(false);
  // STOP, the end of the ride, another ride and a grid that failed close the editor in the same
  // frame, without asking or saving; a failed STOP comes back to the fields.
  const editing = edited !== null && edited === rideId && grid.on && !isStopping && (isRecording || isPaused);
  if (edited !== null && !editing) setEdited(null);
  const unsolved = useRideLocationProblem(isRecording || isPaused ? locationProblem : null);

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
  const compact = unsentOnScreen || locationProblem != null || guide != null || height / fontScale < COMPACT_BELOW_HEIGHT;
  const numbers = !compact && height / fontScale >= ROOMY_FROM_HEIGHT ? ROOMY_NUMBERS : 1;
  const column = alpineColumnWidth(width);
  const reading = rideReading(
    {
      isPaused, isStopping, gpsSignal, liveSpeed, liveDistanceKm, unrecordedKm, unrecordedS, stoppedS, stoppedM,
      liveElapsedS, liveCoord,
    },
    { t, locale },
  );
  /** The status bar says it first; the numbers stay where they are. */
  const unsent = unsentOnScreen ? (
    <View style={styles.unsent}>
      <UnsentNotice visible busy={gpsRecoveryBusy} onPress={onGpsRecoveryPress} />
    </View>
  ) : null;
  const location = unsolved ? (
    <View style={styles.unsent}>
      <RideLocationNotice key={unsolved} problem={unsolved} />
    </View>
  ) : null;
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
          {/* The editor scrolls its fields itself, between the status bar and the buttons. */}
          <ScrollView
            style={styles.scroll}
            scrollEnabled={!editing && !mapHeld}
            contentContainerStyle={[styles.content, editing ? styles.editing : null]}
          >
            <RideStatus
              isPaused={isPaused}
              isStopping={isStopping}
              gpsSignal={gpsSignal}
              unsent={unsentOnScreen || unsentPoints > 0}
              unsentPoints={unsentPoints}
              shown={visible}
              night={night}
            />

            {RIDE_GRID_ENABLED ? <LayoutNotice rideId={rideId} shown={visible && !isStopping} night={night} /> : null}

            {/* Stays mounted with the editor open: what it counts and tells goes on. */}
            {guide ? (
              <RouteGuideBar key={guide.id} ride={guide.id} route={guide.route} running={!isPaused && !isStopping} night={night} />
            ) : null}

            {/* Outside the grid, so it is there with the fixed fields too. The pause decides, not the speed. */}
            {RIDE_GRID_ENABLED && onSetUpScreen && isPaused && !isStopping && !editing ? (
              <AlpineButton
                testID="ride-set-up-screen"
                tone={night ? 'ride' : 'secondary'}
                night={night}
                arrow={false}
                label={t.rideLayout.setUp}
                onPress={onSetUpScreen}
                style={styles.setUp}
              />
            ) : null}

            {grid.on ? (
              <RideGridBoundary key={rideId} fallback={<RideNumbers {...fields} />} onError={grid.fail}>
                <EditableRideGrid
                  {...fields}
                  ride={{ isRecording, ridePaused: isPaused, rideId, liveDistanceKm }}
                  position={{ accountId, coord: liveCoord, gpsSignal, guideSegments: guide?.line ?? NO_GUIDE_LINE }}
                  stopping={isStopping}
                  editing={editing}
                  onEditing={(open) => setEdited(open ? rideId : null)}
                  footer={
                    <>
                      {location}
                      {unsent}
                    </>
                  }
                  elevationGainM={liveElevationGainM}
                  locked={brightness.open}
                  mapHeld={mapHeld}
                  onMapHeld={setMapHeld}
                  onError={grid.fail}
                />
              </RideGridBoundary>
            ) : (
              <RideNumbers {...fields} />
            )}

            {/* In the editor both scroll with the fields: with a large text there is no room for them and it. */}
            {editing ? null : location}
            {editing ? null : unsent}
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
            onStop={() => {
              onStop?.();
              // Here too: a STOP that fails at once may never get to be drawn as `isStopping`.
              setEdited(null);
            }}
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
  setUp: { marginTop: 10, minHeight: 48, paddingVertical: 4 },
  // Exactly the height of the screen, so only the fields in the editor scroll.
  editing: { flexShrink: 1, flexBasis: 0 },
  noRide: { marginTop: 12, marginBottom: 20 },
  unsent: { marginTop: 12 },
});
