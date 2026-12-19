import React, { useCallback, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { RideMapView } from '../../components/RideMapView';
import { useRefreshOnFocus } from '../../hooks/useRefreshOnFocus';
import { useRiderStats } from '../../hooks/useRiderStats';
import { useRideRoute } from '../../hooks/useRideRoute';
import { useI18n } from '../../i18n/useI18n';
import { AlpineButton } from '../../presentation/alpine/AlpineButton';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import {
  ErrorNotice,
  HistoryRow,
  LoadingNotice,
  OfflineNotice,
  Row,
  Rows,
  SectionTitle,
  TabScreen,
} from '../../presentation/alpine/AppParts';
import { EntryNotice, useEntryLayout } from '../../presentation/entry/parts';
import { ALPINE_DAY, ALPINE_RADIUS } from '../../theme/alpineIvory';
import { ALPINE_SCREEN_PADDING } from '../../theme/alpineIvoryParts';
import { activityTypeLabel, formatActivityDate, formatKm } from '../../utils/activityFormat';
import { fitRoute, formatDurationSeconds } from '../../utils/activityMetrics';

const MAP_HEIGHT = 232;

/**
 * Tab "Odkrywaj" (ZAKLADKI-01, fourth APK): the rider's last route. Left out: places and
 * rewards, which the home server does not have.
 */
export function DiscoverAlpine({
  onOpenSettings,
  onOpenStartRide,
  onOpenActivity,
  onOpenHistory,
}: {
  onOpenSettings: () => void;
  /** Absent while a ride is recorded. */
  onOpenStartRide?: () => void;
  onOpenActivity: (id: number) => void;
  onOpenHistory: () => void;
}) {
  const { t, locale } = useI18n();
  const copy = t.tabsAlpine;
  const { latest, loading, offline, error, noConnection, refresh } = useRiderStats();
  const { load, retry } = useRideRoute(latest?.id ?? null);
  const hasRoute = load.state === 'ready' && load.route.length >= 2;

  useRefreshOnFocus(
    useCallback(() => {
      void refresh();
      // The server may finish the route later than the rider opens the tab.
      if (!hasRoute) retry();
    }, [hasRoute, refresh, retry]),
  );

  const failed = (offlineNow: boolean, onRetry: () => void) => (
    <ErrorNotice
      testID="discover-error"
      retryTestID="discover-retry"
      title={offlineNow ? t.entry.offlineTitle : copy.routeError}
      body={offlineNow ? copy.routeOffline : copy.tryLater}
      onRetry={onRetry}
    />
  );

  const rideRow = latest ? (
    <Rows>
      <Row
        testID="discover-last-ride"
        label={activityTypeLabel(latest.type, t)}
        detail={formatActivityDate(latest.start_time, locale)}
        strong={`${formatKm(latest.distance, locale)} · ${formatDurationSeconds(latest.duration)}`}
        onPress={() => onOpenActivity(latest.id)}
      />
    </Rows>
  ) : null;

  const empty = !latest && !loading && !error;
  return (
    <TabScreen testID="discover-screen" title={t.tabs.discover} onOpenSettings={onOpenSettings}>
      <SectionTitle>{copy.lastRoute}</SectionTitle>
      {empty ? (
        <>
          <EntryNotice testID="discover-empty" style={styles.notice}>
            <AlpineText>{copy.routeEmpty}</AlpineText>
          </EntryNotice>
          {onOpenStartRide ? (
            <AlpineButton
              testID="discover-start-ride"
              tone="start"
              leadingIcon="ui-play"
              label={t.appAlpine.startRide}
              onPress={onOpenStartRide}
            />
          ) : null}
        </>
      ) : !latest ? (
        loading ? <LoadingNotice text={copy.routeLoading} /> : failed(noConnection, () => void refresh())
      ) : load.state === 'loading' ? (
        <LoadingNotice text={copy.routeLoading} />
      ) : load.state === 'error' ? (
        failed(load.noConnection, retry)
      ) : hasRoute ? (
        <>
          {offline ? <OfflineNotice testID="discover-offline" /> : null}
          <RouteMap route={load.route} />
        </>
      ) : (
        <EntryNotice testID="discover-no-route" style={styles.notice}>
          <AlpineText>{t.activityDetail.noRouteData}</AlpineText>
        </EntryNotice>
      )}
      {rideRow}
      {empty ? null : <HistoryRow onPress={onOpenHistory} testID="discover-history" />}
    </TabScreen>
  );
}

function RouteMap({ route }: { route: [number, number][] }) {
  const { column } = useEntryLayout();
  const width = column * (1 - 2 * ALPINE_SCREEN_PADDING);
  // The same centre object as long as the route is the same: a new one moves the map back.
  const view = useMemo(() => fitRoute(route, width, MAP_HEIGHT), [route, width]);
  return (
    <View style={styles.map} testID="discover-map">
      <RideMapView
        userCoordinate={view.center}
        zoomLevel={view.zoom}
        routeCoordinates={route}
        showRiderMarker={false}
        showRouteEnds
      />
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { marginBottom: 12 },
  map: {
    height: MAP_HEIGHT,
    borderRadius: ALPINE_RADIUS.tile,
    borderWidth: 1,
    borderColor: ALPINE_DAY.line,
    overflow: 'hidden',
    marginBottom: 12,
  },
});
