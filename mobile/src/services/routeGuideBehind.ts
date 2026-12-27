/**
 * Leaving the route told behind a dark screen (#933, A1). The location task hands over every
 * position after it is stored (recordedPositions.ts); with the app in front the ride screen counts
 * instead (useRouteGuide.ts), and what either told is known to both (guideProgress.ts).
 *
 * The recording neither waits for this nor hears of its errors. The route is that of the account
 * whose ride is recorded, also when the session ended or no screen runs; it goes at once when that
 * account signs out or another one signs in. The log gets the names of errors only, and the
 * notification no place, no name of the route and no number of the ride.
 */
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useI18n } from '../i18n/useI18n';
import { forgetGuide, freshProgress, guideKey, guideProgress, keepGuideProgress, whenGuideForgotten } from '../ride/guideProgress';
import { guideStep, prepareRoute, type GuideState, type PreparedRoute } from '../ride/routeGuide';
import { ROUTE_GUIDE_BEHIND_ENABLED, ROUTE_GUIDE_ENABLED } from '../ride/routeGuideSwitch';
import { errorName } from './appError';
import { getActiveGpsOwner, subscribeActiveGpsOwner } from './gpsOwner';
import { loadGuideRouteOfRide } from './guideRouteStore';
import { HapticService } from './HapticService';
import { watchRecordedPositions, type RecordedPosition, type RecordingRide } from './recordedPositions';
import { VoiceCueService } from './VoiceCueService';

/** One at a time: a new one takes the place of the one before. */
export const GUIDE_NOTIFICATION_ID = 'route-guide';
export const GUIDE_CHANNEL_ID = 'route-guide';
/** Positions may come many at once after the phone slept; the older ones say nothing about now. */
const MAX_POSITIONS = 10;
/** Positions further apart than this are not "in a row". */
const MAX_GAP_MS = 30_000;

/** The route of one ride: null until it is read, and when there is none or it failed. */
type Followed = { key: string; owner: number; route: PreparedRoute | null };
let followed: Followed | null = null;
/** The last position counted here; null: the next one does not follow it. */
let counted: { sinceMs: number | null; atMs: number } | null = null;
let rideNow: () => RecordingRide | null = () => null;

const inFront = () => AppState.currentState === 'active';
const warn = (error: unknown) => console.warn('[ROUTE] warning behind the screen', errorName(error));

/** Work nobody waits for: neither its error nor its rejection goes any further. */
function quietly(work: () => unknown): void {
  try {
    Promise.resolve(work()).catch(warn);
  } catch (error) {
    warn(error);
  }
}

const removeNotification = () => quietly(() => Notifications.dismissNotificationAsync(GUIDE_NOTIFICATION_ID));

async function read(mine: Followed): Promise<void> {
  const route = await loadGuideRouteOfRide(mine.owner);
  // Another ride, a sign-out or another account meanwhile: each of them replaced `followed`.
  if (!route || followed !== mine) return;
  mine.route = prepareRoute(route);
}

async function show(mine: Followed, words: string, off: boolean): Promise<void> {
  const { t } = useI18n.getState();
  const channel = await Notifications.setNotificationChannelAsync(GUIDE_CHANNEL_ID, {
    name: t.routeGuide.channel,
    importance: Notifications.AndroidImportance.DEFAULT,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    // The app makes no sounds (#521), and the vibration is the one of the ride screen.
    sound: null,
    enableVibrate: false,
    showBadge: false,
  });
  const ride = rideNow();
  const stillSo =
    channel !== null &&
    !inFront() &&
    followed === mine &&
    ride !== null &&
    guideKey(ride.owner, ride.id) === mine.key &&
    guideProgress(mine.key).off === off;
  // Without its channel Android would use another one, with a sound.
  if (!stillSo) return;
  await Notifications.scheduleNotificationAsync({
    identifier: GUIDE_NOTIFICATION_ID,
    content: { title: t.routeGuide.channel, body: words, sound: false },
    trigger: { channelId: GUIDE_CHANNEL_ID },
  });
  // The app was opened, or the account changed, before it was there to be removed.
  if (inFront() || followed !== mine) removeNotification();
}

function tell(mine: Followed, { off, distanceM }: GuideState): void {
  const copy = useI18n.getState().t.routeGuide;
  const words = off ? copy.off.replace('{m}', String(Math.round((distanceM ?? 0) / 10) * 10)) : copy.back;
  quietly(() => HapticService.trigger(off ? 'route_left' : 'route_back'));
  quietly(() => VoiceCueService.speak(words)); // silent unless the rider turned the voice on
  quietly(() => show(mine, words, off));
}

function count(mine: Followed, route: PreparedRoute, sinceMs: number | null, positions: RecordedPosition[]): void {
  const before = guideProgress(mine.key);
  let state = before;
  for (const { coords, timestamp } of positions.slice(-MAX_POSITIONS)) {
    const follows =
      counted !== null && counted.sinceMs === sinceMs && Math.abs(timestamp - counted.atMs) <= MAX_GAP_MS;
    if (!follows) state = freshProgress(state);
    counted = { sinceMs, atMs: timestamp };
    state = guideStep(route, state, { lat: coords.latitude, lon: coords.longitude, accuracyM: coords.accuracy }).state;
  }
  keepGuideProgress(mine.key, state);
  // Once for all that came together: how it stands now.
  if (state.off !== before.off) tell(mine, state);
}

function onPositions(recordingRide: () => RecordingRide | null, positions: RecordedPosition[]): void {
  rideNow = recordingRide;
  const ride = recordingRide();
  const signedIn = getActiveGpsOwner();
  if (!ride || (signedIn !== null && signedIn !== ride.owner)) {
    counted = null;
    return;
  }
  const key = guideKey(ride.owner, ride.id);
  if (followed?.key !== key) {
    // Read once in a ride, also with the app in front, so that it is there when the screen goes dark.
    const mine: Followed = { key, owner: ride.owner, route: null };
    followed = mine;
    counted = null;
    quietly(() => read(mine));
    return;
  }
  if (inFront() || !followed.route) {
    counted = null;
    return;
  }
  try {
    count(followed, followed.route, ride.sinceMs, positions);
  } catch (error) {
    warn(error);
    followed.route = null; // no more of it in this ride
  }
}

function start(): void {
  whenGuideForgotten(() => {
    followed = null;
    counted = null;
    removeNotification();
  });
  // Before the first reading of the route. A session that ended (`locked`) is no sign-out.
  subscribeActiveGpsOwner((owner, _previous, change) => {
    if (change === 'signed-out' || (change === 'signed-in' && followed?.owner !== owner)) forgetGuide();
  });
  const screenChanged = () => {
    counted = null;
    if (inFront()) removeNotification();
    // After STOP the route is not kept in memory; a paused ride reads it again.
    if (followed?.route && !rideNow()) followed = null;
  };
  screenChanged();
  AppState.addEventListener('change', () => quietly(screenChanged));
  watchRecordedPositions(onPositions);
}

if (ROUTE_GUIDE_ENABLED && ROUTE_GUIDE_BEHIND_ENABLED) quietly(start);
