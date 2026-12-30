import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { RouteMap } from '../../components/ride/alpine/RouteMap';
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
import { ActivityService, type ActivityDetail, type ActivityItem } from '../../services/api';
import { isNoConnection } from '../../services/appError';
import { OfflineCacheService } from '../../services/OfflineCacheService';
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

type Loaded =
  | { state: 'loading' | 'error' }
  | { state: 'ready'; ride: ActivityDetail }
  | { state: 'cached'; ride: ActivityItem; noConnection: boolean };

async function loadRide(id: number): Promise<Loaded> {
  try {
    return { state: 'ready', ride: await ActivityService.getDetail(id) };
  } catch (cause) {
    // As in `ActivityDetailScreen`: the summary kept on the phone, without the route.
    const cached = OfflineCacheService.getHistory()?.find((item) => item.id === id);
    return cached ? { state: 'cached', ride: cached, noConnection: isNoConnection(cause) } : { state: 'error' };
  }
}

/**
 * One saved ride: the same data as `ActivityDetailScreen`, without its verification: the
 * home server cannot verify rides, so a refusal there says nothing about the ride.
 */
export function ActivityAlpine({ activityId, onBack }: { activityId: number; onBack: () => void }) {
  const { t, locale } = useI18n();
  const copy = t.activityDetail;
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  // A damaged link carries no ride number.
  const valid = Number.isInteger(activityId) && activityId > 0;

  useEffect(() => {
    if (!valid) return undefined;
    let current = true;
    void loadRide(activityId).then((next) => {
      if (current) setLoaded(next);
    });
    return () => {
      current = false;
    };
  }, [activityId, attempt, valid]);

  const retry = useCallback(() => {
    setLoaded({ state: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  if (!valid || !('ride' in loaded)) {
    return (
      <SubScreen testID="activity-screen" title={t.appAlpine.ride} onBack={onBack}>
        {!valid ? (
          <AlpineText>{copy.unavailable}</AlpineText>
        ) : loaded.state === 'loading' ? (
          <LoadingNotice />
        ) : (
          <ErrorNotice
            title={copy.unavailable}
            body={copy.loadingHint}
            onRetry={retry}
            retryTestID="activity-detail-retry"
          />
        )}
      </SubScreen>
    );
  }

  const { ride } = loaded;
  const route = loaded.state === 'ready' ? (loaded.ride.route_coords ?? []) : [];
  const hasMap = route.length >= 2;
  const { metres, seconds, incomplete } = getRideGap(ride.id);
  const gap = formatRideGap(metres, locale, t);
  const noRoute =
    loaded.state === 'ready'
      ? copy.noRouteData
      : loaded.noConnection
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
      {loaded.state === 'cached' ? <OfflineNotice noConnection={loaded.noConnection} /> : null}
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
