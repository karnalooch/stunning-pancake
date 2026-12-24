import { useCallback, useEffect, useRef, useState } from 'react';

import { ActivityService, type CityHubSummary, type EventSummary, type LeaderboardEntry } from '../services/api';
import { NetworkAppError, isNoConnection } from '../services/appError';

export type ClubEventState =
  | { kind: 'loading' | 'none' | 'offline' | 'error' }
  | {
      kind: 'event';
      event: EventSummary;
      participating: boolean;
      /** The top of the ranking; empty for whoever does not take part. */
      rows: LeaderboardEntry[];
      /** The own result when it is below those rows. */
      below: { rank: number; km: number } | null;
      /** After joining or leaving: the rows are not read yet, or could not be. */
      ranking?: 'loading' | 'failed';
    };

function fromSummary(data: CityHubSummary): ClubEventState {
  const event = data.active_event;
  if (!event) return { kind: 'none' };
  const mine = data.my_rank?.scope === 'event' ? data.my_rank : null;
  // An older server does not say it; a place in the event ranking does.
  const participating = data.participating ?? mine?.rank != null;
  // An older server sends the ranking to everybody: the app shows it to participants only.
  const rows = participating ? data.leaderboard : [];
  const below =
    participating && mine?.rank != null && !rows.some((row) => row.is_me)
      ? { rank: mine.rank, km: mine.score_km }
      : null;
  return { kind: 'event', event, participating, rows, below };
}

async function load(): Promise<ClubEventState> {
  try {
    return fromSummary(await ActivityService.getCityHubSummary());
  } catch (cause) {
    // A server that does not offer this address has no event to show.
    if (cause instanceof NetworkAppError && cause.context?.status === 404) return { kind: 'none' };
    // A remembered ranking is not shown: somebody may have left it since (KLUB-01).
    return { kind: isNoConnection(cause) ? 'offline' : 'error' };
  }
}

/** The one event of the Klub tab. What is on the screen stays until the new answer is in. */
export function useClubEvent() {
  const [state, setState] = useState<ClubEventState>({ kind: 'loading' });
  const sequence = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    const next = await load();
    if (request === sequence.current) setState(next);
    return next;
  }, []);

  /**
   * The server has taken a join or a leave: the card says so at once. A read that fails
   * afterwards takes nothing of it back.
   */
  const settle = useCallback(async (eventId: number, participating: boolean) => {
    const request = ++sequence.current;
    const told = (ranking: 'loading' | 'failed') =>
      setState((now) =>
        now.kind === 'event' && now.event.id === eventId
          ? { ...now, participating, rows: [], below: null, ranking }
          : now,
      );
    told('loading');
    const next = await load();
    if (request !== sequence.current) return;
    if (next.kind === 'offline' || next.kind === 'error') told('failed');
    else setState(next);
  }, []);

  const retry = useCallback(() => {
    setState({ kind: 'loading' });
    void refresh();
  }, [refresh]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { state, refresh, retry, settle };
}
