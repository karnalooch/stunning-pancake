import React from 'react';
import { StyleSheet } from 'react-native';
import type { useRiderStats } from '../../hooks/useRiderStats';
import { useWaitingRides } from '../../hooks/useWaitingRides';
import { useI18n } from '../../i18n/useI18n';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { OfflineNotice } from '../../presentation/alpine/AppParts';
import { EntryNotice } from '../../presentation/entry/parts';

/** Above the results: when they come from the phone, and when a finished ride is not in them yet. */
export function SavedResultsNotice({
  stats,
  sendingOverdue,
  testID,
}: {
  stats: Pick<ReturnType<typeof useRiderStats>, 'items' | 'loading' | 'error' | 'offline' | 'noConnection' | 'refresh'>;
  /** Changes when the sending of rides does. */
  sendingOverdue: boolean;
  testID: string;
}) {
  const { t } = useI18n();
  const waits = useWaitingRides(sendingOverdue, stats.refresh) != null;
  if (stats.error || (stats.loading && !stats.items.length)) return null; // no results to add to
  if (stats.offline) return <OfflineNotice testID={testID} noConnection={stats.noConnection} notCounted={waits} />;
  if (!waits) return null;
  return (
    <EntryNotice testID={`${testID}-waiting`} style={styles.notice}>
      <AlpineText>{t.appAlpine.notCounted}</AlpineText>
    </EntryNotice>
  );
}

const styles = StyleSheet.create({ notice: { marginBottom: 12 } });
