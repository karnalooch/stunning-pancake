/**
 * The line of the ride as the recording has it, on its way to the map (#964). `recordedTrail.ts` puts
 * it here and the map takes it, so nothing of the map loads the recording or its store.
 */
import type { TrailPoint } from './rideTrail';

export interface RecordedLine {
  /** The account and the ride, as `rideKey` writes them. */
  ride: string;
  segments: readonly (readonly TrailPoint[])[];
  /** Somewhere the way is not known; a pause is no such place. */
  gapped: boolean;
  /** It began with the ride, not in its middle. */
  fromStart: boolean;
}

let line: RecordedLine | null = null;
let whenLeft: () => void = () => undefined;
const listeners = new Set<() => void>();

export const rideKey = (owner: number | null, ride: number | string) => `${owner}/${ride}`;

export const recordedLine = (): RecordedLine | null => line;

export function showRecordedLine(next: RecordedLine | null): void {
  // `fromStart` is told once, with the first points of a line, so another value comes with another array.
  if (next?.ride === line?.ride && next?.segments === line?.segments && next?.gapped === line?.gapped) return;
  line = next && { ride: next.ride, segments: next.segments, gapped: next.gapped, fromStart: next.fromStart };
  for (const listener of listeners) listener();
}

export function watchRecordedLine(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The screen has left the ride: after STOP, or because the session ended. Whoever keeps the line knows which. */
export const leaveRecordedLine = () => whenLeft();
export function onRecordedLineLeft(work: () => void): void {
  whenLeft = work;
}
