# 4VELO data resilience

| | |
|--|--|
| **Status** | ✅ Active |
| **Document class** | REFERENCE |
| **Owner role** | Mobile Lead / Platform Lead |
| **Last reviewed** | 2026-12-26 |
| **Audience** | Mobile, backend, telemetry, reviewers |
| **lang** | en |
| **translation** | [Polski](pl/DATA_RESILIENCE.md) |
| **canonical_path** | docs/DATA_RESILIENCE.md |

This document defines the end-to-end durability contract for Ride GPS data. It is intentionally narrower than deployment/runbooks: it answers **which copy is authoritative at each stage, when a producer may delete data, and how a stopped recording becomes a durably completed Activity**.

Related authorities:

- [ADR 004 — MMKV persistence](adr/004-persistent-storage-mmkv.md)
- [ADR 011 — telemetry under burst load](adr/011-telemetry-ingest-durability-under-load.md)
- [ADR 015 — critical-data acknowledgement](adr/015-critical-data-acknowledgement.md)
- [Architecture](ARCHITECTURE.md)
- [Mobile operations](pl/operations/MOBILE.md)

## 1. Durability model

```mermaid
flowchart LR
  GPS[Expo Location / TaskManager]
  Local[(Encrypted MMKV\nGPS buffer + outbox)]
  Django[Django\nActivity command plane]
  Tel[FastAPI\ntelemetry ingest]
  Points[(gps_points)]
  Receipts[(telemetry_ingest_receipts)]
  Finalize[Durable finalization]
  Activity[(Activity)]
  Route[(route_path\nderived)]

  GPS --> Local
  Local -->|receipt-backed batch| Tel
  Tel -->|same transaction| Points
  Tel -->|same transaction| Receipts
  Django --> Activity
  Receipts --> Finalize
  Points --> Finalize
  Activity --> Finalize
  Finalize --> Route
  Finalize --> Activity
```

The mobile outbox is the producer's retryable copy. It remains authoritative for retry until the server crosses the delete-safe ACK boundary.

## 2. Source-of-truth table

| State/data | Authority | Notes |
|---|---|---|
| GPS not yet durably accepted by server | encrypted mobile buffer/outbox | Must survive process death; do not delete on timeout/ambiguous response |
| persisted public GPS coordinates | PostgreSQL `gps_points` | Server durable telemetry evidence |
| batch acceptance/coverage | PostgreSQL `telemetry_ingest_receipts` | Immutable receipt identity/coverage used by finalization |
| Activity lifecycle | Django `Activity` | Command/domain authority |
| final canonical route | derived `Activity.route_path` | Rebuilt/reconciled from durable telemetry during finalization |
| unfinished ride on the server | `gps_points` + receipts | Kept together until 90 days after the server accepted its last batch; see §6 |
| Redis dedupe/queue/cache | operational state | Helpful for performance/legacy traffic; not sufficient critical-data truth |

## 3. Mobile durable producer

The current mobile durability chain uses encrypted local storage and a persistent outbox.

Important invariants:

- GPS/background production writes to persistent storage, not JS-memory-only state.
- The same Activity identity is recovered after process death where recovery is possible.
- A batch has stable identity and sequence metadata for idempotent retries.
- Failed/ambiguous uploads remain in the outbox.
- Upload workers are single-flight per Activity to avoid parallel retry storms.
- Only a server response that satisfies the critical ACK contract allows local deletion.

Accepted runtime evidence for encrypted storage, lost-key fail-closed behavior and locked/background producer continuity is tracked by the mobile recovery lane; see [MOBILE_RUNTIME_ACCEPTANCE_V1](quality/MOBILE_RUNTIME_ACCEPTANCE_V1.md).

### 3.1 Start without the server

When the server cannot be asked (no network, a rate limit, a 5xx failure, or an account signed in offline only), START records the ride under a local negative number. It works only for the signed-in account that was confirmed before; a 4xx refusal still stops START.

- All records of the ride (points, queue, state, gaps) stay under the local number until the ride ends.
- The server number is asked for only where something leaves the phone: before a batch, `finalize-durable` or the route.
- The request is stored (`ride_server_ids`, `mobile/src/services/rideIds.ts`) and repeated with the same `start_time`, so a lost answer, a restart or two senders do not create a second ride.

The full contract is in the [Mobile runbook](pl/operations/MOBILE.md). Server prerequisites must be deployed before an app that does this.

## 4. Activity-scoped telemetry authentication

Mobile obtains a short-lived Activity-scoped telemetry JWT through the authenticated Django command plane, then uses that token against FastAPI ingest.

This separates:

- user/session authentication and Activity ownership — Django;
- high-rate telemetry ingestion — FastAPI.

The scoped token does not make FastAPI a second Activity authority; it is an execution credential for one Activity.

## 5. Delete-safe ACK boundary

[ADR 015](adr/015-critical-data-acknowledgement.md) is authoritative.

