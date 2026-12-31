import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityService, type ActivityItem } from '../services/api';
import { withRetry } from '../services/apiRetry';
import { isNoConnection } from '../services/appError';
import { getGpsSessionEpoch, subscribeActiveGpsOwner } from '../services/gpsOwner';
import type { RequestSession, SavedHistory } from '../services/historyStore';
import { OfflineCacheService } from '../services/OfflineCacheService';

export type AccountAnswer<T> = {
  /** True also while the server is asked again. */
  loading: boolean;
  /** What the server said. */
  data: T | null;
  /** The history kept on the phone, only while there is no `data`. */
  kept: SavedHistory | null;
  failed: boolean;
  /** The server could not be reached; false when it answered with an error. */
  noConnection: boolean;
};

/** `failed`: for a request that tries more than once, called at each failure. */
type Ask<T> = (session: RequestSession, failed: (cause: unknown) => void) => Promise<T>;

const LOADING = { loading: true, data: null, kept: null, failed: false, noConnection: false };

/**
 * What a screen may show of the rides of the signed-in account. Until the server answers it is only
 * "loading"; the history kept on the phone comes after a failure that is not a refusal, never before
 * it, also when asked again: only what the server itself said in this session stays meanwhile. An
 * answer belongs to the account that asked: after a change of the account it is dropped, also on a
 * screen that stayed open, and while the account is not known nothing is asked. `ask` null: nothing
 * to ask for. A new `ask` starts over.
 */
export function useAccountAnswer<T>(ask: Ask<T> | null) {
  const [held, setHeld] = useState<{ ask: Ask<T>; epoch: number; answer: AccountAnswer<T> } | null>(null);
  const turn = useRef(0);

  const request = useCallback(async () => {
    const mine = ++turn.current;
    const session = OfflineCacheService.currentOwner();
    // Nobody known (new credentials are being checked): whose the answer would be is not known either.
    if (!ask || !session) return;
    const epoch = getGpsSessionEpoch();
    let step = 0;
    const show = (answer: AccountAnswer<T>) => setHeld({ ask, epoch, answer });
    const afterFailure = async (cause: unknown, last: boolean) => {
      const at = ++step;
      const kept = await OfflineCacheService.historyAfter(cause, session);
      if (mine !== turn.current || at !== step || epoch !== getGpsSessionEpoch()) return;
      const noConnection = isNoConnection(cause);
      if (kept) show({ loading: !last, data: null, kept, failed: false, noConnection });
      else show(last ? { ...LOADING, loading: false, failed: true, noConnection } : LOADING);
    };

    try {
      const data = await ask(session, (cause) => void afterFailure(cause, false));
      step += 1;
      if (mine !== turn.current || epoch !== getGpsSessionEpoch()) return;
      show({ ...LOADING, loading: false, data });
    } catch (cause) {
      await afterFailure(cause, true);
    }
  }, [ask]);

  const reload = useCallback(() => {
    setHeld((now) => (now?.answer.data != null ? { ...now, answer: { ...now.answer, loading: true } } : null));
    return request();
  }, [request]);

  useEffect(() => {
    void request();
    const unsubscribe = subscribeActiveGpsOwner((owner) => {
      turn.current += 1;
      setHeld(null);
      if (owner !== null) void request();
    });
    return () => {
      turn.current += 1;
      unsubscribe();
    };
  }, [request]);

  const isCurrent = held !== null && held.ask === ask && held.epoch === getGpsSessionEpoch();
  const answer: AccountAnswer<T> = isCurrent ? held.answer : LOADING;
  return { ...answer, reload };
}

async function askHistory(session: RequestSession): Promise<ActivityItem[]> {
  const data = await ActivityService.getHistory();
  const items = Array.isArray(data) ? data : [];
  OfflineCacheService.setHistory(items, session);
  return items;
}

const askHistoryPatiently: Ask<ActivityItem[]> = (session, failed) =>
  withRetry(() =>
    askHistory(session).catch((cause: unknown) => {
      failed(cause);
      throw cause;
    }),
  );

const NONE: ActivityItem[] = [];

/** The ride history. `patient`: the server is asked up to three times; `skip`: not at all. */
export function useRideHistory({ patient = false, skip = false } = {}) {
  const { data, kept, ...rest } = useAccountAnswer(skip ? null : patient ? askHistoryPatiently : askHistory);
  return { ...rest, items: data ?? kept?.items ?? NONE, offline: kept !== null, savedAt: kept?.savedAt ?? null };
}
