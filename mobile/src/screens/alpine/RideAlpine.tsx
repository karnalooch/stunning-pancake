import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlpineRideActions, type RideAction } from '../../components/ride/alpine/AlpineRideActions';
import { RideMetricGrid } from '../../components/ride/alpine/RideMetricGrid';
import { useBatteryPct } from '../../hooks/useBatteryPct';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineChip } from '../../presentation/alpine/AlpineChip';
import { AlpineScreen } from '../../presentation/alpine/AlpineScreen';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { UnsentNotice } from '../../presentation/alpine/AppParts';
import { averageSpeedKmh } from '../../presentation/alpine/rideFormat';
import { alpineColumnWidth, alpineGradient, alpineShadow } from '../../presentation/alpine/styleHelpers';
import { RiderPreferencesService } from '../../services/RiderPreferencesService';
import { HapticService } from '../../services/HapticService';
import { VoiceCueService } from '../../services/VoiceCueService';
import {
  ALPINE_DAY,
  ALPINE_DAY_COMPONENT,
  ALPINE_FONT_FAMILY,
  ALPINE_NIGHT_RIDE,
  ALPINE_TYPE,
} from '../../theme/alpineIvory';
import {
  ALPINE_MAX_WIDTH,
  ALPINE_RIDE_SPEED_DAY,
  ALPINE_RULE,
  ALPINE_TITLE_MAX_SCALE,
} from '../../theme/alpineIvoryParts';
import { useAlpineFonts } from '../../theme/useAlpineFonts';
import { formatDecimal } from '../../utils/activityFormat';

/**
 * ALPINE IVORY ride screen with its pause (#424 PR-10): a plain readable counter,
 * no map and no decoration. Same facts, voice cues and testIDs as
 * `ActiveRideHUDScreen`. What is not measured is shown as "—", never as a number:
 * there is no heart-rate sensor, and a speed without GPS is not a speed.
 */
