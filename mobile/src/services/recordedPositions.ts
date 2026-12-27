/**
 * The place where the location task hands a position on once the recording has done its part
 * (#933, A1). Empty until somebody comes: GpsSyncManager knows nobody by name and loads nothing
 * for it, and whoever comes does not import GpsSyncManager.
 */
import type { LocationObject } from 'expo-location';

/** The ride being recorded now, neither paused nor ended; `sinceMs` changes with every resume. */
export type RecordingRide = { id: number; owner: number; sinceMs: number | null };
export type RecordedPosition = Pick<LocationObject, 'coords' | 'timestamp'>;
/** Not awaited: it must end by itself and quickly. `ride` asks the store, so it is true when called. */
export type PositionWatcher = (ride: () => RecordingRide | null, positions: RecordedPosition[]) => void;

let watcher: PositionWatcher | null = null;

export function watchRecordedPositions(next: PositionWatcher | null): void {
  watcher = next;
}

export const positionWatcher = (): PositionWatcher | null => watcher;
