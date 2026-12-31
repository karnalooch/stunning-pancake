import React from 'react';
import { getVisionActivityHistoryFixture, isVisionFixtures } from '../../bootstrap/visionFixtures';
import { useRiderStats } from '../../hooks/useRiderStats';
import { useWaitingRideList } from '../../hooks/useWaitingRideList';
import { useI18n } from '../../i18n/useI18n';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { AlpineTile } from '../../presentation/alpine/AlpineTile';
import { ErrorNotice, LoadingNotice, OfflineNotice, Row, Rows, SubScreen } from '../../presentation/alpine/AppParts';
import type { ActivityItem } from '../../services/api';
import { getRideGap } from '../../services/rideGaps';
import { withoutWaiting, type WaitingRide } from '../../services/waitingRides';
import { activityTypeLabel, formatActivityDate, formatKm, formatRideGap, formatRideTime, newestFirst } from '../../utils/activityFormat';
import { formatDurationSeconds } from '../../utils/activityMetrics';

/** Saved rides: the same history and phone copy as Today, with the rides still to be sent on top. */
export function HistoryAlpine({
  onBack,
  onOpenActivity,
}: {
  onBack: () => void;
  onOpenActivity: (id: number) => void;
}) {
  const { t, locale } = useI18n();
  const stats = useRiderStats();
  const fixture = getVisionActivityHistoryFixture(isVisionFixtures()) as unknown as ActivityItem[] | null;
  const waitingRides = useWaitingRideList(stats.refresh);
  const waiting = fixture ? [] : waitingRides;
  const items = newestFirst(fixture ?? withoutWaiting(stats.items, waiting));
  const { loading, offline, error } = fixture ? { loading: false, offline: false, error: false } : stats;
  const waitingRow = (ride: WaitingRide) => {
    const { metres, incomplete } = getRideGap(ride.id);
    return (
      <Row
        key={`waiting-${ride.id}`}
        testID={`history-waiting-${ride.id}`}
        label={`${activityTypeLabel(ride.type ?? 'BIKE', t)} · ${ride.distanceM === undefined ? '—' : formatKm(ride.distanceM, locale)}`}
        detail={[
          t.rideSummaryAlpine.waiting,
          ride.endMs === undefined
            ? null
            : t.appAlpine.rideEnd.replace('{date}', formatActivityDate(new Date(ride.endMs).toISOString(), locale)),
          ride.seconds === undefined ? null : formatDurationSeconds(ride.seconds),
          formatRideGap(metres, locale, t),
          incomplete ? t.rideGap.incompleteShort : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      />
    );
  };
  return (
    <SubScreen testID="history-screen" title={t.appAlpine.history} onBack={onBack}>
      {offline ? <OfflineNotice noConnection={stats.noConnection} /> : null}
      {waiting.length > 0 ? <Rows>{waiting.map(waitingRow)}</Rows> : null}
      {error && !loading ? (
        <ErrorNotice
          title={t.training.loadError}
          body={t.training.loadErrorHint}
          onRetry={() => void stats.refresh()}
          retryTestID="training-log-retry"
        />
      ) : items.length > 0 ? (
        <Rows>
          {items.map((item) => {
            const { metres, incomplete } = getRideGap(item.id);
            return (
              <Row
                key={item.id}
                testID={`training-activity-${item.id}`}
                label={`${activityTypeLabel(item.type, t)} · ${formatKm(item.distance, locale)}`}
                detail={[
                  formatActivityDate(item.start_time, locale),
                  formatRideTime(item, t),
                  formatRideGap(metres, locale, t),
                  incomplete ? t.rideGap.incompleteShort : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                onPress={() => onOpenActivity(item.id)}
              />
            );
          })}
        </Rows>
      ) : loading ? (
        <LoadingNotice />
      ) : waiting.length > 0 ? null : (
        <AlpineTile>
          <AlpineText variant="label">{t.appAlpine.noRides}</AlpineText>
          <AlpineText variant="caption">{t.appAlpine.noRidesBody}</AlpineText>
        </AlpineTile>
      )}
      {offline && stats.savedAt != null ? (
        <AlpineText testID="history-saved-at" variant="caption">
          {t.appAlpine.savedAt.replace('{date}', formatActivityDate(new Date(stats.savedAt).toISOString(), locale))}
        </AlpineText>
      ) : null}
    </SubScreen>
  );
}
