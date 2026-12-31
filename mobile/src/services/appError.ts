/**
 * Unified application error types for API and GPS layers.
 */

export type AppErrorCode =
  | 'NETWORK'
  | 'AUTH'
  | 'GPS'
  | 'VALIDATION'
  | 'UNKNOWN';

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly context?: Record<string, unknown>;

  constructor(
    message: string,
    code: AppErrorCode = 'UNKNOWN',
    context?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.context = context;
  }
}

export class NetworkAppError extends AppError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'NETWORK', context);
    this.name = 'NetworkAppError';
  }
}

/**
 * The server could not be asked or did not decide (no network, timeout, 429,
 * 5xx), as opposed to a refusal: asking again later may succeed.
 */
export function isTemporaryNetworkError(err: unknown): err is NetworkAppError {
  if (!(err instanceof NetworkAppError)) return false;
  const status = err.context?.status;
  return typeof status !== 'number' || status === 408 || status === 429 || status >= 500;
}

/** The server knows who asks and says no (401, 403), as opposed to no answer or another fault. */
export function isAccessRefused(err: unknown): boolean {
  if (err instanceof AuthAppError) return true;
  const status = err instanceof NetworkAppError ? err.context?.status : undefined;
  return status === 401 || status === 403;
}

/** The API client wraps its errors; one without a status never reached the server. */
export function isNoConnection(err: unknown): boolean {
  return err instanceof NetworkAppError && err.context?.status === undefined;
}

export class AuthAppError extends AppError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'AUTH', context);
    this.name = 'AuthAppError';
  }
}

export class GpsAppError extends AppError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'GPS', context);
    this.name = 'GpsAppError';
  }
}

/** For the console: a whole error may carry a request, a token or a position. */
export function errorName(err: unknown): string {
  return err instanceof Error ? err.name : 'unknown';
}

/**
 * A short code the rider can read out, the same for the same fault; numbers in the message
 * do not count. The message may carry an address or a position: the crash screen shows only
 * the code, and the log entry made next to it has only the code and the kind of the error.
 */
export function crashCode(err: unknown): string {
  const text = err instanceof Error ? `${err.name}:${err.message}` : typeof err === 'string' ? err : typeof err;
  let hash = 0;
  for (const char of text.replace(/\d+/g, '0')) hash = (hash * 31 + char.codePointAt(0)!) % 0x10000;
  return `E-${hash.toString(16).toUpperCase().padStart(4, '0')}`;
}

export function toAppError(err: unknown, fallback = 'Unknown error'): AppError {
  if (err instanceof AppError) return err;
  if (err instanceof Error) return new AppError(err.message);
  return new AppError(fallback);
}

export function telemetryContext(err: AppError): Record<string, unknown> {
  return {
    code: err.code,
    message: err.message,
    ...err.context,
  };
}
