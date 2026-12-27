/**
 * What the rider was told about the route in this ride (#933): one place for the screen and for
 * the location task behind it (A1), so that leaving the route is told once. Only in memory.
 */
import { initialGuideState, resetContinuity, type GuideState } from './routeGuide';

/** The account and the number of the ride, written one way on both sides. */
export const guideKey = (accountId: number | null, rideId: number | string | null) => `${accountId}/${rideId}`;

let kept: { key: string; state: GuideState } | null = null;

export const guideProgress = (key: string): GuideState => (kept?.key === key ? kept.state : initialGuideState());

export function keepGuideProgress(key: string, state: GuideState): void {
  kept = { key, state };
}

/** The first position from now on may be an old one, whatever was read before. */
export const freshProgress = (state: GuideState): GuideState => ({ ...resetContinuity(state), last: null });

let alsoForget: () => void = () => undefined;
/** For the location task, which keeps the route itself as well. */
export function whenGuideForgotten(work: () => void): void {
  alsoForget = work;
}

/** The route was removed, or somebody else may look at the phone. */
export function forgetGuide(): void {
  kept = null;
  alsoForget();
}