interface RideAlpineProps {
  isRecording: boolean;
  isPaused?: boolean;
  /** STOP was pressed and has no result yet; without a server that takes about 30 s. */
  isStopping?: boolean;
  /** The last action failed and the ride is as it was before it. */
  failedAction?: RideAction | null;
  onPause?: () => void;
  onResume?: () => void;
  onStop?: () => void;
  /** m/s */
  liveSpeed?: number;
  liveDistanceKm?: number;
  liveElapsedS?: number;
  liveCoord?: [number, number] | null;
  /** The phone receives GPS now. Points waiting to be sent have their own banner. */
  gpsSignal: boolean;
  gpsRecoveryVisible?: boolean;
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

export const RideAlpine: React.FC<RideAlpineProps> = ({
  isRecording,
  isPaused = false,
  isStopping = false,
  failedAction = null,
  onPause,
  onResume,
  onStop,
  liveSpeed = 0,
  liveDistanceKm = 0,
  liveElapsedS = 0,
  liveCoord = null,
  gpsSignal,
  gpsRecoveryVisible = false,
  gpsRecoveryBusy = false,
  onGpsRecoveryPress,
  visible = true,
  night = false,
  onBackToToday,
}) => {
  useAlpineFonts();
  const { t, locale } = useI18n();
  const { width } = useWindowDimensions();
  const batteryPct = useBatteryPct(true);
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

  const column = alpineColumnWidth(width);
  const ink = night ? ALPINE_NIGHT_RIDE.ink : ALPINE_DAY.ink;
  const titleSize = Math.min(Math.max(27.2, column * 0.08), 33.6);
  const { minRem, cqw, maxRem } = ALPINE_TYPE.rideSpeed;
  const speedSize = Math.min(Math.max(minRem * 16, (column * cqw) / 100), maxRem * 16);

  // After a restart the distance is known before the first new reading.
  const measured = liveCoord != null || liveDistanceKm > 0;
  const average = measured ? averageSpeedKmh(liveDistanceKm, liveElapsedS) : null;
  const measuring = !isPaused && !isStopping;
  const searching = measuring && !gpsSignal;
  const speed =
    !measuring || searching || liveCoord == null ? NO_VALUE : formatDecimal(Math.max(0, liveSpeed) * 3.6, locale);
  const speedNote = isStopping ? null : isPaused ? text.pausedNote : searching ? text.gpsSearching : null;
  const gpsText = !measuring ? null : gpsSignal ? text.gpsOk : text.gpsSearching;
  const batteryText = `${text.battery} ${batteryPct == null ? NO_VALUE : `${Math.round(batteryPct)}%`}`;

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
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <View>
              <AlpineText
                accessibilityRole="header"
                color={ink}
                style={{
                  fontFamily: ALPINE_FONT_FAMILY.bold,
                  fontSize: titleSize,
                  lineHeight: titleSize * 1.1,
                  letterSpacing: titleSize * ALPINE_TYPE.trackingDisplay,
                }}
              >
                {text.title}
              </AlpineText>
              <View style={styles.rule} />
            </View>
            <AlpineChip
              testID="ride-state-chip"
              label={isStopping ? ending : isPaused ? text.paused : text.recording}
              paused={!measuring}
              night={night}
            />
          </View>
          <AlpineText testID="ride-gps-battery" variant="caption" color={ink} style={styles.facts}>
            {gpsText ? `${gpsText} · ${batteryText}` : batteryText}
          </AlpineText>

          <View
            testID="ride-speed"
            accessible
            accessibilityLabel={[`${text.speed}: ${speed === NO_VALUE ? text.noReading : `${speed} km/h`}`, speedNote]
              .filter(Boolean)
              .join('. ')}
            style={[
              styles.speed,
              { minHeight: Math.min(Math.max(140, column * 0.48), 208) },
              night
                ? {
                    backgroundColor: ALPINE_NIGHT_RIDE.speedFace,
                    borderColor: ALPINE_NIGHT_RIDE.speedBorder,
                    ...alpineShadow([ALPINE_NIGHT_RIDE.speedShadow]),
                  }
                : {
                    borderColor: ALPINE_DAY.edgeLight,
                    ...alpineGradient(ALPINE_RIDE_SPEED_DAY.face),
                    ...alpineShadow([ALPINE_RIDE_SPEED_DAY.shadow]),
                  },
            ]}
          >
            <AlpineText color={ink}>{text.speed}</AlpineText>
            <AlpineText
              color={ink}
              // Already 3 to 6 times the body text; more would push the number out of the panel.
              maxFontSizeMultiplier={1.15}
              style={{
                fontFamily: ALPINE_FONT_FAMILY.bold,
                fontSize: speedSize,
                lineHeight: speedSize * 1.05,
                letterSpacing: speedSize * -0.06,
                fontVariant: ['tabular-nums'],
              }}
            >
              {speed}
              <AlpineText color={ink} maxFontSizeMultiplier={1.5} style={styles.speedUnit}>
                {' km/h'}
              </AlpineText>
            </AlpineText>
            {speedNote ? (
              <AlpineText color={ink} style={styles.speedNote}>
                {speedNote}
              </AlpineText>
            ) : null}
          </View>

          {/* Under the speed: with a large text it would push the speed off the screen. */}
          <UnsentNotice visible={unsentOnScreen} busy={gpsRecoveryBusy} onPress={onGpsRecoveryPress} />

          <View testID="active-ride-metrics">
            <RideMetricGrid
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
                  testID: 'ride-metric-average',
                },
                {
                  label: text.heartRate,
                  value: NO_VALUE,
                  unit: text.bpm,
                  note: text.noReading,
                  testID: 'ride-metric-heart-rate',
                },
              ]}
            />
          </View>
        </ScrollView>
        <AlpineRideActions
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
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  column: { flex: 1, width: '100%', maxWidth: ALPINE_MAX_WIDTH, alignSelf: 'center', paddingBottom: 12 },
  scroll: { flex: 1 },
  content: { flexGrow: 1, paddingTop: 18.4, paddingBottom: 8 },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  rule: {
    width: ALPINE_RULE.width,
    height: ALPINE_RULE.height,
    borderRadius: ALPINE_RULE.radius,
    backgroundColor: ALPINE_RULE.color,
    marginTop: 6.4,
  },
  facts: { marginTop: 8 },
  noRide: { marginTop: 12, marginBottom: 20 },
  speed: {
    marginTop: 12.8,
    marginBottom: 18.4,
    paddingTop: 18.4,
    paddingHorizontal: 8,
    paddingBottom: 10.4,
    borderWidth: 2,
    borderRadius: ALPINE_RIDE_SPEED_DAY.radius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  speedUnit: { fontFamily: ALPINE_FONT_FAMILY.regular, fontSize: 17.12, letterSpacing: 0 },
  speedNote: { textAlign: 'center' },
});
