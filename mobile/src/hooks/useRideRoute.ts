import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityService } from '../services/api';
import { isNoConnection } from '../services/appError';

type RouteLoad =
  | { state: 'loading' }
  | { state: 'error'; noConnection: boolean }
  /** Fewer than two points: the server has no route of this ride (yet). */
  | { state: 'ready'; route: [number, number][] };

async function loadRoute(id: number): Promise<RouteLoad> {
  try {
    const { route_coords } = await ActivityService.getDetail(id);
    return { state: 'ready', route: route_coords ?? [] };
  } catch (cause) {
    return { state: 'error', noConnection: isNoConnection(cause) };
  }
}

/** Route of one saved ride, only read. Without a ride it stays at loading. */
export function useRideRoute(id: number | null) {
  const [loaded, setLoaded] = useState<{ id: number; load: RouteLoad } | null>(null);
  const request = useRef(0);

  const start = useCallback(() => {
    const current = ++request.current;
    if (id === null) return;
    void loadRoute(id).then((load) => {
      if (current === request.current) setLoaded({ id, load });
    });
  }, [id]);

  useEffect(() => {
    start();
    return () => {
      request.current += 1;
    };
  }, [start]);

  const retry = useCallback(() => {
    setLoaded(null);
    start();
  }, [start]);

  // The route of the previous ride is never shown under the next one.
  const load: RouteLoad = loaded && loaded.id === id ? loaded.load : { state: 'loading' };
  return { load, retry };
}
