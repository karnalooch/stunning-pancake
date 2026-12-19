import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { RideMapView } from '../../components/RideMapView';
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
import { OfflineCacheService } from '../../services/OfflineCacheService';
import { getRideGapM } from '../../services/rideGaps';
import { ALPINE_RADIUS } from '../../theme/alpineIvory';
import { activityTypeLabel, formatActivityDate, formatDecimal, formatKm, formatRideGap } from '../../utils/activityFormat';
import { averageSpeedKmh, formatDurationSeconds, routeViewport } from '../../utils/activityMetrics';

type Loaded =
  | { state: 'loading' | 'error' }
  | { state: 'ready'; ride: ActivityDetail }
  | { state: 'cached'; ride: ActivityItem };

async function loadRide(id: number): Promise<Loaded> {
  try {
    return { state: 'ready', ride: await ActivityService.getDetail(id) };
  } catch {
    // As in `ActivityDetailScreen`: the summary kept on the phone, without the route.
    const cached = OfflineCacheService.getHistory()?.find((item) => item.id === id);
    return cached ? { state: 'cached', ride: cached } : { state: 'error' };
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
  const viewport = routeViewport(route);
  const hasMap = route.length >= 2 && viewport.center != null;
  const gap = formatRideGap(getRideGapM(ride.id), locale, t);
  const speed = averageSpeedKmh(ride.distance, ride.duration);
  return (
    <SubScreen testID="activity-screen" title={activityTypeLabel(ride.type, t)} onBack={onBack}>
      <AlpineText style={styles.date}>{formatActivityDate(ride.start_time, locale)}</AlpineText>
      {loaded.state === 'cached' ? <OfflineNotice /> : null}
      <Rows>
        <Row testID="activity-detail-distance" label={copy.stats.distance} value={formatKm(ride.distance, locale, 2)} />
        {gap ? (
          <Row
            testID="activity-detail-gap"
            label={gap}
            detail={hasMap ? `${t.rideGap.notCounted} ${t.rideGap.onMap}` : t.rideGap.notCounted}
          />
        ) : null}
        <Row testID="activity-detail-duration" label={copy.stats.time} value={formatDurationSeconds(ride.duration)} />
        <Row
          testID="activity-detail-avg-speed"
          label={copy.stats.avgSpeed}
          value={speed == null ? '—' : `${formatDecimal(speed, locale)} km/h`}
        />
      </Rows>
      <SectionTitle>{copy.route}</SectionTitle>
      {hasMap && viewport.center ? (
        <View style={styles.map} testID="activity-detail-route-map">
          <RideMapView
            userCoordinate={viewport.center}
            zoomLevel={viewport.zoom}
            routeCoordinates={route}
            showRiderMarker={false}
          />
        </View>
      ) : (
        <AlpineText>{loaded.state === 'ready' ? copy.noRouteData : copy.routeUnavailableOffline}</AlpineText>
      )}
    </SubScreen>
  );
}

const styles = StyleSheet.create({
  date: { marginBottom: 12 },
  map: { height: 280, borderRadius: ALPINE_RADIUS.tile, overflow: 'hidden' },
});
