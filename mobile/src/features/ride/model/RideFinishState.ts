export type RideSummaryPayload = {
  distanceKm: number;
  /** The way through gaps in the recording, not included in `distanceKm`. */
  unrecordedKm?: number;
  /** The time of those gaps, included in `elapsedS`; absent when not known. */
  unrecordedS?: number;
  /** Standing without a pause, included in `elapsedS`; only the average leaves it out. */
  stoppedS?: number;
  /** The part of `distanceKm` counted then, in metres; left out of the average with it. */
  stoppedM?: number;
  elapsedS: number;
  /** As recorded with the end of the ride; absent when not known. */
  elevationGainM?: number;
};

export type RideFinishState =
  | {
      kind: 'durable-success';
      summary: RideSummaryPayload;
    }
  | {
      kind: 'pending-finalization';
      summary: RideSummaryPayload;
      pendingUpload: number;
      /** STOP is still sending it; the ride is in the queue for sure. */
      sending?: true;
    }
  | {
      kind: 'recovery-required';
      summary?: RideSummaryPayload;
      reason: string;
    };

export function classifyRideFinishState(
  summary: RideSummaryPayload | null,
  result: { finalized: boolean; pendingUpload: number; sending?: unknown } | null,
  errorReason?: string,
): RideFinishState | null {
  if (!summary) return null;
  if (errorReason) {
    return {
      kind: 'recovery-required',
      summary,
      reason: errorReason,
    };
  }
  if (!result || result.pendingUpload > 0 || !result.finalized) {
    return {
      kind: 'pending-finalization',
      summary,
      pendingUpload: result?.pendingUpload ?? 0,
      ...(result?.sending ? { sending: true as const } : {}),
    };
  }
  return {
    kind: 'durable-success',
    summary,
  };
}

export function isDurableRideSuccess(
  state: RideFinishState | null,
): state is Extract<RideFinishState, { kind: 'durable-success' }> {
  return state?.kind === 'durable-success';
}


export function classifyRideRecoveryAfterLaunch(
  pendingFinalization: boolean,
): RideFinishState | null {
  if (!pendingFinalization) return null;
  return {
    kind: 'recovery-required',
    reason: 'pending-finalization-after-relaunch',
  };
}
