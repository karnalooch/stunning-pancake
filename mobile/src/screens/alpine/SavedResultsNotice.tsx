import React from 'react';
import type { useRiderStats } from '../../hooks/useRiderStats';
import { OfflineNotice } from '../../presentation/alpine/AppParts';
import { getActiveGpsOwner } from '../../services/gpsOwner';
import { hasRideWaitingToBeSent } from '../../services/GpsSyncManager';

/** Read only: a finished ride of this account that the server does not have yet. */
function rideWaits(): boolean {
  const owner = getActiveGpsOwner();
  try {
    return owner != null && hasRideWaitingToBeSent(owner);
  } catch {
    return false; // unreadable store: not known, so not said
  }
}

/** Above results counted from the rides kept on the phone. */
export function SavedResultsNotice({
  stats,
  testID,
}: {
  stats: Pick<ReturnType<typeof useRiderStats>, 'offline' | 'noConnection'>;
  testID: string;
}) {
  if (!stats.offline) return null;
  return <OfflineNotice testID={testID} noConnection={stats.noConnection} notCounted={rideWaits()} />;
}
