import { waitOnScreen } from './waitOnScreen';

export interface FinalizeBody {
  end_time: string;
  distance: number;
  ride_seconds?: number;
  elevation_gain_m?: number;
}

export interface GpsFinalizationDeps {
  postFinalize: (activityId: number, body: FinalizeBody) => Promise<unknown>;
  capture: (error: unknown, code: string) => void;
  /** False: waiting makes no sense any more, the ride stays queued. */
  sleep?: (ms: number) => Promise<boolean | void>;
  now?: () => Date;
  /** Recorded stop instant (ISO). Wins over now(). */
  endTime?: string;
  /** Recorded ride time without the pauses. An older server leaves it out. */
  rideSeconds?: number;
  /** Recorded climb of the ride. An older server leaves it out. */
  elevationGainM?: number;
  /**
   * Checked right before every request and after every back-off wait. When it
   * turns false (the signed-in account changed) the loop stops without sending.
   */
  canProceed?: () => boolean;
}

export async function finalizeActivityWithRetry(
  activityId: number,
  distanceM: number,
  maxRetries: number,
  deps: GpsFinalizationDeps,
): Promise<boolean> {
  const sleep = deps.sleep ?? waitOnScreen;
  const now = deps.now ?? (() => new Date());

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    if (deps.canProceed && !deps.canProceed()) return false;
    try {
      await deps.postFinalize(activityId, {
        end_time: deps.endTime ?? now().toISOString(),
        distance: distanceM,
        ...(deps.rideSeconds === undefined ? {} : { ride_seconds: deps.rideSeconds }),
        ...(deps.elevationGainM === undefined ? {} : { elevation_gain_m: deps.elevationGainM }),
      });
      return true;
    } catch (error) {
      if (attempt >= maxRetries) {
        deps.capture(error, 'GPS_FINALIZE_FAILED');
        return false;
      }
      if (deps.canProceed && !deps.canProceed()) return false;
      if ((await sleep(Math.min(2 ** attempt * 1_000, 30_000))) === false) return false;
    }
  }

  return false;
}
