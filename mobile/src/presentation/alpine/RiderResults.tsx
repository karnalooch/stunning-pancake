import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { useRiderStats } from '../../hooks/useRiderStats';
import { useI18n } from '../../i18n/useI18n';
import { ALPINE_ENTRY, ALPINE_TODAY } from '../../theme/alpineIvoryParts';
import { formatKm } from '../../utils/activityFormat';
import { EntryNotice } from '../entry/parts';
import { AlpineText } from './AlpineText';
import { AlpineTile } from './AlpineTile';
import { ErrorNotice, LoadingNotice, SectionTitle } from './AppParts';

/** "Twoje wyniki": distance and number of rides, counted on the phone from the history. */
export function RiderResults({
  stats,
  children,
}: {
  stats: Pick<ReturnType<typeof useRiderStats>, 'items' | 'loading' | 'error' | 'noConnection' | 'refresh'>;
  /** What to do while there is no ride yet. */
  children?: React.ReactNode;
}) {
  const { t, locale } = useI18n();
  const copy = t.tabsAlpine;
  const { loading, error, noConnection, refresh } = stats;
  // A ride still going on is not a result yet.
  const items = stats.items.filter((item) => item.end_time);
  const metres = items.reduce((sum, item) => sum + Math.max(0, item.distance ?? 0), 0);
  return (
    <>
      <SectionTitle>{copy.results}</SectionTitle>
      {items.length > 0 ? (
        <AlpineTile testID="rider-results" style={styles.tile}>
          <Figure label={copy.distance} value={formatKm(metres, locale)} />
          <Figure label={copy.activities} value={String(items.length)} />
        </AlpineTile>
      ) : loading ? (
        <LoadingNotice text={copy.resultsLoading} />
      ) : error ? (
        <ErrorNotice
          testID="rider-results-error"
          retryTestID="rider-results-retry"
          title={noConnection ? t.entry.offlineTitle : copy.resultsError}
          body={noConnection ? copy.resultsOffline : copy.tryLater}
          onRetry={() => void refresh()}
        />
      ) : (
        <>
          <EntryNotice testID="rider-results-empty" style={styles.notice}>
            <AlpineText>{copy.resultsEmpty}</AlpineText>
          </EntryNotice>
          {children}
        </>
      )}
    </>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={styles.figure}>
      <AlpineText variant="label" style={styles.value}>
        {value}
      </AlpineText>
      <AlpineText variant="caption" color={ALPINE_ENTRY.summaryLabel}>
        {label}
      </AlpineText>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 16,
    rowGap: 12,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  // As wide as its longest line at least, so a large text goes under the other figure, not into two parts.
  figure: { flexGrow: 1, minWidth: '40%', maxWidth: '100%' },
  value: { ...ALPINE_TODAY.heading },
  notice: { marginBottom: 12 },
});
