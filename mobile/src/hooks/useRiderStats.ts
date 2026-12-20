import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { summarizeRiderHistory } from '../home/riderStatsSummary';
import { ActivityService, type ActivityItem } from '../services/api';
import { OfflineCacheService } from '../services/OfflineCacheService';
import { withRetry } from '../services/apiRetry';
import { NetworkAppError } from '../services/appError';
import { useGameProgress } from './useGameProgress';

type RiderHistoryLoad = {
  items: ActivityItem[];
  offline: boolean;
  error: boolean;
  /** The server could not be reached; false when it answered with an error. */
  noConnection: boolean;
};

async function loadRiderHistory(): Promise<RiderHistoryLoad> {
  const owner = OfflineCacheService.currentOwner();
  try {
    const data = await withRetry(() => ActivityService.getHistory());
    const items = Array.isArray(data) ? data : [];
    OfflineCacheService.setHistory(items, owner);
    return { items, offline: false, error: false, noConnection: false };
  } catch (cause) {
    // The API client wraps its errors; one without a status never reached the server.
    const noConnection = cause instanceof NetworkAppError && cause.context?.status === undefined;
    const cached = OfflineCacheService.getHistory();

    if (Array.isArray(cached)) {
      return { items: cached, offline: true, error: false, noConnection };
    }

    return { items: [], offline: false, error: true, noConnection };
  }
}

/** Single SSOT for streak (progression) + rides/distance (API/cache). */
export function useRiderStats() {
  const { progression } = useGameProgress();
  const [items, setItems] = useState<ActivityItem[]>(
    () => OfflineCacheService.getHistory() ?? [],
  );
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState(false);
  const [noConnection, setNoConnection] = useState(false);
  const requestSequence = useRef(0);

  const refresh = useCallback(async () => {
    const requestId = ++requestSequence.current;
    setLoading(true);
    const result = await loadRiderHistory();

    if (requestId !== requestSequence.current) return;

    setItems(result.items);
    setOffline(result.offline);
    setError(result.error);
    setNoConnection(result.noConnection);
    setLoading(false);
  }, []);

  useEffect(() => {
    const requestId = ++requestSequence.current;

    void loadRiderHistory().then((result) => {
      if (requestId !== requestSequence.current) return;

      setItems(result.items);
      setOffline(result.offline);
      setError(result.error);
      setNoConnection(result.noConnection);
      setLoading(false);
    });
  }, []);

  const stats = useMemo(() => summarizeRiderHistory(items), [items]);

  return {
    ...stats,
    items,
    streakDays: progression.streakDays,
    loading,
    offline,
    error,
    noConnection,
    refresh,
  };
}
