import React from 'react';
import { StyleSheet } from 'react-native';
import type { useRiderStats } from '../../hooks/useRiderStats';
import { useI18n } from '../../i18n/useI18n';
import { AlpineText } from '../../presentation/alpine/AlpineText';
import { OfflineNotice } from '../../presentation/alpine/AppParts';
import { EntryNotice } from '../../presentation/entry/parts';
import { getGpsStorage } from '../../services/gpsEncryptedStorage';
import { getActiveGpsOwner } from '../../services/gpsOwner';
import { hasRideWaitingToBeSent } from '../../services/GpsSyncManager';

/** Read only: a finished ride of this account that the server does not have yet. */
function rideWaits(): boolean {
  const owner = getActiveGpsOwner();
  try {
    // Without the store the question below answers "yes", to be safe; here that is not known.
    return owner != null && getGpsStorage() != null && hasRideWaitingToBeSent(owner);
  } catch {
    return false; // unreadable store: not known, so not said
  }
}

/** Above the results: when they come from the phone, and when a finished ride is not in them yet. */
export function SavedResultsNotice({
  stats,
  testID,
}: {
  stats: Pick<ReturnType<typeof useRiderStats>, 'items' | 'loading' | 'error' | 'offline' | 'noConnection'>;
  testID: string;
}) {
  const { t } = useI18n();
  if (stats.error || (stats.loading && !stats.items.length)) return null; // no results to add to
  const waits = rideWaits();
  if (stats.offline) return <OfflineNotice testID={testID} noConnection={stats.noConnection} notCounted={waits} />;
  if (!waits) return null;
  return (
    <EntryNotice testID={`${testID}-waiting`} style={styles.notice}>
      <AlpineText>{t.appAlpine.notCounted}</AlpineText>
    </EntryNotice>
  );
}

const styles = StyleSheet.create({ notice: { marginBottom: 12 } });
