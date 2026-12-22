import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { RideMetricGrid } from '../../components/ride/alpine/RideMetricGrid';
import { isDurableRideSuccess, type RideFinishState } from '../../features/ride/model/RideFinishState';
import { useRideDelivered } from '../../features/ride/useRideDelivered';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineScreen } from '../../presentation/alpine/AlpineScreen';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { AlpineTile } from '../../presentation/alpine/AlpineTile';
import { EdgeNotice } from '../../presentation/alpine/AppParts';
import { averageSpeedKmh, rideClock } from '../../presentation/alpine/rideFormat';
import { recordedSeconds } from '../../utils/activityMetrics';
import { EntryLink, EntryLogo } from '../../presentation/entry/parts';
import type { RideEdgeMessage } from '../../services/apiRetry';
import { HapticService } from '../../services/HapticService';
import { ALPINE_LONG_TITLE_MAX_SCALE } from '../../theme/alpineIvoryParts';
import { useAlpineFonts } from '../../theme/useAlpineFonts';
import { formatClimb, formatDecimal, formatRideGap } from '../../utils/activityFormat';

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
  /** Opens "Check GPS"; offered after a gap in the recording. */
  onCheckGps?: () => void;
  /** Opens "Send feedback"; missing while a ride is still on. */
  onReport?: () => void;
  /** E.g. sharing did not work. */
  rideEdgeMessage?: RideEdgeMessage | null;
  onDismissRideEdgeMessage?: () => void;
}

export const RideSummaryAlpine: React.FC<RideSummaryAlpineProps> = ({
  finishState,
  userId,
  onShare,
  onBackToHub,
  onCheckGps,
  onReport,
  rideEdgeMessage,
  onDismissRideEdgeMessage,
}) => {
  useAlpineFonts();
  const { t, locale } = useI18n();
  const durableSuccess = isDurableRideSuccess(finishState);
  const deliveredLater = useRideDelivered(finishState, userId);

  useEffect(() => {
    if (!durableSuccess) return;
    HapticService.success();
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
          : // STOP failed after it was recorded; otherwise the ride is still on the ride screen.
            [text.waitingTitle, text.retryBody];
  const gap = formatRideGap((summary?.unrecordedKm ?? 0) * 1000, locale, t);
  // The way through a gap is movement: then the gap itself is explained below.
  const noMovement = summary != null && !(summary.distanceKm > 0) && !gap;
  // The ride time has the gap in it and the distance does not.
  const recordedS = summary ? recordedSeconds(summary.elapsedS, summary.unrecordedKm ?? 0, summary.unrecordedS) : null;
  const average = summary && recordedS != null ? averageSpeedKmh(summary.distanceKm, recordedS - (summary.stoppedS ?? 0)) : null;
  const climb = formatClimb(summary?.elevationGainM);
  const noAverage = gap != null && recordedS == null;

  return (
    <AlpineScreen testID="ride-summary-screen">
      <View style={styles.header}>
        <EntryLogo width={150} />
      </View>
      <AlpineText variant="title" maxFontSizeMultiplier={ALPINE_LONG_TITLE_MAX_SCALE} style={styles.title}>
        {text.title}
      </AlpineText>

      <EdgeNotice testID="ride-summary-message" message={rideEdgeMessage} onDismiss={onDismissRideEdgeMessage} />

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
                value: formatDecimal(summary.distanceKm, locale),
                unit: 'km',
                testID: 'ride-summary-distance',
              },
              { label: text.time, value: rideClock(summary.elapsedS), testID: 'ride-summary-time' },
              {
                label: text.avgSpeed,
                value: average == null ? '—' : formatDecimal(average, locale),
                unit: 'km/h',
                spoken: noAverage ? t.rideGap.noAverage : undefined,
                testID: 'ride-summary-average',
              },
              {
                label: text.elevation,
                value: climb ?? '—',
                unit: climb == null ? undefined : 'm',
                spoken: climb == null ? t.activityDetail.stats.noData : undefined,
                testID: 'ride-summary-elevation',
              },
            ]}
          />
        </View>
      ) : null}

      {noMovement ? (
        <AlpineText testID="ride-summary-no-movement" style={styles.noMovement}>
          {text.noMovement}
        </AlpineText>
      ) : null}

      {gap ? (
        <AlpineTile testID="ride-summary-gap" style={[styles.tile, styles.gap]}>
          <AlpineText variant="label">{gap}</AlpineText>
          <AlpineText>{`${t.rideGap.notCounted} ${noAverage ? t.rideGap.noAverageWhy : t.rideGap.averageWithout}`}</AlpineText>
          {onCheckGps ? (
            <>
              <AlpineText testID="ride-summary-gap-hint" style={styles.hint}>
                {t.rideGap.hint}
              </AlpineText>
              <AlpineButton
                label={t.rideGap.check}
                tone="secondary"
                testID="ride-summary-check-gps"
                onPress={onCheckGps}
              />
            </>
          ) : null}
        </AlpineTile>
      ) : null}

      <View style={styles.actions}>
        {durableSuccess ? (
          <AlpineButton
            label={text.share}
            tone="secondary"
            arrow={false}
            testID="ride-summary-share"
            onPress={() => {
              HapticService.medium();
              onShare?.();
            }}
          />
        ) : null}
        <AlpineButton
          label={text.back}
          testID="ride-summary-back-home"
          onPress={() => {
            HapticService.heavy();
            onBackToHub?.();
          }}
        />
        {onReport ? <EntryLink testID="ride-summary-report" label={t.feedback.title} onPress={onReport} /> : null}
      </View>
    </AlpineScreen>
  );
};

const styles = StyleSheet.create({
  header: { paddingTop: 18, paddingBottom: 12 },
  title: { marginBottom: 11.2 },
  tile: { padding: 14 },
  metrics: { marginTop: 18.4 },
  noMovement: { marginTop: 12 },
  gap: { marginTop: 12 },
  hint: { marginTop: 9.6, marginBottom: 12 },
  actions: { marginTop: 16, gap: 12 },
});