For a receipt-backed critical Activity batch, delete-safe ACK occurs only after PostgreSQL commits the durable evidence required by finalization.

```mermaid
sequenceDiagram
  participant M as Mobile durable outbox
  participant T as FastAPI
  participant P as PostgreSQL

  M->>T: batch + client_batch_id + point_count/max_seq/fingerprint
  T->>P: BEGIN
  T->>P: persist public gps_points
  T->>P: persist telemetry_ingest_receipt
  T->>P: COMMIT
  P-->>T: durable success
  T-->>M: ACK
  M->>M: delete local batch
```

Rules:

- timeout before confirmed ACK → retain and retry;
- `429/503 + Retry-After` → retain and retry later;
- Redis `XADD` alone → **not** delete-safe ACK for this path;
- duplicate/retry → validate against durable receipt identity; do not create duplicate route evidence;
- the same points under a new `client_batch_id`, also packed into other batches (possible after an abrupt switch-off) → points are stored once and each batch gets its receipt; receipts may then repeat and overlap, but together they must cover the sequence without a gap, and the public points of each must be stored;
- a point that is already stored, sent again with other coordinates → `409`, nothing of the batch is stored; receipts of one range with different fingerprints block finalization;
- `seq` goes 1, 2, 3… inside blocks of 1,000,000. After a restart of the app during a ride the phone begins a new block, named after the time (Unix seconds) of its first point, because after a sudden power loss its store may be older than what it has already sent. A number is therefore never given to two points, also offline. A batch holds one block only; receipts must cover each block from its first number without a gap;
- rides of older apps, where a number was given to two points with different times, are finalized only when the stored points, in the order of time, fall into runs of rising numbers and receipts prove every run; otherwise `sequence_duplicate`;
- after damage to its queue the phone numbers what is left in a new block, also points whose batch had arrived without the phone knowing. The server stores such a point twice and counts it once: after the receipts are checked, a point with the same time and position as an earlier one is left out of `route_path` and of the timed GPX. The check itself sees every stored point, so a copy never stands in for a missing one. Deploy the server before an app that renumbers;
- a fully privacy-dropped batch still needs receipt coverage so finalization can distinguish intentional dropping from missing telemetry.

Legacy/non-receipt queue traffic may still use Redis according to its own contract; it must not weaken the receipt-backed Activity path.

## 6. Durable finalization

Stopping GPS production is not equivalent to completing an Activity.

The finalization barrier uses durable server evidence to decide whether completion is truthful.

Conceptually:

```text
stop local recording
    |
flush/retry outstanding durable outbox
    |
request finalize
    |
Django verifies durable receipt coverage / telemetry truth
    |
rebuild/reconcile canonical route from durable gps_points
    |
commit final Activity truth
    |
durable-success
```

If required telemetry is not yet durable, the client/domain must represent a pending/recovery state rather than impersonating success.

A `sync_path` that arrives after `end_time` is set does not change the stored route: it gets `200` with `path unchanged`, so the client stops retrying.

The Ride UI contract therefore distinguishes:

- `durable-success`;
- `pending-finalization`;
- `recovery-required`.

**Ride without any point.** The server ends it only when the phone states `no_points: true` and the server itself has neither a point nor a receipt of that ride; otherwise it answers `409 points_exist`.

**How long the server waits for the end.** Points and receipts of an unfinished ride stay together until 90 days after the server accepted its last batch, not after the recording. Then they are deleted together and the ride can no longer be finished: `409`, also when a late batch comes afterwards. Without any receipt, and after the ride is finished, points are kept for 30 days. A point dated in the future by a wrong phone clock goes 30 days after its own date, not with the rest. The contract is in [T72](security/T72_DATA_LIFECYCLE_CONTRACT.md).

**Sending without the app open (Android).** A stopped ride that waits for the server is also sent by WorkManager (`mobile/modules/ride-delivery/`) once there is a network, also after the app was closed or the phone restarted. It runs the same sending code; the ride does not leave the app store for it.

## 7. Failure behavior

| Failure | Required behavior |
|---|---|
| network disappears during Ride | keep recording locally; outbox remains retryable |
| request times out after server may have committed | retry same batch identity; server resolves idempotently |
| telemetry service overloaded | respect `Retry-After`; do not clear local outbox |
| Redis unavailable | critical receipt-backed path must not invent durable ACK from missing cache/broker state |
| app process killed | recover durable local state and Activity identity where accepted runtime path supports it |
| encryption key unavailable | fail closed rather than silently treating encrypted GPS as empty |
| ride not finished within 90 days of its last accepted batch | points and receipts deleted together; finalization stays `409` |
| finalization sees incomplete receipt coverage | remain pending/recovery; no success business effects |
| device destroyed before any server ACK | data may be unrecoverable; no server-side system can recover a copy never uploaded |

## 8. Recording durability vs live tracking

These are deliberately separate product properties.

