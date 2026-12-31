import React, { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { RouteMap } from '../../components/ride/alpine/RouteMap';
import { useAccountAnswer } from '../../hooks/useAccountAnswer';
import { useI18n } from '../../i18n/useI18n';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import {
  ErrorNotice,
  LoadingNotice,
  OfflineNotice,
  Row,
  Rows,
  SectionTitle,
  SubScreen,
} from '../../presentation/alpine/AppParts';
import { ActivityService } from '../../services/api';
import { getRideGap } from '../../services/rideGaps';
import {
  activityTypeLabel,
  formatActivityDate,
  formatClimb,
  formatDecimal,
  formatKm,
  formatRideGap,
} from '../../utils/activityFormat';
import { averageSpeedKmh, formatDurationSeconds, recordedSeconds } from '../../utils/activityMetrics';
import { GpxExport } from './GpxExport';

/**
 * One saved ride: the same data as `ActivityDetailScreen`, without its verification: the
 * home server cannot verify rides, so a refusal there says nothing about the ride.
 */
export function ActivityAlpine({ activityId, onBack }: { activityId: number; onBack: () => void }) {
  const { t, locale } = useI18n();
  const copy = t.activityDetail;
  // A damaged link carries no ride number.
  const valid = Number.isInteger(activityId) && activityId > 0;

  const ask = useMemo(() => (valid ? () => ActivityService.getDetail(activityId) : null), [activityId, valid]);
  const { data: detail, kept, loading, noConnection, reload } = useAccountAnswer(ask);
  // Without an answer: the summary kept on the phone, without the route.
  const ride = detail ?? kept?.items.find((item) => item.id === activityId);

  if (!valid || !ride) {
    return (
      <SubScreen testID="activity-screen" title={t.appAlpine.ride} onBack={onBack}>
        {!valid ? (
          <AlpineText>{copy.unavailable}</AlpineText>
        ) : loading ? (
          <LoadingNotice />
        ) : (
          <ErrorNotice
            title={copy.unavailable}
            body={copy.loadingHint}
            onRetry={() => void reload()}
            retryTestID="activity-detail-retry"
          />
        )}
      </SubScreen>
    );
  }

  const route = detail?.route_coords ?? [];
  const hasMap = route.length >= 2;
  const { metres, seconds, incomplete } = getRideGap(ride.id);
  const gap = formatRideGap(metres, locale, t);
  const noRoute = detail
    ? copy.noRouteData
    : noConnection
      ? copy.routeUnavailableOffline
      : `${t.tabsAlpine.routeError}. ${t.tabsAlpine.tryLater}`;
  // The ride time has the gap in it and the distance does not.
  const recordedS = recordedSeconds(ride.duration, metres, seconds);
  const speed = averageSpeedKmh(ride.distance, recordedS);
  const noAverage = gap != null && recordedS == null;
  // A time with pauses in it gives only the lowest possible average.
  const withPauses = ride.duration != null && !ride.duration_without_pauses;
  const average = speed == null ? '—' : `${formatDecimal(speed, locale)} km/h`;
  const climb = formatClimb(ride.elevation_gain_m, t);
  return (
    <SubScreen testID="activity-screen" title={activityTypeLabel(ride.type, t)} onBack={onBack}>
      <AlpineText style={styles.date}>{formatActivityDate(ride.start_time, locale)}</AlpineText>
      {detail ? null : <OfflineNotice noConnection={noConnection} />}
      <Rows>
        <Row testID="activity-detail-distance" label={copy.stats.distance} value={formatKm(ride.distance, locale, 2)} />
        {gap ? (
          <Row
            testID="activity-detail-gap"
            label={gap}
            detail={[
              t.rideGap.notCounted,
              noAverage ? t.rideGap.noAverageWhy : null,
              hasMap ? t.rideGap.onMap : null,
              noAverage ? null : t.rideGap.averageWithout,
            ]
              .filter(Boolean)
              .join(' ')}
          />
        ) : null}
        {incomplete ? (
          <Row
            testID="activity-detail-incomplete"
            label={t.rideGap.incomplete}
            detail={noAverage ? t.rideGap.incompleteDistance : t.rideGap.incompleteNumbers}
          />
        ) : null}
        <Row
          testID="activity-detail-duration"
          label={copy.stats.time}
          value={formatDurationSeconds(ride.duration)}
          detail={withPauses ? t.rideTime.withPausesWhy : undefined}
        />
        <Row
          testID="activity-detail-avg-speed"
          label={copy.stats.avgSpeed}
          value={speed != null && withPauses ? t.rideTime.atLeast.replace('{speed}', average) : average}
          spokenValue={noAverage ? t.rideGap.noAverage : undefined}
        />
        <Row
          testID="activity-detail-elevation"
          label={copy.stats.elevation}
          value={[climb.value, climb.unit].filter(Boolean).join(' ')}
          spokenValue={climb.spoken}
        />
      </Rows>
      <SectionTitle>{copy.route}</SectionTitle>
      {hasMap ? (
        <RouteMap testID="activity-detail-route-map" route={route} height={280} />
      ) : (
        <AlpineText>{noRoute}</AlpineText>
      )}
      {route.length >= 2 ? <GpxExport ride={ride} /> : null}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  date: { marginBottom: 12 },
});
