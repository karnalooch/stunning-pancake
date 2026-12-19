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
