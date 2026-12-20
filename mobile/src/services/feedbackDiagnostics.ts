/**
 * What a report says about the phone (#557). Only the fields below, the same list as on the
 * server; what is not known is left out. Never a position, a ride, an account or a log.
 */
import { Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import * as Location from 'expo-location';
import { getAppBuild } from './appBuild';
import { getGpsSyncStatus, isTrackingRecoveryPending } from './GpsSyncManager';
import { checkBattery, checkNotifications, precisionOf, type PhoneCheck } from './phoneRideChecks';
import { getRecentErrors, type RecentError } from './recentErrors';

export interface FeedbackDiagnostics {
  app_version?: string;
  build_number?: number;
  /** Absent when the APK runs its own code. */
  patch_number?: number;
  phone_model?: string;
  android_version?: string;
  location_permission?: 'always' | 'while_using' | 'denied';
  precise_location?: boolean;
  notifications_allowed?: boolean;
  /** Android may save battery at the cost of 4VELO. */
  battery_saving?: boolean;
  gps_accuracy_m?: number;
  gps_age_s?: number;
  network?: 'wifi' | 'cellular' | 'other' | 'none';
  upload_state?: 'idle' | 'waiting' | 'paused' | 'overdue';
  pending_points?: number;
  recent_errors?: RecentError[];
}

const MAX_PATCH = 1_000_000;
const MAX_ACCURACY_M = 100_000;
const MAX_AGE_S = 31_536_000;

/** One answer that fails must not take the others with it. */
const tryRead = async <T>(read: () => T | Promise<T>): Promise<T | undefined> => {
  try {
    return await read();
  } catch {
    return undefined;
  }
};
const whole = (value: number, max: number) =>
  Number.isFinite(value) && value >= 0 ? Math.min(Math.round(value), max) : undefined;
const known = (check: PhoneCheck | undefined, when: 'ok' | 'bad') =>
  check === 'ok' || check === 'bad' ? check === when : undefined;

/**
 * The model as the maker wrote it, never the name the owner gave the phone. Without dots:
 * with one the server may take it for a position or an address and refuse the field.
 */
function phone(): Pick<FeedbackDiagnostics, 'phone_model' | 'android_version'> {
  if (Platform.OS !== 'android') return {};
  const { Manufacturer, Model, Release } = Platform.constants;
  const model = [Manufacturer, Model]
    .filter(Boolean)
    .join(' ')
    .replace(/[^A-Za-z0-9 ()+_/-]/g, '')
    .replace(/^[^A-Za-z0-9]+/, '')
    .slice(0, 64)
    .trim();
  return {
    phone_model: model || undefined,
    android_version: /^([5-9]|[1-9]\d)(\.\d){0,2}$/.test(Release) ? Release : undefined,
  };
}

async function location(): Promise<FeedbackDiagnostics> {
  const foreground = await Location.getForegroundPermissionsAsync();
  if (foreground.status !== 'granted') {
    // Not asked yet is not a refusal.
    return foreground.status === 'denied' ? { location_permission: 'denied' } : {};
  }
  const background = await tryRead(() => Location.getBackgroundPermissionsAsync());
  // Switches nothing on. Only the accuracy and the age are taken, the place is dropped here.
  const last = await tryRead(() => Location.getLastKnownPositionAsync());
  return {
    location_permission: background && (background.status === 'granted' ? 'always' : 'while_using'),
    precise_location: known(precisionOf(foreground), 'ok'),
    gps_accuracy_m: last?.coords.accuracy == null ? undefined : whole(last.coords.accuracy, MAX_ACCURACY_M),
    gps_age_s: last ? whole((Date.now() - last.timestamp) / 1000, MAX_AGE_S) : undefined,
  };
}

async function network(): Promise<FeedbackDiagnostics['network']> {
  const { type, isConnected } = await NetInfo.fetch();
  if (isConnected === false) return 'none';
  if (type === 'wifi' || type === 'cellular' || type === 'none') return type;
  return type === 'unknown' ? undefined : 'other';
}

function sending(): Pick<FeedbackDiagnostics, 'upload_state' | 'pending_points'> {
  const { pendingPoints, ingestPaused } = getGpsSyncStatus();
  return {
    pending_points: pendingPoints,
    upload_state: ingestPaused
      ? 'paused'
      : isTrackingRecoveryPending()
        ? 'overdue'
        : pendingPoints > 0
          ? 'waiting'
          : 'idle',
  };
}

export async function collectDiagnostics(): Promise<FeedbackDiagnostics> {
  const [place, battery, notifications, net, upload] = await Promise.all([
    tryRead(location),
    checkBattery(),
    checkNotifications(),
    tryRead(network),
    tryRead(sending),
  ]);
  const { version, number, patch } = getAppBuild();
  const errors = getRecentErrors();
  const all: FeedbackDiagnostics = {
    app_version: version,
    build_number: number,
    patch_number: patch != null && Number.isInteger(patch) && patch >= 1 && patch <= MAX_PATCH ? patch : undefined,
    ...phone(),
    ...place,
    notifications_allowed: known(notifications, 'ok'),
    battery_saving: known(battery, 'bad'),
    network: net,
    ...upload,
    recent_errors: errors.length > 0 ? errors : undefined,
  };
  return Object.fromEntries(Object.entries(all).filter(([, value]) => value !== undefined));
}
