/** A question left without an answer must not hold the start of the ride for ever. */
export const NOTIFICATION_ANSWER_WAIT_MS = 30_000;

/**
 * The notification of a ride shows only when the rider allows notifications (Android 13+).
 * Asked at START as well as after signing in; a refusal or a fault never stops the ride.
 */
export async function askForRideNotification(): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, NOTIFICATION_ANSWER_WAIT_MS);
  });
  await Promise.race([ask(), tooLong]).finally(() => clearTimeout(timer));
}

async function ask(): Promise<void> {
  try {
    // Loaded here, so that a phone without it can still ride.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Notifications = require('expo-notifications') as typeof import('expo-notifications');
    const { status, canAskAgain } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && canAskAgain) await Notifications.requestPermissionsAsync();
  } catch (error) {
    console.warn('[ride] notification permission not asked', error instanceof Error ? error.name : 'error');
  }
}
