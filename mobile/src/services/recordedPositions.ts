/**
 * The place where the location task hands a position on once the recording has done its part
 * (#933, A1). Empty until somebody comes: GpsSyncManager knows nobody by name and loads nothing
 * for it, and whoever comes does not import GpsSyncManager.
 */
import type { LocationObject } from 'expo-location';
import { errorName } from './appError';

/**
 * The ride being recorded now, neither paused nor ended; `sinceMs` changes with every resume. `key`:
 * its account and start, the same also when `id` changes to the one of the server; '' when not known.
 */
export type RecordingRide = { id: number; owner: number; sinceMs: number | null; key: string };
export type RecordedPosition = Pick<LocationObject, 'coords' | 'timestamp'>;
/** Not awaited: it must end by itself and quickly. `ride` asks the store, so it is true when called. */
export type PositionWatcher = (ride: () => RecordingRide | null, positions: RecordedPosition[]) => void;

const watchers = new Set<PositionWatcher>();

export function watchRecordedPositions(watcher: PositionWatcher): void {
  watchers.add(watcher);
}

/** An error of one is neither the recording's nor another watcher's. */
const tellAll: PositionWatcher = (ride, positions) => {
  for (const watcher of watchers) {
    try {
      watcher(ride, positions);
    } catch (error) {
      console.warn('[GPS] watcher of positions', errorName(error));
    }
  }
};

export const positionWatcher = (): PositionWatcher | null => (watchers.size > 0 ? tellAll : null);
