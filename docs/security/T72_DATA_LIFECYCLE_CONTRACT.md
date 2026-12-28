# T72 — delete, export and retention contract

Status: implementation contract for takeover tranche T72 / DS-018, DS-019 and DS-020.

## Retention classes

- Raw privacy-filtered telemetry in `gps_points`, including the altitude: **30 days** from point time.
- Durable ingest receipts: **30 days** from `acked_at`; after that they are no longer needed to prove a ride that has already passed durable finalization.
- Points and receipts of an **unfinished ride** (`end_time` empty): all of them stay until **90 days after the server accepted the last batch** of that ride, then they go together. The phone deletes a batch once it is accepted, so the server holds the only copy (#879). The time runs from the last accepted batch, not from the recording, so a point sent late may live longer than 90 days after it was recorded. The batch and the point must belong to the owner of the ride; a ride without any receipt, a point without an account or of another account, and rows of a deleted ride keep the 30 days. A point dated in the future by a wrong phone clock goes 30 days after its own date, not with the rest of the ride after 90 days.
- A ride finished late is a finished ride: `route_path` is stored with its end, and points older than 30 days go at the next daily run, and the GPX with times with them.
- A ride imported from a file (#962): the uploaded file is not kept. Its points with times (`activities_rideimport.points`, outside the privacy zones of the import) stay **30 days from the import**; for a ride that started more than 14 days before the import they are not stored at all. The record itself stays with the ride: the format, the indoor, virtual and e-bike marks and two SHA-256 digests, of the file and of all points with times. The digests are personal data.
- Finalized `Activity.route_path`: retained with the activity as the derived canonical route. It is not raw telemetry and is deleted with the owning activity/account.
- Materialized activity GPX archives referenced by `Activity.gpx_storage_key`: retained with the activity lifecycle and physically removed when the owning account is deleted.
- User export archives: application access expires at the existing export TTL (24 hours by default); the daily retention task removes the materialized object and tracking row after expiry.
- `AuditLog`: not shortened by T72. It remains governed by the append-only T70 security contract.
- Backups: T72 does not pretend active-database deletion instantly rewrites historical backup media; **a backup keeps raw points longer** than both periods above, for as long as the backup itself is kept. Backup retention, encryption and disposal are a T75/P3-G operational contract. A restore must re-apply the active retention/deletion policy before restored data can become a live system.

## Account deletion

Deleting a Django `User` must also remove personal data that Django foreign-key cascades cannot see:

1. materialized RODO export objects are removed;
2. materialized activity GPX archives referenced by the user's activities are removed;
3. raw `gps_points` rows for the user are deleted;
4. `telemetry_ingest_receipts` rows for the user are deleted;
5. the normal Django user cascade then deletes owned application rows such as activities, the records of imported ride files with their points (the database cascades them too) and export-job records.

External storage deletion is fail-closed for account deletion: if an export or activity GPX object cannot be removed, the user-row deletion aborts rather than claiming complete deletion while a private archive remains materialized.

The hook is registered on `pre_delete(User)`, so admin/API/programmatic user deletion follows the same lifecycle rather than relying only on one REST view.

## User export

The RODO ZIP contains:

- `profile.json`;
- `manifest.json` describing source/retention semantics;
- `raw_gps.json` containing every privacy-filtered point still stored in `gps_points`, also of an unfinished ride kept longer than 30 days, with `altitude_m` (`null` when not known);
- one metadata JSON file for every activity (no 200-activity truncation); for a ride imported from a file it has `file_import` with the format, the marks, the two digests and the points still stored;
- GPX only for finalized activities (`end_time` set) that have a canonical `Activity.route_path`.

T63 establishes the canonical derived ride route during durable finalization before `end_time` is set. A pending activity may have provisional route state, so T72 does not label or export that provisional path as canonical GPX. Raw retained telemetry is exported separately so the archive does not silently confuse retained GPS with the derived canonical route.

## GPX of one ride

`GET /api/activities/sessions/{id}/gpx/` builds the file on request and stores nothing. The ride is found under the same rules as the activity detail.

- **Times are only for the rider.** The owner of the ride, in their own session, gets the recorded UTC time of every point, so training services accept the file as a completed ride. Organisation staff, the platform owner and an administrator acting on the rider's account get the bare `route_path`.
- The points come from `gps_points`, not from `route_path`, which is simplified when saved. The owner's privacy zones of today apply to both files. A place left out, points missing from the sequence and a silence longer than 90 s start a new `trkseg`, so no line is drawn across them. A shorter pause cannot be told apart, because the phone's own mark of a break is not stored.
- `telemetry_ingest_receipts` prove that the points are complete: the rules are those of finishing a ride (`route_reconciliation.py`). The batches cover every block of numbers from its first one, and each finds in its range the points it stored. Batches may repeat or overlap. When an older app gave numbers twice, the points are in the order of time. After the 30-day purge the proof fails, the times are gone for good and are never made up: the endpoint then returns the bare `route_path`, or `410 point_times_gone` when the client asks for `?timed=1`.
- The file carries position, time and `altitude_m`: no account, device or accuracy. A point without a known altitude has no `ele`, and the bare `route_path` has none at all.
- Refusals with `?timed=1`: `403 times_only_for_owner`, `404 no_route`, `409 ride_not_finished`, `410 point_times_gone`, `503 point_times_unavailable`.

## Deleting one ride on a person's request

The API has no `DELETE` for rides (405). Until the app can delete a ride and take back what it was counted in, an operator does it by hand, on the server, with the database that holds the data. This is not routine work and nothing in it can be undone:

- the request comes from the owner of the account, and the project owner decides each case;
- the record of a ride imported from a file, with its points, is deleted with the ride by the same steps;
- step 1 only reads; nothing is deleted before the person has confirmed that it shows the ride they mean;
- one run is one ride.

**1. Look (read-only).** In `python manage.py shell`, with the numbers of the ride and of its owner:

```python
from django.db.models import Sum
from activities.models import Activity
from core.rls import set_global_owner_context
from rewards.models import PointsLedger

RIDE, RIDER = 0, 0

set_global_owner_context()
ride = Activity.objects.get(pk=RIDE, user_id=RIDER)
points = (
    PointsLedger.objects.filter(
        user_id=RIDER, reason="ACTIVITY_VERIFIED", reference_id=f"activity:{RIDE}"
    ).aggregate(total=Sum("delta"))["total"]
    or 0
)
print(ride.type, ride.start_time, ride.end_time, ride.distance, ride.is_verified, "points:", points)
```

**2. Delete.** In the same shell, the whole block at once. A pasted shell goes on to the next line after an error, so the step is one function, called once at the end: an error stops the function and nothing after it runs. A file that cannot be removed leaves the ride, its points and its kilometres as they were. Keep the function without blank lines: in a shell a blank line ends it.

```python
def delete_ride():
    from django.db import connection, transaction
    from activities.gpx_storage import delete_storage_uri_strict
    from activities.leaderboard_credit import revoke_activity_credit
    from core.rls import clear_all_context
    # Files outside the database: the GPX archive and the ready export packages, which contain the ride.
    delete_storage_uri_strict(ride.gpx_storage_key)
    for export in ride.user.data_exports.all():
        delete_storage_uri_strict(export.storage_uri)
        export.delete()
    # Kilometres on the city board and in events, while the ride is still there.
    print("credit taken back:", revoke_activity_credit(ride))
    with transaction.atomic(), connection.cursor() as cursor:
        # The ledger is append-only: a correction, not a deleted row.
        if points:
            PointsLedger.objects.create(
                user_id=RIDER, delta=-points, reason="ADMIN_ADJUST", reference_id=f"ride-deleted:{RIDE}"
            )
        # Live map history, found by the devices and the time of the points of this ride.
        cursor.execute("SELECT to_regclass('telemetry.live_position_events')")
        if cursor.fetchone()[0]:
            cursor.execute(
                "DELETE FROM telemetry.live_position_events e USING ("
                " SELECT device_id, min(time) AS first, max(time) AS last FROM gps_points"
                " WHERE activity_id = %s AND user_id = %s GROUP BY device_id) ride"
                " WHERE e.device_id = ride.device_id AND e.time BETWEEN ride.first AND ride.last",
                [RIDE, RIDER],
            )
        cursor.execute("DELETE FROM gps_points WHERE activity_id = %s AND user_id = %s", [RIDE, RIDER])
        cursor.execute(
            "DELETE FROM telemetry_ingest_receipts WHERE activity_id = %s AND user_id = %s",
            [RIDE, RIDER],
        )
        ride.delete()
    clear_all_context()

delete_ride()
```

If the function stops after it printed `credit taken back: True`, the kilometres are already taken back. Running it again prints `False`: do not subtract them by hand a second time.

**3. Check by hand.** The script does not decide these; the project owner does:

- reward vouchers bought with points (`rewards.Voucher`, `user_id`), and vouchers from places on a route (`activities.Voucher`, `redeemed_by_id`): neither names the ride;
- achievements in events (`events.Achievement`) whose distance is no longer reached;
- when step 2 printed `credit taken back: False`, and no earlier run for this ride printed `True`, for a ride that had been counted (the record of a credit is kept for 90 days): the person's kilometres and ride count in the events that were on when the ride started (`events.Participation`). The city board is rebuilt from the rides within 15 minutes.

**4. When the rest goes.** Statistics and department rankings are counted from the rides, so the ride leaves them at once or with their next refresh; cached sums expire on their own. Database backups are not edited: they keep the ride until they expire, at most as long as [T75, Retention and disposal](T75_TRANSPORT_BACKUP_CONFIDENTIALITY.md#retention-and-disposal) allows. Keep the number of the deleted ride and the date outside the database, as for deleted accounts, and delete it again before a restored copy goes live. The audit log (T70) keeps its entries, which name the ride by its number only. Copies on the person's phone and files they have downloaded are theirs.

## Enforcement

`users.tasks.enforce_data_retention` runs daily through Celery Beat on the default queue. It removes expired export objects/rows, long closed feedback reports and, last, the points of imported ride files and the raw GPS/receipt rows past the periods above. Failed export-object deletion keeps its DB tracking row so a later run can retry instead of orphaning a private archive.

The points of imported files (`users.data_lifecycle.purge_expired_import_points`) are emptied 30 days after the import, in the global scope, apart from the telemetry tables; it fails instead of doing nothing when RLS would hide the rows. A failure does not hold up the purge of raw GPS.

The purge of raw GPS (`users.data_lifecycle.purge_expired_raw_gps`):

- is one SQL statement for both tables, so it sees one state of the database; an error rolls all of it back;
- needs to see every ride. The job itself has no RLS scope, so only this statement runs inside `global_owner_context()`. When RLS applies to the connection and the scope is missing, it deletes nothing and fails: without the scope an unfinished ride would look like a deleted one;
- when it fails, the job (and the command) ends with an error and logs `privacy.retention_purge failed` with the type of the error only. The other cleanups are done by then, and the next daily run tries again.

Operators can also run:

```bash
python manage.py enforce_data_retention
```

for explicit/manual enforcement and recovery.

### After 90 days

The ride row stays without `end_time`, and `finalize-durable` answers `409 telemetry_not_ready`. The apps 0.3.18 and 0.3.19 keep the ride as waiting and repeat the request; 0.3.19 does not close it as an empty one, because it knows that it recorded points (`hasNoPoints` is false). A batch that comes after the deletion is stored and starts new 90 days, but the beginning is missing, so the ride can no longer be finished (`409 sequence_range_incomplete`).

### Deployment and rollback of the 90 days (#879)

Stop the old worker and beat before the new ones start: an old worker still deletes after 30 days. Make a backup first, and read the result of the first run afterwards.

**Reverting the commit does not only change code: the first run of the old code deletes unfinished rides of days 30–90 for good.** Therefore:

1. Fix forward, or run an image in which only `purge_expired_raw_gps` is switched off.
2. Only in an emergency go back to the old code, in this order:
   1. Count the unfinished rides with data of days 30–90, **in the global scope**: without it RLS hides the rides and the result is a false 0.
   2. Disable `privacy-data-retention-daily` in the django-celery-beat table. The schedule is there and in two places of the code; a start of beat writes the entry again, but does not enable it.
   3. Restart beat and read that the entry is still disabled.
   4. Check that the task neither waits in the `default` queue **nor is running**: a run that has already begun finishes its work. If it is there, wait until it ends and check again. A task is confirmed only after it is done, so one whose worker died in the middle is in none of these places: it stays in `unacked` and comes back after about an hour. As long as `unacked` holds it, keep the new code running.
   5. Make a backup, then go back.

   Leave the entry disabled for as long as the old code runs: enabling it starts the deletion. Expired exports and closed feedback are not removed in that time.

Steps 1–4, in the backend container (CI runs them in `scripts/home_lab_ride_e2e.py`):

```bash
# 1. unfinished rides the old code would damage
python manage.py shell -c "
from django.db import connection
from core.rls import global_owner_context
with global_owner_context(), connection.cursor() as cursor:
    cursor.execute('''SELECT count(*) FROM activities_activity a WHERE a.end_time IS NULL AND (
        EXISTS (SELECT 1 FROM gps_points p WHERE p.activity_id = a.id
                AND p.time < now() - make_interval(days => 30))
        OR EXISTS (SELECT 1 FROM telemetry_ingest_receipts r WHERE r.activity_id = a.id
                AND r.acked_at < now() - make_interval(days => 30)))''')
    print(cursor.fetchone()[0])
"
# 2. disable
python manage.py shell -c "from django_celery_beat.models import PeriodicTask as T; t = T.objects.get(name='privacy-data-retention-daily'); t.enabled = False; t.save()"
# 3. after the restart of beat: must print False
python manage.py shell -c "from django_celery_beat.models import PeriodicTask as T; print(T.objects.get(name='privacy-data-retention-daily').enabled)"
# 4. waiting: must print 0 (LLEN default is not enough, each priority has its own key)
python manage.py shell -c "from core.celery import app; print(app.connection_for_read().default_channel.queue_declare('default').message_count)"
# 4. running, or taken by a worker: every worker must answer, without users.tasks.enforce_data_retention
celery -A core inspect reserved
celery -A core inspect active
# 4. not confirmed, also of a worker that died: must print 0
python manage.py shell -c "from core.celery import app; c = app.connection_for_read().default_channel.client; print(sum(b'enforce_data_retention' in v for v in c.hvals('unacked')))"
```

## Boundaries

T72 does not change T70 audit immutability, define backup-media encryption/retention (T75), or prove physical Android/home-lab failure behavior (T76). The scoped cache review found no durable account/GPS cache that extends the retention boundary; the telemetry active-session marker is keyed by activity and expires after five minutes, while authentication/reset and UI caches keep their existing short TTLs. None is treated as a canonical personal-data store.