| Capability | Current architecture statement |
|---|---|
| background/locked GPS recording durability | Proven by the mobile physical recovery chain |
| local recovery after process death | Proven for the accepted recovery path |
| eventual upload after connectivity returns | Durable outbox; on Android also WorkManager for a stopped ride |
| remote live position freshness while screen-off | **Not implied by recording durability**; requires its own SLO/runtime proof |
| offline Ride start | Supported: local ride number, server number later (§3.1) |
| PAUSE semantics | Persisted lifecycle state (§12) |

A JS upload timer running while the app is active is not evidence of a background live-delivery guarantee.

## 9. Privacy and completeness

Privacy filtering and data completeness are different dimensions.

Receipt metadata records the original batch coverage (including intentionally privacy-dropped points) so finalization can reason about whether telemetry is complete without requiring private coordinates to be persisted as public `gps_points`.

The altitude of a point (`gps_points.altitude_m`) lives and dies with the point: a point dropped in a privacy zone leaves no altitude either. `NULL` means "not known": points from before the column existed, points without an altitude, and the value `0`, which phones up to APK 0.3.11 send when they do not know it. The payload fingerprint is still computed from what the phone sent, so a batch accepted before the column existed is recognised when it is sent again.

Do not reconstruct missing telemetry with straight-line assumptions merely to make a route look complete.

### Route picked from a GPX file (#933, switched on by #947)

Not ride data and not part of the durability chain: losing it costs only picking the file again. It can show where somebody lives, so it has its own MMKV file (`guide-route-encrypted-v1`, AES-256) and its own key in SecureStore, apart from rides and reports. Kept are only the simplified line, a name to show and the account number; at most one route, no copy of the file, nothing on the server or in logs. Signing out and "Remove" empty the store and remove its key; another account confirmed by the server does the same, which also finishes a removal that failed. The empty file, unreadable without its key, is deleted after the next start of the app, when the server confirms an account: deleting a store that is open ends the app (#952). The next route gets a new key. An expired session removes nothing. Without SecureStore nothing is kept and recording works as before. The file and the key are made only when a route is loaded; with `ROUTE_GUIDE_ENABLED = false` they are not made. The released versions do not remove it, so a revert after the feature was on keeps the removal in the code.

## 10. Operational configuration

Home Lab and release proofs currently use the strict critical-data path (including scoped auth/audience and direct durable ACK). Generic environment defaults or old runbooks must not be interpreted as stronger authority than ADR 015.

Deployment instructions live in operations docs. This document defines invariants, not environment-variable copy/paste.

## 11. Verification

Relevant proof families include:

```bash
# Mobile durability / outbox
pnpm --filter mobile test -- gpsSyncStorage
pnpm --filter mobile test -- gpsFinalization

# Telemetry durable receipt / ACK
cd telemetry
pytest test_durable_receipts.py test_durable_receipt_collisions.py test_ingest_dedupe.py -q

# Backend durable finalization / reconciliation
cd backend
python manage.py test activities
```

Exact CI/runtime acceptance is determined by the repository's affected-test planner and release gates; these examples are not a substitute for the required CI matrix.

## 12. Ride PAUSE/RESUME durability decision

As of 2026-09-30, Ride PAUSE/RESUME is no longer an open durability question.

PAUSED is persisted in the encrypted tracking state under the same Activity identity. The GPS producer is fenced/stopped, but already-recorded buffer/outbox data may continue delivery. Paused wall time is excluded from ride elapsed time. Relaunch restores PAUSED without restarting the producer. Resume resets GPS continuity and emits a segment boundary before accepting the first new point.

Normative state-machine details live in [Mobile Ride Flow v1](./design/MOBILE_RIDE_FLOW_V1.md).

## 13. Open architecture decisions

Tracked separately, not papered over here:

1. product SLO for background live-delivery freshness;
2. fail-closed production authority for telemetry auth/signing configuration;
3. whether Redis is ever promoted to a qualified durable journal for critical Activity telemetry.

Timing after the phone clock is changed, on `main`:

- Fixed (#772): a ride's own start, pauses, end and ride time no longer go back with a clock set back (`rideClock.ts`); the server never stores a negative duration when an older app sends an end before the start. The server part needs deployment.
- Fixed (#773): the gap after a set-back counts the time the phone slept, with the native `elapsedRealtimeMs`. It needs an APK that has it; without it the clock is `performance.now()`, as before.
- Still open: a set-back smaller than the sleep is not detected, the check of a position from before the start still uses `performance.now()`, and a clock set forward inflates the gap (#799); a sending pause after 429/503 is lengthened by a set-back (#776).

Also open: a ride finished with `distance` that is not a finite non-negative number is still accepted (#804), and on burst protection a second phone can end the first phone's ride as empty (#806).

Until those decisions land, the conservative durability rule wins: **preserve the last retryable copy rather than acknowledge data whose durable authority is unproven.**
