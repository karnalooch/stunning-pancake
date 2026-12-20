import { mobileActivityPaths } from '@4velo/api-client';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { api } from './apiClient';
import { NetworkAppError } from './appError';
import { getActiveGpsOwner } from './gpsOwner';

/** Why there is no file; `failed` is everything that may work later. */
export type GpxFailure = 'offline' | 'unfinished' | 'noRoute' | 'timesGone' | 'failed';
export type GpxResult = 'shared' | 'cancelled' | GpxFailure;

const REFUSALS: Record<string, GpxFailure> = {
  ride_not_finished: 'unfinished',
  no_route: 'noRoute',
  point_times_gone: 'timesGone',
};
/** Answers with a reason in them; the rest stays an error of the client. */
const ANSWERED = [200, 404, 409, 410];
/** Without a time at the points Strava and others do not take the file as a ride. */
const TIMED_POINT = /<trkpt\b[^>]*>\s*(?:<ele>[^<]*<\/ele>\s*)?<time>/;

const folder = () => new Directory(Paths.cache, 'gpx-export');

/**
 * Removes the shared files. They cannot go right after sharing, because the other app may
 * still be reading, so it is done at the next export, at every start of the app and when the
 * account signs out or changes.
 */
export function clearGpxExports(): void {
  try {
    const exports = folder();
    if (exports.exists) exports.delete();
  } catch {
    // Tried again at the next start or export.
  }
}

/** Local day of the ride: it says which ride it is and nothing about the rider. */
export function gpxFileName(startTime: string): string {
  const start = new Date(startTime);
  if (Number.isNaN(start.getTime())) return '4velo.gpx';
  const part = (value: number) => String(value).padStart(2, '0');
  return `4velo-${start.getFullYear()}-${part(start.getMonth() + 1)}-${part(start.getDate())}.gpx`;
}

async function download(activityId: number): Promise<{ gpx: string } | { failure: GpxFailure }> {
  try {
    const { status, data } = await api.get<unknown>(mobileActivityPaths.sessionGpx(activityId), {
      params: { timed: 1 },
      timeout: 60_000,
      validateStatus: (code) => ANSWERED.includes(code),
    });
    if (status === 200) {
      return typeof data === 'string' && TIMED_POINT.test(data) ? { gpx: data } : { failure: 'failed' };
    }
    const code = (data as { code?: unknown } | null)?.code;
    return { failure: (typeof code === 'string' && REFUSALS[code]) || 'failed' };
  } catch (error) {
    const offline = error instanceof NetworkAppError && error.context?.status === undefined;
    return { failure: offline ? 'offline' : 'failed' };
  }
}

/**
 * Gets the GPX of a ride from the server and opens the share window of the phone, only on
 * the rider's request. `wanted` turns false when the rider has left the screen: then, as
 * after a change of the account, no file is written and no window opens.
 */
export async function shareRideGpx(
  ride: { id: number; start_time: string },
  wanted: () => boolean,
): Promise<GpxResult> {
  clearGpxExports();
  const owner = getActiveGpsOwner();
  const stillWanted = () => wanted() && getActiveGpsOwner() === owner;
  const answer = await download(ride.id);
  if (!stillWanted()) return 'cancelled';
  if ('failure' in answer) return answer.failure;
  try {
    if (!(await Sharing.isAvailableAsync())) return 'failed';
    if (!stillWanted()) return 'cancelled';
    const exports = folder();
    exports.create({ intermediates: true, idempotent: true });
    const file = new File(exports, gpxFileName(ride.start_time));
    file.create({ overwrite: true });
    file.write(answer.gpx);
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/gpx+xml',
      UTI: 'com.topografix.gpx',
      dialogTitle: file.name,
    });
    return 'shared';
  } catch {
    clearGpxExports();
    return 'failed';
  }
}
