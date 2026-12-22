/**
 * The notification of a ride shows only when the rider allows notifications (Android 13+).
 * Asked at START as well as after signing in; a refusal or a fault never stops the ride.
 */
export async function askForRideNotification(): Promise<void> {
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
