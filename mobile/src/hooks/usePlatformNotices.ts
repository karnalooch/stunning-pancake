/* eslint-disable react-hooks/set-state-in-effect -- T94 legacy lint baseline: preserve existing mount/load behavior while real mobile lint is activated. */
import { useCallback, useEffect, useState } from 'react';
import { createAppMmkv } from '../services/mmkvStorage';
import { NoticeService, type PlatformNoticeDto } from '../services/api';

const DISMISSED_KEY = 'platform_notice_dismissed_ids';
const REFRESH_MS = 5 * 60 * 1000;
/** The server sorts the severity as a word, so the order is made here. */
const ORDER = { critical: 0, warning: 1, info: 2 };

function getDismissedIds(): Set<number> {
  try {
    const store = createAppMmkv();
    const raw = store.getString(DISMISSED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as number[];
    return new Set(parsed);
  } catch {
    return new Set();
  }
}

function saveDismissedIds(ids: Set<number>) {
  try {
    const store = createAppMmkv();
    store.set(DISMISSED_KEY, JSON.stringify([...ids]));
  } catch {
    /* ignore */
  }
}

/** The most important notice the rider has not closed yet. */
export function usePlatformNotices(tenantId?: string | null) {
  const [notices, setNotices] = useState<PlatformNoticeDto[]>([]);
  const [dismissed, setDismissed] = useState<Set<number>>(() => getDismissedIds());

  useEffect(() => {
    let current = true;
    const refresh = async () => {
      try {
        const answer = await NoticeService.getActive(tenantId ?? undefined);
        const sorted = [...answer].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
        if (current) setNotices(sorted);
      } catch {
        // Without an answer a notice stays until its own end.
        if (current) setNotices((kept) => kept.filter((n) => !n.ends_at || Date.parse(n.ends_at) > Date.now()));
      }
    };
    setNotices([]);
    void refresh();
    const interval = setInterval(() => void refresh(), REFRESH_MS);
    return () => {
      current = false;
      clearInterval(interval);
    };
  }, [tenantId]);

  const dismiss = useCallback(
    (id: number) => {
      const next = new Set(dismissed).add(id);
      setDismissed(next);
      saveDismissedIds(next);
    },
    [dismissed],
  );

  return { notice: notices.find((n) => !dismissed.has(n.id)) ?? null, dismiss };
}
