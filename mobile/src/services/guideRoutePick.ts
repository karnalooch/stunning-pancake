/**
 * The rider picks a GPX file (#933). The answer is a code: nothing of the file, its name or
 * its address is logged or handed on, and no copy is made.
 */
import { File } from 'expo-file-system';
import { MAX_GPX_BYTES, readGpxRoute, type GpxRefusal } from '../ride/gpxRoute';
import { ROUTE_GUIDE_ENABLED } from '../ride/routeGuideSwitch';
import { getOpenRideState } from './GpsSyncManager';
import { getActiveGpsOwner, getGpsSessionEpoch } from './gpsOwner';
import { saveGuideRoute, type RouteSaved } from './guideRouteStore';

export type RoutePickResult =
  | RouteSaved
  | GpxRefusal
  | 'cancelled'
  | 'unreadable'
  | 'rideOpen'
  | 'noAccount'
  | 'disabled';

/** The system window closed by the rider comes as an error. */
function isCancelled(error: unknown): boolean {
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  return code === 'ERR_PICKER_CANCELLED' || (typeof message === 'string' && message.includes('cancelled by the user'));
}

export async function pickGuideRoute(): Promise<RoutePickResult> {
  if (!ROUTE_GUIDE_ENABLED) return 'disabled';
  // Any open ride, also of another account or one that cannot be read: the system window
  // puts the app in the background.
  if (getOpenRideState() !== null) return 'rideOpen';
  const owner = getActiveGpsOwner();
  if (owner === null) return 'noAccount';
  const session = { owner, epoch: getGpsSessionEpoch() };
  let text: string;
  try {
    // No type filter: phones name GPX files in many ways. The content decides.
    const picked = await File.pickFileAsync();
    const file = Array.isArray(picked) ? picked[0] : picked;
    if (!file) return 'cancelled';
    // Before text(), which takes the whole file into memory. Unknown or 0 is refused too.
    const size: unknown = file.size;
    if (typeof size !== 'number' || !(size > 0)) return 'unreadable';
    if (size > MAX_GPX_BYTES) return 'tooBig';
    text = await file.text();
  } catch (error) {
    return isCancelled(error) ? 'cancelled' : 'unreadable';
  }
  if (getGpsSessionEpoch() !== session.epoch) return 'sessionChanged';
  if (getOpenRideState() !== null) return 'rideOpen';
  const reading = readGpxRoute(text);
  return 'route' in reading ? saveGuideRoute(reading.route, session) : reading.refusal;
}
