import { useMemo } from 'react';

import { summarizeRiderHistory } from '../home/riderStatsSummary';
import { useRideHistory } from './useAccountAnswer';
import { useGameProgress } from './useGameProgress';

/** Single SSOT for streak (progression) + rides/distance (API/cache). */
export function useRiderStats() {
  const { progression } = useGameProgress();
  const { items, loading, offline, failed, noConnection, savedAt, reload } = useRideHistory({ patient: true });
  const stats = useMemo(() => summarizeRiderHistory(items), [items]);

  return {
    ...stats,
    items,
    streakDays: progression.streakDays,
    loading,
    offline,
    error: failed,
    noConnection,
    savedAt,
    refresh: reload,
  };
}
