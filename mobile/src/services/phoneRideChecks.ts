/**
 * Phone settings that can interrupt a ride. Only reads them and opens the place
 * where the rider changes them; recording does not depend on the answers.
 */
import { Linking, Platform } from 'react-native';
import * as Battery from 'expo-battery';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';

/** `unknown`: the phone did not answer, or has no such setting. Never a good answer. */
export type PhoneCheck = 'ok' | 'bad' | 'unknown';

const answer = (read: () => Promise<boolean>): Promise<PhoneCheck> =>
  Promise.resolve()
    .then(read)
    .then((ok) => (ok ? 'ok' : 'bad'), () => 'unknown');

/** May the phone save battery at the cost of 4VELO? Only Android has such a setting. */
export function checkBattery(): Promise<PhoneCheck> {
  if (Platform.OS !== 'android') return Promise.resolve('unknown');
  return answer(async () => !(await Battery.isBatteryOptimizationEnabledAsync()));
}

export function checkNotifications(): Promise<PhoneCheck> {
  return answer(async () => (await Notifications.getPermissionsAsync()).status === 'granted');
}

/**
 * Before the first ride the phone has not asked yet: that is not a refusal, the
 * question comes at the start.
 */
export function checkLocationNotRefused(): Promise<PhoneCheck> {
  return answer(async () => {
    const answers = await Promise.all([
      Location.getForegroundPermissionsAsync(),
      Location.getBackgroundPermissionsAsync(),
    ]);
    return answers.every(({ status }) => status !== 'denied');
  });
}

/**
 * May 4VELO know the exact place? The phone can allow only an approximate one
 * (Android 12, iOS 14 and newer) and still call the location allowed.
 */
export function precisionOf(answer: Location.LocationPermissionResponse): PhoneCheck {
  if (answer.status !== 'granted') return 'unknown';
  const accuracy = answer.android?.accuracy ?? answer.ios?.accuracy;
  if (accuracy === 'fine' || accuracy === 'full') return 'ok';
  return accuracy === 'coarse' || accuracy === 'reduced' ? 'bad' : 'unknown';
}

export function checkPreciseLocation(): Promise<PhoneCheck> {
  return Promise.resolve()
    .then(() => Location.getForegroundPermissionsAsync())
    .then(precisionOf, () => 'unknown');
}

/** Brands whose own settings can stop a recording and for which we know the steps. */
export function phoneBrand(): 'xiaomi' | 'samsung' | null {
  if (Platform.OS !== 'android') return null;
  const { Manufacturer, Brand } = Platform.constants;
  const name = `${Manufacturer} ${Brand}`.toLowerCase();
  if (/xiaomi|redmi|poco/.test(name)) return 'xiaomi';
  return name.includes('samsung') ? 'samsung' : null;
}

/** Where the location of the whole phone is switched on; only Android can open it directly. */
export async function openLocationSettings(): Promise<boolean> {
  if (Platform.OS !== 'android') return openAppSettings();
  try {
    await Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS');
    return true;
  } catch {
    return false;
  }
}

/** The page of 4VELO in the phone settings: location and battery are there. */
export async function openAppSettings(): Promise<boolean> {
  try {
    await Linking.openSettings();
    return true;
  } catch {
    return false;
  }
}

export async function openNotificationSettings(): Promise<boolean> {
  const appPackage = Constants.expoConfig?.android?.package;
  if (Platform.OS === 'android' && appPackage) {
    try {
      await Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS', [
        { key: 'android.provider.extra.APP_PACKAGE', value: appPackage },
      ]);
      return true;
    } catch {
      // This phone has no such page; the page of the app leads there too.
    }
  }
  return openAppSettings();
}
