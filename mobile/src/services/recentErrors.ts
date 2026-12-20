/**
 * The last errors of the app as codes from a fixed list, for a report the rider sends
 * (#557). Never a message: it can carry an address, a token or a position. Memory only.
 */
import { subscribeActiveGpsOwner } from './gpsOwner';

/**
 * The server accepts only these; a new one has to be added there first.
 * `GPS_LOCATION_*STOP_FAILED`: GPS did not switch off and goes on using the battery.
 */
export const REPORTED_ERROR_CODES = [
  'API_ERROR',
  'AUTH_REFRESH_FAILED',
  'AUTH_ACCOUNT_STORE_FAILED',
  'AUTH_TOKEN_CLEAR_FAILED',
  'AUTH_TOKEN_READ_FAILED',
  'AUTH_TOKEN_STORE_FAILED',
  'BACKGROUND_LOCATION_TASK_ERROR',
  'GPS_FINALIZE_FAILED',
  'GPS_LOCATION_LATE_START_STOP_FAILED',
  'GPS_LOCATION_PAUSE_STOP_FAILED',
  'GPS_LOCATION_RESTART_FAILED',
  'GPS_LOCATION_RESUME_FAILED',
  'GPS_LOCATION_STOP_FAILED',
  'GPS_LOCATION_SUSPEND_STOP_FAILED',
  'GPS_STORAGE_UNAVAILABLE',
  'GPS_SYNC_PATH_FAILED',
  'GPS_UPLOAD_FAILED',
  'PENDING_SESSION_RETRY_FAILED',
] as const;
export type ReportedErrorCode = (typeof REPORTED_ERROR_CODES)[number];
export interface RecentError {
  code: ReportedErrorCode;
  /** ISO, UTC. */
  at: string;
}

const MAX_ERRORS = 10;
/** The last time of each code, the newest at the end. */
let errors: RecentError[] = [];
let account: number | null = null;

subscribeActiveGpsOwner((next, _previous, change) => {
  // An expired session is not a new account: its errors still explain what happened.
  if (change === 'signed-out' || (next != null && account != null && next !== account)) errors = [];
  if (change === 'signed-out') account = null;
  else if (next != null) account = next;
});

export function noteError(code: string): void {
  const known = REPORTED_ERROR_CODES.find((item) => item === code);
  if (!known) return;
  errors = [...errors.filter((item) => item.code !== known), { code: known, at: new Date().toISOString() }].slice(
    -MAX_ERRORS,
  );
}

/** The newest first. */
export function getRecentErrors(): RecentError[] {
  return [...errors].reverse();
}
