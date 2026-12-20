import React, { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { RouteMap } from '../../components/ride/alpine/RouteMap';
import { useRefreshOnFocus } from '../../hooks/useRefreshOnFocus';
import { useRiderStats } from '../../hooks/useRiderStats';
import { useRideRoute } from '../../hooks/useRideRoute';
import { useWaitingRides } from '../../hooks/useWaitingRides';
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
import { EntryNotice } from '../../presentation/entry/parts';
import { getRideGapM } from '../../services/rideGaps';
import { activityTypeLabel, formatActivityDate, formatKm, formatRideGap } from '../../utils/activityFormat';
import { formatDurationSeconds } from '../../utils/activityMetrics';

const MAP_HEIGHT = 232;

/**
 * Tab "Odkrywaj" (ZAKLADKI-01, fourth APK): the rider's last route. Left out: places and
 * rewards, which the home server does not have.
 */
export function DiscoverAlpine({
  sendingOverdue = false,
  onOpenSettings,
  onOpenStartRide,
  onOpenActivity,
  onOpenHistory,
}: {
  /** From the ride screens: does anything wait longer than usual to be sent. */
  sendingOverdue?: boolean;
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
  const waiting = useWaitingRides(sendingOverdue, refresh);
  // An older ride may wait too; that changes nothing here.
  const newerWaits = waiting != null && latest?.end_time != null && waiting > Date.parse(latest.end_time);
  const hasRoute = load.state === 'ready' && load.route.length >= 2;
  // The map joins the ends of a part that was not recorded, so it is told as in the ride details.
  const gap = latest && hasRoute ? formatRideGap(getRideGapM(latest.id), locale, t) : null;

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
        detail={
          // Above a map the notice says it already.
          (offline && !hasRoute ? `${t.appAlpine.savedTitle} · ` : '') + formatActivityDate(latest.start_time, locale)
        }
        strong={`${formatKm(latest.distance, locale)} · ${formatDurationSeconds(latest.duration)}`}
        onPress={() => onOpenActivity(latest.id)}
      />
    </Rows>
  ) : null;

  const empty = !latest && !loading && !error;
  return (
    <TabScreen testID="discover-screen" title={t.tabs.discover} onOpenSettings={onOpenSettings}>
      <SectionTitle>{copy.lastRoute}</SectionTitle>
      {newerWaits ? (
        <EntryNotice testID="discover-waiting" style={styles.notice}>
          <AlpineText>{copy.newerRouteWaiting}</AlpineText>
        </EntryNotice>
      ) : null}
      {empty ? (
        <>
          <EntryNotice testID="discover-empty" style={styles.notice}>
            <AlpineText>{waiting != null ? copy.firstRouteWaiting : copy.routeEmpty}</AlpineText>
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
          {offline ? <OfflineNotice testID="discover-offline" noConnection={noConnection} /> : null}
          <View style={styles.map}>
            <RouteMap route={load.route} height={MAP_HEIGHT} testID="discover-map" showEnds />
          </View>
          {gap ? (
            <Rows>
              <Row testID="discover-gap" label={gap} detail={`${t.rideGap.notCounted} ${t.rideGap.onMap}`} />
            </Rows>
          ) : null}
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

const styles = StyleSheet.create({
  notice: { marginBottom: 12 },
  map: { marginBottom: 12 },
});
