/**
 * The error log of the app: codes from a fixed list and the time, for a report the rider
 * sends (#557). Never a message: it can carry an address, a token or a position. It stays
 * on the phone, also after the app dies, and leaves it only with a report.
 */
import { subscribeActiveGpsOwner } from './gpsOwner';
import { createAppMmkv, type AppMmkvStorage } from './mmkvStorage';

/**
 * The server accepts only these; a new one has to be added there first.
 * `GPS_LOCATION_*STOP_FAILED`: GPS did not switch off and goes on using the battery.
 * `APP_CRASH`: the crash screen. `APP_FATAL`: an error of JS that ends the app.
 * `JS_FATAL_RELOAD`: such an error in a ride, after which JS is started again (#973).
 */
export const REPORTED_ERROR_CODES = [
  'API_ERROR',
  'APP_CRASH',
  'APP_FATAL',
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
  'JS_FATAL_RELOAD',
  'PENDING_SESSION_RETRY_FAILED',
] as const;
export type ReportedErrorCode = (typeof REPORTED_ERROR_CODES)[number];
export interface RecentError {
  code: ReportedErrorCode;
  /** ISO, UTC. */
  at: string;
}

const MAX_ERRORS = 10;
/** Below the 90 days of the server, which refuses the whole list for one older entry. */
export const KEEP_ERRORS_MS = 30 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const STORE_ID = 'error-log-v1';
const KEY = 'log';

interface ErrorLog {
  /** The account the errors belong to; null while nobody has signed in. */
  account: number | null;
  /** The last time of each code, the newest at the end. */
  errors: RecentError[];
}

let store: AppMmkvStorage | null = null;
let log: ErrorLog | null = null;

/** Also the server's limits: what it would refuse is not kept. */
function fits(item: unknown): item is RecentError {
  const { code, at } = (item ?? {}) as Partial<RecentError>;
  const age = Date.now() - Date.parse(String(at));
  return REPORTED_ERROR_CODES.some((known) => known === code) && age <= KEEP_ERRORS_MS && age >= -DAY_MS;
}

/** What was written before, read once. A phone that cannot keep it still has it in memory. */
function read(): ErrorLog {
  if (log) return log;
  log = { account: null, errors: [] };
  try {
    store = createAppMmkv({ id: STORE_ID });
    const stored = JSON.parse(store.getString(KEY) ?? 'null') as Partial<ErrorLog> | null;
    if (stored && Array.isArray(stored.errors)) {
      log = {
        account: typeof stored.account === 'number' ? stored.account : null,
        // Nothing but the two fields, whatever the file holds.
        errors: stored.errors.filter(fits).map(({ code, at }) => ({ code, at })).slice(-MAX_ERRORS),
      };
    }
  } catch {
    // An unreadable log starts again.
  }
  return log;
}

function write(next: ErrorLog): void {
  log = next;
  try {
    store?.set(KEY, JSON.stringify(next));
  } catch {
    // Noting an error must never make another one.
  }
}

subscribeActiveGpsOwner((next, _previous, change) => {
  // An expired session is not a new account: its errors still explain what happened.
  if (change === 'locked') return;
  const { account, errors } = read();
  if (change === 'signed-out') write({ account: null, errors: [] });
  else if (next != null) write({ account: next, errors: account != null && next !== account ? [] : errors });
});

export function noteError(code: string): void {
  const known = REPORTED_ERROR_CODES.find((item) => item === code);
  if (!known) return;
  const { account, errors } = read();
  write({
    account,
    errors: [...errors.filter((item) => item.code !== known), { code: known, at: new Date().toISOString() }].slice(
      -MAX_ERRORS,
    ),
  });
}

/** The newest first. */
export function getRecentErrors(): RecentError[] {
  return read().errors.filter(fits).reverse();
}

type FatalHandler = (error: unknown, isFatal?: boolean) => void;
type ErrorUtilsLike = { getGlobalHandler(): FatalHandler; setGlobalHandler(handler: FatalHandler): void };
let installed = false;

/** Once, from App.tsx. Only notes the code; the error goes on to the handler that was there. */
export function installErrorLog(): void {
  const handlers = (globalThis as { ErrorUtils?: ErrorUtilsLike }).ErrorUtils;
  if (installed || !handlers) return;
  installed = true;
  const previous = handlers.getGlobalHandler();
  handlers.setGlobalHandler((error, isFatal) => {
    if (isFatal) noteError('APP_FATAL');
    previous(error, isFatal);
  });
}

/** Test-only: as after a restart of the app. */
export function __restartErrorLogForTests(): void {
  store = null;
  log = null;
  installed = false;
}
