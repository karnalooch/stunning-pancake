/**
 * How long the API asked GPS delivery to stay away (Retry-After of a 429/503 on
 * the telemetry token, route, ownership or finalize request). Telemetry ingest
 * is another service and keeps its own, persisted pause (gpsSyncUpload).
 * Memory only.
 */

let pause: { since: number; until: number } | null = null;

/** Remember the wait carried by a failed api client request, if it has one. */
export function noteServerWait(error: unknown): void {
  const ms = Number(
    (error as { context?: { retryAfterMs?: unknown } } | null)?.context?.retryAfterMs,
  );
  if (!Number.isFinite(ms) || ms <= 0) return;
  const since = Date.now();
  pause = { since, until: Math.max(since + ms, since + serverWaitLeftMs()) };
}

export function serverWaitLeftMs(): number {
  const now = Date.now();
  // Before `since`: the device clock was moved back, the wait cannot be measured.
  if (!pause || now < pause.since || now >= pause.until) return 0;
  return pause.until - now;
}

/**
 * When the refresh token whose answer never came was first presented. The server may have used
 * it up by then; presented again within REFRESH_REPEAT_MS it gets the same answer, later the
 * session is over (JWT_REFRESH_REUSE_GRACE_SECONDS, #460).
 */
const REFRESH_REPEAT_MS = 60_000;
let refreshUnansweredSince: number | null = null;

export function noteRefreshUnanswered(askedAt: number): void {
  refreshUnansweredSince ??= askedAt;
}

/** Any answer, or another session. */
export function noteRefreshSettled(): void {
  refreshUnansweredSince = null;
}

/** Is it worth asking again soon? Later than that there is nothing to save. */
export function isRefreshAnswerLost(): boolean {
  if (refreshUnansweredSince == null) return false;
  const since = Date.now() - refreshUnansweredSince;
  return since >= 0 && since < REFRESH_REPEAT_MS;
}
