/**
 * A clock nobody can set that also counts the time the phone sleeps (#773). `performance.now()`
 * stops while the device sleeps, so a gap measured with it is too short after a night in a
 * pocket. Android's `elapsedRealtime` runs through sleep; it comes from the native module.
 * Without it (iOS, an older build, tests) the clock is `performance.now()`, as it was.
 *
 * Only differences of two readings of the same process are meaningful.
 */
import { requireOptionalNativeModule } from 'expo';

type ElapsedModule = { elapsedRealtimeMs?: () => number } | null;

/** The native clock is the one of the phone's boot: its readings stay valid across runs of the app. */
export function monotonicIsBootBased(): boolean {
  try {
    const value = requireOptionalNativeModule<NonNullable<ElapsedModule>>('RideNotification')?.elapsedRealtimeMs?.();
    return typeof value === 'number' && Number.isFinite(value);
  } catch {
    return false;
  }
}

export function monotonicNowMs(): number {
  try {
    const value = requireOptionalNativeModule<NonNullable<ElapsedModule>>('RideNotification')?.elapsedRealtimeMs?.();
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  } catch {
    // A native edge that fails is not a reason to lose a position.
  }
  return performance.now();
}
