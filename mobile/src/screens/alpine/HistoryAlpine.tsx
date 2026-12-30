import React from 'react';
import { getVisionActivityHistoryFixture, isVisionFixtures } from '../../bootstrap/visionFixtures';
import { useRiderStats } from '../../hooks/useRiderStats';
import { useI18n } from '../../i18n/useI18n';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { AlpineTile } from '../../presentation/alpine/AlpineTile';
import { ErrorNotice, LoadingNotice, OfflineNotice, Row, Rows, SubScreen } from '../../presentation/alpine/AppParts';
import type { ActivityItem } from '../../services/api';
import { getRideGap } from '../../services/rideGaps';
import { activityTypeLabel, formatActivityDate, formatKm, formatRideGap, formatRideTime, newestFirst } from '../../utils/activityFormat';

/** Saved rides: the same history and phone copy as Today. */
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
  const items = newestFirst(fixture ?? stats.items);
  const { loading, offline, error } = fixture ? { loading: false, offline: false, error: false } : stats;
  return (
    <SubScreen testID="history-screen" title={t.appAlpine.history} onBack={onBack}>
      {offline ? <OfflineNotice noConnection={stats.noConnection} /> : null}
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
      ) : (
        <AlpineTile>
          <AlpineText variant="label">{t.appAlpine.noRides}</AlpineText>
          <AlpineText variant="caption">{t.appAlpine.noRidesBody}</AlpineText>
        </AlpineTile>
      )}
    </SubScreen>
  );
}
