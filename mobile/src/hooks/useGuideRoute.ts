/**
 * The stored route for the ride on the screen (#933, A0-2): read once per ride, prepared for the
 * guidance and as a line for the map. With the feature off nothing is read.
 */
import { useEffect, useState } from 'react';
import { guideKey } from '../ride/guideProgress';
import { prepareRoute, type PreparedRoute } from '../ride/routeGuide';
import { ROUTE_GUIDE_ENABLED } from '../ride/routeGuideSwitch';
import { errorName } from '../services/appError';

export type ScreenGuide = {
  /** Of the ride and account it was read for. */
  id: string;
  route: PreparedRoute;
  /** [longitude, latitude]; the same object for as long as the route is. */
  line: [number, number][][];
};

export function useGuideRoute(riding: boolean, accountId: number | null, rideId: string | null): ScreenGuide | null {
  const id = ROUTE_GUIDE_ENABLED && riding ? guideKey(accountId, rideId) : null;
  const [loaded, setLoaded] = useState<ScreenGuide | null>(null);

  useEffect(() => {
    if (id === null) return undefined;
    let alive = true;
    // Loaded here: a version with the feature off asks for nothing of the store.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { loadGuideRoute } = require('../services/guideRouteStore') as typeof import('../services/guideRouteStore');
    loadGuideRoute()
      .then((route) => {
        if (!alive || !route) return;
        setLoaded({
          id,
          route: prepareRoute(route),
          line: route.segments.map((points) => points.map(({ lat, lon }): [number, number] => [lon, lat])),
        });
      })
      // The name only: a message could quote the route.
      .catch((error) => console.warn('[ROUTE] not prepared', errorName(error)));
    return () => {
      alive = false;
    };
  }, [id]);

  return loaded && loaded.id === id ? loaded : null;
}
