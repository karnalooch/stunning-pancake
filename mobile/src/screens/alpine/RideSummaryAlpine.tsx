import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import { RideMetricGrid } from '../../components/ride/alpine/RideMetricGrid';
import { isDurableRideSuccess, type RideFinishState } from '../../features/ride/model/RideFinishState';
import { useRideDelivered } from '../../features/ride/useRideDelivered';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineScreen } from '../../presentation/alpine/AlpineScreen';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { AlpineTile } from '../../presentation/alpine/AlpineTile';
import { ALPINE_LOGO } from '../../presentation/alpine/icons';
import { averageSpeedKmh, rideClock, rideDecimal } from '../../presentation/alpine/rideFormat';
import { alpineColumnWidth } from '../../presentation/alpine/styleHelpers';
import { APP_BRAND_NAME } from '../../theme/brand';
import { useAlpineFonts } from '../../theme/useAlpineFonts';

/**
 * ALPINE IVORY ride summary (#424 PR-11): same `RideFinishState`, sharing and way
 * back as `RideSummaryScreen`. "Sent" is said only when the server confirmed it, at
 * STOP or later (#476); a ride sent later gets no celebration and no rewards.
 */
interface RideSummaryAlpineProps {
  finishState: RideFinishState;
  userId: number | null;
  onShare?: () => void;
  onBackToHub?: () => void;
}

export const RideSummaryAlpine: React.FC<RideSummaryAlpineProps> = ({
  finishState,
  userId,
  onShare,
  onBackToHub,
}) => {
  useAlpineFonts();
  const { t, locale } = useI18n();
  const { width } = useWindowDimensions();
  const [logoFailed, setLogoFailed] = useState(false);
  const durableSuccess = isDurableRideSuccess(finishState);
  const deliveredLater = useRideDelivered(finishState, userId);

  useEffect(() => {
    if (!durableSuccess) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, [durableSuccess]);

  const text = t.rideSummaryAlpine;
  const { summary } = finishState;
  // Found after a restart: the ride was ended before, it only waits to be sent.
  const foundAfterRestart = finishState.kind === 'recovery-required' && !summary;
  const [title, body] =
    durableSuccess || deliveredLater
      ? [text.sentTitle, text.sentBody]
      : foundAfterRestart
        ? [text.earlierTitle, text.waitingBody]
        : finishState.kind === 'pending-finalization'
          ? [text.waitingTitle, text.waitingBody]
          : [text.errorTitle, text.errorBody];
  const average = summary ? averageSpeedKmh(summary.distanceKm, summary.elapsedS) : null;

  return (
    <AlpineScreen testID="ride-summary-screen">
      <View style={styles.header}>
        {logoFailed ? (
          <AlpineText variant="label">{APP_BRAND_NAME}</AlpineText>
        ) : (
          <Image
            accessibilityLabel={APP_BRAND_NAME}
            source={ALPINE_LOGO}
            resizeMode="contain"
            onError={() => setLogoFailed(true)}
            style={{ width: alpineColumnWidth(width) * 0.59 * 0.9, aspectRatio: 524 / 120 }}
          />
        )}
      </View>
      <AlpineText variant="title" style={styles.title}>
        {text.title}
      </AlpineText>

      <AlpineTile
        testID={deliveredLater ? 'ride-summary-delivered-later' : `ride-summary-${finishState.kind}`}
        style={styles.tile}
      >
        <View accessibilityLiveRegion="polite">
          <AlpineText variant="label">{title}</AlpineText>
          <AlpineText>{body}</AlpineText>
        </View>
      </AlpineTile>

      {summary ? (
        <View testID="ride-summary-metrics" style={styles.metrics}>
          <RideMetricGrid
            metrics={[
              {
                label: text.distance,
                value: rideDecimal(summary.distanceKm, locale),
                unit: 'km',
                testID: 'ride-summary-distance',
              },
              { label: text.time, value: rideClock(summary.elapsedS), testID: 'ride-summary-time' },
              {
                label: text.avgSpeed,
                value: average == null ? '—' : rideDecimal(average, locale),
                unit: 'km/h',
                testID: 'ride-summary-average',
              },
              {
                label: text.elevation,
                value: String(Math.round(summary.elevationGainM)),
                unit: 'm',
                testID: 'ride-summary-elevation',
              },
            ]}
          />
        </View>
      ) : null}

      <View style={styles.actions}>
        {durableSuccess ? (
          <AlpineButton
            label={text.share}
            tone="secondary"
            arrow={false}
            testID="ride-summary-share"
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
              onShare?.();
            }}
          />
        ) : null}
        <AlpineButton
          label={text.back}
          testID="ride-summary-back-home"
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
            onBackToHub?.();
          }}
        />
      </View>
    </AlpineScreen>
  );
};

const styles = StyleSheet.create({
  header: { paddingTop: 18, paddingBottom: 12 },
  title: { marginBottom: 11.2 },
  tile: { padding: 14 },
  metrics: { marginTop: 18.4 },
  actions: { marginTop: 16, gap: 12 },
});
