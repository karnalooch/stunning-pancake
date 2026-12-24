# 4VELO home test environment
| | |
|--|--|
| **Status** | Active |
| **Owner role** | Platform maintainer |
| **Last reviewed** | 2026-12-21 |
| **Audience** | Developers and operators |
| **lang** | en |
| **translation** | [Polski](../../pl/operations/HOME_LAB.md) |
| **translation_status** | reviewed |
| **translation_reviewed** | 2026-09-29 |
| **canonical_path** | docs/en/operations/HOME_LAB.md |

---

The home lab mirrors the service boundaries used by the pilot while using only the local `4velo-home` Compose project, private `.env.home`, and Docker volumes. Do not copy production secrets or production data into it.

Use `python scripts/home_lab.py ...` as the only canonical control path. Bare `docker compose ...` is not equivalent because Compose auto-loads `docker-compose.override.yml`; the pilot path deliberately and explicitly layers only `docker-compose.yml` followed by `docker-compose.home.yml`.

## Requirements

- Git;
- Node.js 24.21.0 and pnpm 12.4.2 through Corepack;
- Python 3.12;
- Docker Desktop or Docker Engine with Docker Compose v2.

The read-only `python scripts/dev_doctor.py` owns the canonical host prerequisite checks; this runbook does not invent separate RAM/disk thresholds.

## First start

```powershell
python scripts/home_lab.py init
python scripts/home_lab.py cold-start-smoke
```

`init` creates ignored `.env.home` and refuses to overwrite an existing file. It generates independent local values for the database password, dedicated GLOBAL_OWNER `ADMIN_PASSWORD`, Django `SECRET_KEY`, telemetry JWT signing secret, and AES-256 backup key. Secret values are never written to T87 evidence.

`up` validates the layered Compose model, executes the profiled one-shot `backend_migrate` and `telemetry_migrate` bootstraps with the privileged database owner, then starts runtime services with `up -d --build --wait` and probes the backend, telemetry, and GLOBAL_OWNER admin HTTP surfaces. Backend, worker, and telemetry runtime containers never receive the migration-owner credential.

For a home lab created before T87, do **not** delete/regenerate `.env.home` just to add this field because that would also rotate database/signing keys. Add a strong local `ADMIN_PASSWORD` entry to the existing private file before the next `up`. If the GLOBAL_OWNER account already exists, this does not rotate that account's existing password; role-login acceptance remains the separate T86 runtime smoke.

The default core contains PostGIS/TimescaleDB, Redis, Django, telemetry, global admin, the main Celery worker, and beat. Enable optional services explicitly:

```powershell
$null | python scripts/home_lab.py up --routing
$null | python scripts/home_lab.py up --simulation
$null | python scripts/home_lab.py up --tracking
$null | python scripts/home_lab.py up --all-admin
```

Profiles can be combined. `simulation` also enables BRouter and OSRM. Initial routing-data preparation may download large files and take much longer than the core startup.

## T90 cold-start smoke and `DEV ENV READY`

After a green doctor and one-time `init`, run the canonical environment-readiness proof with one command:

```powershell
python scripts/home_lab.py cold-start-smoke
```

The same migration primitive is also available explicitly for operator/debug use:

```powershell
python scripts/home_lab.py migrate
```

The command is fail-closed. From a known process state it runs `down --remove-orphans` **without `-v`**, preserving named volumes and local data. It then validates exactly `docker-compose.yml` + `docker-compose.home.yml`, runs the one-shot `backend_migrate` and `telemetry_migrate` bootstraps first, and only after both succeed runs `up -d --build --wait`. It verifies the core services and backend/telemetry/GLOBAL_OWNER HTTP surfaces, proves that Django has no pending migrations, and actively probes PostgreSQL, Redis, and the main Celery worker path.

Only after the complete contract passes does it write secret-free exact-SHA evidence to `backups/home-lab/evidence/t90-dev-env-ready-*.json` and print `DEV ENV READY`. A bare `docker compose up`, container status, or a single health endpoint is not equivalent evidence.

Retries are deterministic: the smoke removes stale containers/orphans first but never deletes named volumes. A failed partial stack may remain available for diagnosis; the next smoke starts again with the controlled restart.

## Daily operation

```powershell
python scripts/home_lab.py status
python scripts/home_lab.py check
python scripts/home_lab.py down
```

`check` requires all core services to be running and verifies backend, telemetry, and GLOBAL_OWNER admin HTTP. It also prints a `WARNING` with the number and age in days of rides left open for more than 20 days (raw GPS points are removed after 30); it only reads and does not fail the check. `down` preserves the database volume (`pgdata_ha`). Avoid `docker compose down -v` unless deleting local data is intentional.

## The GLOBAL_OWNER panel on this computer

The panel runs only on this computer, at `http://localhost:3001`. Neither Tailscale Serve nor the local network can reach it. When the lab runs in WSL, a Windows browser on the same computer opens this address directly: WSL passes `localhost` ports on to Windows. No SSH tunnel is needed.

The panel asks for the API on its own address (`/api/`) and its nginx (`infrastructure/home/admin-nginx.conf.template`) passes these requests to the backend. Other backend addresses, such as `/admin/`, are not reachable through the panel. Neither is the API documentation (`/api/docs/`, `/api/schema/`), so its link in the panel settings answers 404 here. The panel answers only to the names `localhost` and `127.0.0.1`. `check` verifies all this and that the panel gets an API answer. The change applies after `up`, which rebuilds the panel.

The nginx log of the panel holds the path alone, without the query. `check` does not verify this; a test of the template file in `scripts/test_home_lab.py` guards the log format.

After a change of the nginx template alone `up` does not recreate the panel container. Do it separately; this also removes the log the container had so far:

```bash
docker compose -p 4velo-home --env-file .env.home -f docker-compose.yml -f docker-compose.home.yml up -d --force-recreate global_admin
```

First sign-in: the `global_owner` account and `ADMIN_PASSWORD` from `.env.home`. Administrative accounts set up an MFA code right after signing in.

Do not publish port 3001 on the network or through Serve. The panel proxy tells the backend that the request came over HTTPS, which is safe only on this computer.

## T87 pilot operator gate

Run the canonical gate from the exact clean Git checkout intended for the pilot after the core services are up:

```powershell
git status --short
python scripts/home_lab.py operator-gate
```

The command fails closed unless the pilot configuration is initialized and preserves the required runtime invariants. It then:

1. binds the run to the exact clean Git commit;
2. validates the layered Compose configuration;
3. checks backend, telemetry, and GLOBAL_OWNER admin HTTP;
4. proves that Django has no pending migrations with `migrate --check`;
5. creates an authenticated AES-256-GCM encrypted backup without plaintext staging;
6. restores that backup only into the isolated `4velo_restore_check` database and removes the verification database afterwards;
7. writes a secret-free JSON PASS artifact under `backups/home-lab/evidence/t87-operator-*.json`.

The evidence contains the commit SHA, timestamps, sanitized invariant results, endpoint names/URLs, migration result, encrypted backup filename/hash, and isolated-restore result. It does not contain passwords, signing keys, Django secrets, or the backup encryption key.

T87 is **DONE**: the operator gate was executed on the intended pilot home lab against clean commit `5085b5215e6ff82a7397685252a42525f86113b8`. Core HTTP health and migration checks passed, encrypted backup `4velo-home-20260927-235157.dump.enc` was created, isolated restore passed, and commit-bound evidence was written to `backups/home-lab/evidence/t87-operator-20260927-235202.json`.

## Backup and restore verification

If the `4velo-restart-failed` timer is installed, **stop the timer first** before a backup or a restore of the database: `sudo systemctl stop 4velo-restart-failed.timer`; afterwards `sudo systemctl start 4velo-restart-failed.timer`. Otherwise it may start a container in the middle of the work. With the daily backup timer installed, also [stop the daily backup](#daily-backup) before a restore.

Individual backup/restore primitives remain available:

```powershell
$null | python scripts/home_lab.py backup
$null | python scripts/home_lab.py verify-restore backups/home-lab/4velo-home-YYYYMMDD-HHMMSS.dump.enc
```

The artifact is an authenticated AES-256-GCM encrypted wrapper around custom `pg_dump` output without owners or ACLs. Plaintext is streamed directly into encryption and is not staged on disk. `backup` writes under a temporary name, reads the whole artifact back (authentication and every data block of the archive) and only then gives it its name and writes `<artifact>.manifest.enc` next to it: an encrypted hash of the file and a record of the data taken from the same database snapshot (rides, points, receipts, sequences, the other tables, RLS policies). Move the backup together with that file.

**Removing old backups.** `backup` removes nothing. `python scripts/home_lab.py prune-backups` lists the candidates with their number of rides and removes them only after confirmation: `prune-backups --yes`. A candidate is only a checked backup (with a record of that file the current key can read) older than 30 days (`--days`), outside the 3 newest; the list is empty when the newest backup has 0 rides or fewer than the one before. The tool never removes copies it cannot check: review those by hand. A copy with a ride the newest one does not hold, or holds differently, also stays, with a warning, for a manual decision. With `--days` below 30 the points of those rides are compared too. The tool skips files without a date in their name: it neither removes them nor counts them as the newest. How long copies may be kept and who reviews them: [T75, Retention and disposal](../../security/T75_TRANSPORT_BACKUP_CONFIDENTIALITY.md#retention-and-disposal).

After a power loss `backups/home-lab` may keep incomplete `*.partial` and `.4velo-backup-*.enc` files. Delete them by hand while no backup or restore is running.

`verify-restore` restores the artifact into a separate `4velo_restore_check` database (with TimescaleDB jobs off), compares the data with the record, removes the verification database and fails on any difference, when the record belongs to another file, or when the backup holds 0 rides. A backup without a record ends with `NOT VERIFIED`: it restores, but there is nothing to compare it with. No command modifies the active home-lab database. `operator-gate` therefore needs at least one ride.

A backup is opened into a **new** database of its own. The script checks the whole file first, refuses when a database of that name exists or is the active one, and after a failure removes only the database it created:

```sh
python scripts/home_lab.py restore backups/home-lab/4velo-home-YYYYMMDD-HHMMSS.dump.enc --database 4velo_opened </dev/null
```

It needs a running database, `.env.home` with the same `BACKUP_ENCRYPTION_KEY` and this version of the script. Older versions did not switch TimescaleDB into restore mode and usually failed with `duplicate key ... metadata_pkey`; the backups they made are good. Restoring also creates the application role when it is missing (no superuser, no BYPASSRLS). TimescaleDB jobs (retention and compression) run in a kept database, so remove it after checking: `docker exec 4velo_db sh -c 'dropdb -U "$POSTGRES_USER" 4velo_opened'`. CI proves this on invented data in `DB restore drill`.

The script intentionally has no command that restores over the active database.

## Daily backup

`python3 scripts/home_lab.py daily-backup` makes one encrypted backup with its manifest (the same as `backup`, with the whole file read back) and records the result. **The timer is off by default** and is installed by hand. It removes nothing: old backups are removed by a person (`prune-backups`, rules of T75).

- **When:** every day at 03:00 in the time of the distribution. A night the computer was off is made up after the next start (`Persistent=true`). The distribution has to run: with WSL not started the timer does not fire.
- **One at a time:** a second backup (a manual `backup` too) gets `Another backup is running` and does nothing.
- **A ride in progress:** the backup waits while an open ride started, or the server accepted points for it, in the last 15 minutes. It looks at most every 5 minutes, for at most 3 hours, then records an error and tries again the next night. A quarter of an hour of silence ends the wait, so an abandoned open ride does not block backups. The server cannot see the ride of a phone without a network.
- **The database after a start:** waits for it up to 45 minutes, counted from the first of the errors in a row, and records the cause without secrets.
- **Space:** refuses when the backup folder (and the Windows disk, if set) has less than 10 GB plus the size of the database.
- **What you see:** `check` shows the date of the last successful backup, the number of rides and the last error, and prints `WARNING` when the successful backup is older than 48 hours. `check` does not fail because of it. A `WARNING` also appears for 0 rides and when there are fewer rides than before (it stays until the number is back; after an explained drop remove `backups/home-lab/daily-backup-status.json` and run a backup), after a stop by SIGTERM and when unfinished files are left. Details of a run: `journalctl -u 4velo-backup.service`. Only their owner reads the backups, manifests and status (600, folders 700).

Settings in `.env.home` (described in `.env.home.example`; only `BACKUP_HOST_DISK` is required): `BACKUP_MIN_FREE_GB`, `BACKUP_HOST_DISK`, `BACKUP_SECOND_DIR`, `BACKUP_RIDE_WAIT_MINUTES`, `BACKUP_DATABASE_WAIT_MINUTES`.

**The Windows disk (required).** `df` in the distribution shows the virtual disk. `BACKUP_HOST_DISK` is the mount point (`/mnt/<letter>`) of the Windows disk, that is the disk that holds `ext4.vhdx` of this distribution. In PowerShell `(Get-Item $base).PSDrive.Name` shows the letter after the first two commands of deployment step 3. The backup only reads its free space. An empty setting or a drive that is not mounted is a refusal. Skipping the check on purpose takes `none`; `check` says so.

**The second copy.** `BACKUP_SECOND_DIR` is a folder, best on another drive, in which you create the empty file `.4velo-backup-target`. The file and its manifest are copied there and their sums compared. A missing folder or marker (a drive not attached, for example) does not stop the backup, but `check` shows a `WARNING`. `prune-backups` does not reach that folder, and the times of T75 hold for those files too: in that folder a person removes them by hand, in pairs (backup and manifest), by the date in the name, never the newest checked one. A manifest missing next to an earlier second copy is filled in by the next one. Do not point it at a folder synchronised with a cloud without a decision of the owner.

**Review of the backups** follows the Review line of [T75](../../security/T75_TRANSPORT_BACKUP_CONFIDENTIALITY.md#retention-and-disposal); with data of testers in the database: `python3 scripts/home_lab.py prune-backups --days 28`.

**When `ext4.vhdx` does not shrink after backups were removed.** This is how the virtual disk of WSL works: the next backups use the freed space, but Windows does not get it back, so the check of the Windows disk may go on refusing. Getting it back needs the distribution stopped, so only in a planned window, with the consent of the owner and after a checked backup was copied off the computer. We have not tried this way. Stop the daily backup (below) and the watchdog timer, then the database (`docker stop -s SIGINT -t 300 4velo_db`), in the distribution run `sudo fstrim -v /`, then on Windows `wsl --terminate <distribution>` and in `diskpart` from an administrator PowerShell: `select vdisk file="<full path>\ext4.vhdx"`, `attach vdisk readonly`, `compact vdisk`, `detach vdisk`. When Windows says the file is in use: STOP, force nothing. At the end start the distribution, the services and the timers.

**Before you enable the timer** set `BACKUP_HOST_DISK` in `.env.home` (above).

Installation, from the server folder (the user needs access to Docker; no spaces in the path of the folder):

```sh
sed -e "s|@REPO@|$PWD|g" -e "s|@USER@|$USER|g" -e "s|@PYTHON@|$(command -v python3)|g" \
  infrastructure/home/4velo-backup.service | sudo tee /etc/systemd/system/4velo-backup.service >/dev/null
sudo install -m 644 infrastructure/home/4velo-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now 4velo-backup.timer
sudo systemctl start 4velo-backup.service
python3 scripts/home_lab.py check </dev/null
systemctl list-timers 4velo-backup.timer
```

`check` has to show `Daily backup: last success`. After moving the repository folder install again.

**Stopping the daily backup** (with the timer installed) before a deployment, a return to older code, a restore of the database and a manual `up`. Stopping the timer alone does not end a backup that is already running, and `stop` without `disable` does not survive a restart:

```sh
sudo systemctl disable --now 4velo-backup.timer
sudo systemctl stop 4velo-backup.service
processes=$(docker top 4velo_db -eo pid,args) && ! echo "$processes" | grep -q pg_dump && echo "NO PG_DUMP" || echo "STOP"
```

`STOP` means `pg_dump` is still running in the database: wait and repeat the last command, do nothing else. When the database container is not running (`docker ps` does not show it), `docker top` fails and there is no `pg_dump` in it. When the work is done enable the timer (a missed night starts at once):

```sh
sudo systemctl enable --now 4velo-backup.timer
```

Older code has no `daily-backup` command: **after a return to it do not enable the timer**, remove its files:

```sh
sudo rm -f /etc/systemd/system/4velo-backup.service /etc/systemd/system/4velo-backup.timer
sudo systemctl daemon-reload
```

## Database outage: services wait and come back by themselves

After a hard stop PostgreSQL first syncs its files and replays the log. On this server that took 18 minutes.

- `WAIT_FOR_DB=1` (only `docker-compose.home.yml`): backend, telemetry and Celery wait after their start until the database answers, with no time limit. Tries at most every 15 s, one log line a minute.
- The backend loads the application once (`gunicorn --preload`). A new worker then does not ask the database, so one started during a recovery no longer ends the whole server (exit code 3, "Worker failed to boot").
- After 45 minutes of waiting the log holds one `ERROR` line with the host and port of the database, without the password. The wait goes on.
- The password is not part of the address in Compose: it goes apart in `DB_PASSWORD`, and the code encodes it into the address.
- The database has `stop_grace_period: 5m`. Stopped with less, it is killed and then recovers for a long time.
- The database has `stop_signal: SIGINT` (fast shutdown): it ends open connections instead of waiting for the clients to leave. Before shutting down Windows, stop the services first (`docker stop -t 60 4velo_backend 4velo_telemetry 4velo_celery_worker 4velo_celery_beat`), then the database (`docker stop -t 300 4velo_db`).
- The database `healthcheck` has `start_period: 45m`, so `up` does not take a recovery for a failure.
- `restart: always` is not enough: when the restart itself fails (on a starved host: `AlreadyExists: task ... already exists`), Docker does not try again. Once a minute `infrastructure/home/4velo-restart-failed.sh` starts the `4velo-home` containers with `restart: always` that hold an error in `.State.Error`. It leaves those stopped by hand alone. To keep a failed container off, first `sudo systemctl stop 4velo-restart-failed.timer`.

Drill on a separate stack with invented data: `bash scripts/db_outage_check.sh` (the `db-outage.yml` workflow holds the database in recovery for 22 minutes). Run it in CI, not next to the running server. A standby imitates the recovery, so the drill does not cover a host out of memory or a stuck Docker.

### Deployment

Do not run it without two clean rides and a separate consent of the server owner. **Any condition that is not met means STOP.** `S` is the commit running on the server, `T` is one recorded SHA of `main`. Everything in the server distribution, in the repository folder. The outage has not been measured.

1. Two clean rides with `python3 scripts/home_lab.py verify-ride <account>` PASS, and the owner's consent.
2. CI on `T` is green, including `DB outage recovery`, `DB restore drill`, `DB rollback drill` and the home lab. The drills have path filters and may not exist on `T`: run them by hand (`gh workflow run db-outage.yml --ref main`, the same for `db-restore.yml` and `db-rollback.yml`), and the run has to show a SHA equal to `T`. No run means STOP. `home-lab` and `db-persistence` cannot be started by hand: the last green run since which their files have not changed is enough.
3. `git rev-parse HEAD` gives the known `S`, `git status --porcelain` is empty, `ps -p 1 -o comm=` shows `systemd`, `systemctl is-active docker.service` shows `active`, the disk has free space, and `python3 scripts/home_lab.py serve-check </dev/null` on the current code gives `Serve check PASS`.

   Measure the space on the Windows disk that holds the `ext4.vhdx` of the distribution: `df` in the distribution shows the virtual disk and may promise a lot while the Windows disk is full. In PowerShell on Windows:

   ```powershell
   $base = (Get-ChildItem HKCU:\Software\Microsoft\Windows\CurrentVersion\Lxss | Get-ItemProperty |
     Where-Object DistributionName -eq '<distribution>').BasePath -replace '^\\\\\?\\', ''
   (Get-Item (Join-Path $base 'ext4.vhdx')).Length / 1GB
   (Get-Item $base).PSDrive.Free / 1GB
   ```

   The size of the database is given by `docker exec 4velo_db du -sh /home/postgres/pgdata/data`. **STOP when the free space on that disk is less than 4 × the size of the database + 20 GB** (two copies of the volume, the verification database, backups and images) or when the first command did not find the distribution.
4. Review `git fetch origin` and `git log --oneline S..T`. `git diff --stat S..T -- "*/migrations/*" telemetry/schema.py` is empty, or shows only `users/0024_user_tokens_revoked_at` and `activities/0043_city_rankings_without_strava` with `S` = `419e85c6` (what `DB rollback drill` proves); anything else means STOP. Check requirements, `.env.home.example` and Compose apart: no new required variables and no migrations from libraries. **The first deployment signs everybody out (#618):** the owner has to know their password before it.
5. Copy the existing `backups/home-lab` off the computer before running `backup`. Keep the backup key (`BACKUP_ENCRYPTION_KEY`) in a password manager. Compare the sums on both sides: `(cd backups/home-lab && find . -type f -exec sha256sum {} + | sort -k2)` and the same on the copy; in PowerShell, in the folder of the copy: `Get-ChildItem -Recurse -File | Get-FileHash -Algorithm SHA256 | ForEach-Object { "$($_.Hash.ToLower())  $($_.Path)" }`. A missing file or a different sum means STOP.
6. Before you start, no phone holds an unsent ride, and after the deployment one has to sign in once again. No ride in progress: "Check GPS" on every phone shows no unsent points, and there are 0 open rides:

   ```sh
   docker exec 4velo_db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT count(*) FROM activities_activity WHERE end_time IS NULL"'
   ```

   The owner decides about abandoned open rides before the deployment; this procedure neither closes nor deletes them. Stop the watchdog timer if it is installed: `sudo systemctl stop 4velo-restart-failed.timer`. [Stop the daily backup](#daily-backup) (`NO PG_DUMP` required).
**On the day of deployment and of a rollback** do not run the Garmin simulator or `prune-backups --yes`. **After a STOP in steps 7–10** start the database, wait until it is ready, then the stopped services (`docker start 4velo_backend 4velo_telemetry 4velo_celery_worker 4velo_celery_beat`, the profile containers, the watchdog timer and the daily backup timer) and only then look for the cause. After a STOP in steps 11–13 take the way described at that step.

7. Stop the services: `docker stop -t 60 4velo_backend 4velo_telemetry 4velo_celery_worker 4velo_celery_beat`, and the containers of the `simulation` and `tracking` profiles if they run.
8. Backup and proof that it restores, only within this window. **`verify-restore` of the code running on the server is unreliable (the restore usually fails and only migrations are checked) and cannot be the proof until the server has #716.** The proof is the tool of #716 run on a separate database, from a separate clone of the repository at `T` with a copy of `.env.home` (`T` must contain #716, otherwise STOP):

   <!-- drill:step8 -->
   ```sh
   server=$PWD
   T=<T>
   git clone -q --no-checkout . ../4velo-deploy &&
     git -C ../4velo-deploy checkout -q --detach "$T" &&
     cp .env.home ../4velo-deploy/ &&
     cd ../4velo-deploy &&
     [ "$(git rev-parse HEAD)" = "$T" ] &&
     python3 scripts/home_lab.py backup </dev/null || echo "STOP"
   ```

   Write the full 40-character SHA in place of `<T>`. The `&&` chain prints `STOP` and does not reach `backup` when the clone is not exactly at `T`. **Never run `backup` in the server folder:** the old code removes copies older than 30 days without asking. Before repeating the block go back to the server folder (`cd "$server"`); when the clone already exists, use the "Existing clone" block below. The copy lies in the clone, in `../4velo-deploy/backups/home-lab`. Keep `</dev/null` on the commands of the tool: without it the tool swallows the lines pasted after it. Then, still in the clone:

   <!-- drill:step8-verify -->
   ```sh
   [ "$(git rev-parse HEAD)" = "$T" ] && python3 scripts/home_lab.py verify-restore <file> </dev/null || echo "STOP"
   ```

   `verify-restore` restores into the `4velo_restore_check` database, not into the active one. Copy the file and `<file>.manifest.enc` off the computer and compare SHA-256. Then remove the copy of `.env.home` from the clone and go back to the server folder:

   <!-- drill:step8-back -->
   ```sh
   cd "$server" && rm ../4velo-deploy/.env.home
   ```
9. Stop the database and note the time. Required: it ends well before 300 s and prints `DB STOP OK`:

   <!-- drill:step9 -->
   ```sh
   since=$(date -u +%Y-%m-%dT%H:%M:%SZ)
   time docker stop -s SIGINT -t 300 4velo_db
   [ "$(docker inspect -f '{{.State.Status}} {{.State.ExitCode}}' 4velo_db)" = "exited 0" ] &&
     docker logs --since "$since" 4velo_db 2>&1 | grep -q "database system is shut down" &&
     echo "DB STOP OK" || echo "STOP"
   ```

   Otherwise do not recreate the container: `docker start 4velo_db`, wait until it is ready, start the stopped services and only then look for the cause.
10. Copy the volume while the database is stopped, with the source read-only, into a new empty volume. The command refuses when the database is not stopped (for example after a Docker restart) or the container does not use `4velo-home_pgdata_ha`, and after the copy it compares sums, permissions and owners. `COPY OK` is required, otherwise STOP:

    <!-- drill:step10 -->
    ```sh
    image=$(docker inspect -f '{{.Config.Image}}' 4velo_db)
    [ "$(docker inspect -f '{{.State.Status}} {{.State.ExitCode}}' 4velo_db)" = "exited 0" ] &&
      docker inspect -f '{{range .Mounts}}{{.Name}}{{"\n"}}{{end}}' 4velo_db | grep -qx 4velo-home_pgdata_ha &&
      docker volume create 4velo_pgdata_before_deploy &&
      docker run --rm --user root --entrypoint sh -v 4velo-home_pgdata_ha:/from:ro -v 4velo_pgdata_before_deploy:/to "$image" -c '
      [ -z "$(ls -A /to)" ] || { echo "target volume is not empty - refusing" >&2; exit 1; }
      list() { cd "$1" && find . -type f -exec sha256sum {} + | sort -k2 && find . -exec ls -ldn {} + | awk "{print \$1, \$3, \$4, \$NF}" | sort -k4; }
      cp -a /from/. /to/ && test -f /to/PG_VERSION && list /from > /tmp/from && list /to > /tmp/to && cmp /tmp/from /tmp/to && echo "COPY OK"' || echo "STOP"
    ```

    When the block refuses because `4velo_pgdata_before_deploy` was left by an interrupted deployment: remove that volume (`docker volume rm 4velo_pgdata_before_deploy`) only when the database runs on the old code, the data is whole and the code was not switched to `T`. Otherwise STOP.

    This volume holds **the database without encryption**. It stays on this computer. Remove `4velo_pgdata_before_deploy` only after the deployment is confirmed and a further checked backup exists. `4velo_pgdata_after_deploy` may be the only copy of the rides recorded after the deployment, and later database backups do not hold them: do not remove it without a separate decision of the server owner.

11. Switch the code to `T` (same terminal; otherwise set `T` again):

    <!-- drill:step11 -->
    ```sh
    git checkout "$T" && [ "$(git rev-parse HEAD)" = "$T" ] &&
      python3 scripts/home_lab.py up </dev/null && python3 scripts/home_lab.py check </dev/null &&
      python3 scripts/home_lab.py serve-check </dev/null || echo "STOP"
    ```

    **STOP** when the block printed `STOP` or there is no `Serve check PASS`: do not start a ride. `up` or `check` failed: rollback by code alone. Only `serve-check` failed: `python3 scripts/home_lab.py serve-off </dev/null`, correct `ALLOWED_HOSTS` or Tailscale and run `serve-on`, then `serve-check`; without a fix, rollback by code alone.

12. `docker inspect -f '{{.Config.StopTimeout}} {{.Config.StopSignal}}' 4velo_db` gives `300 SIGINT`, the services do not restart, the logs show no database errors. Otherwise STOP: rollback by code alone.
13. Install and check the watchdog:

    ```sh
    sudo -v
    sudo install -D -m 755 infrastructure/home/4velo-restart-failed.sh /usr/local/lib/4velo/restart-failed.sh
    sudo install -m 644 infrastructure/home/4velo-restart-failed.service infrastructure/home/4velo-restart-failed.timer /etc/systemd/system/
    sudo systemctl daemon-reload
    sudo systemctl enable --now 4velo-restart-failed.timer
    sudo systemctl start 4velo-restart-failed.service
    systemctl status 4velo-restart-failed.service --no-pager
    systemctl list-timers 4velo-restart-failed.timer
    ```

    The service is a one-shot: after a successful run `status` shows `inactive (dead)` and `status=0/SUCCESS`. The timer must have a date in the `NEXT` column. Otherwise STOP: `sudo systemctl disable --now 4velo-restart-failed.timer`, remove the files of the watchdog (step 2 of the rollback by code); the deployment stays, and the cause has to be fixed before installing it again.
14. A short ride with a phone, `verify-ride <account>` PASS, and `python3 scripts/home_lab.py ride-delivery --last 3` shows everything delivered. Sign in on the phone again before the ride.
15. With the daily backup timer installed before, enable it: `sudo systemctl enable --now 4velo-backup.timer`.

**Rollback by code alone** (the diff of step 4 is empty or only those two migrations; the database is not restored and rides saved after the deployment stay):

1. `sudo systemctl disable --now 4velo-restart-failed.timer`. [Stop the daily backup](#daily-backup) and do not enable it after the return.
2. Remove the files and reload systemd:

   ```sh
   sudo rm -f /etc/systemd/system/4velo-restart-failed.service /etc/systemd/system/4velo-restart-failed.timer /usr/local/lib/4velo/restart-failed.sh
   sudo systemctl daemon-reload
   ```

3. Stop the services and the database as in deployment steps 7 and 9.
4. `git checkout <noted-commit>`, `python3 scripts/home_lab.py up </dev/null`, then `check`.
5. Sign in on the phone, ride a short ride and check that `python3 scripts/home_lab.py verify-ride <account>` is PASS.

After `git checkout` of the old code this page in the server folder is the old version again: read it from the clone (`../4velo-deploy/docs/en/operations/HOME_LAB.md`).

After going back to the older code:

- **Do not run `backup`, `operator-gate` or `p3-recovery-drill` from it:** in `419e85c6` each of them makes a backup and removes without asking all that are older than 30 days. Make backups only from the clone, with the "Existing clone" block.
- The old Compose recreates the database container without `stop_signal` and `stop_grace_period`. Always stop the database with `docker stop -s SIGINT -t 300 4velo_db` and do not use `down`; the same before shutting Windows down. There is also no waiting for the database and no watchdog.
- Features the new code removed are back (Strava, Garmin and Mail.tm sign-in with a password): do not use them.
- After deploying again, whoever signed in while you were back signs in once more.
- Do not re-enable disabled accounts. Before going back remove every lost device from Tailscale, and return to the new code as soon as possible.
- Do not change `SECRET_KEY`.

`DB rollback drill` proves this way on invented data: `419e85c6` on a database with both migrations starts, reads the rides, takes new points, finishes a ride started under the new code, and the numbers of rides and points agree. It then returns to the new code and sends the same batch of points a second time: it is accepted without duplicates. The same drill runs the blocks of steps 8, 9 and 10, "Existing clone" and the rollback with the volume copy, taken out of the Polish page, together with the cases that have to print `STOP`.

**Existing clone** (backups after a rollback, repeating step 8, `restore`). From the server folder:

<!-- drill:existing-clone -->
```sh
server=$PWD
T=<T>
[ -f .env.home ] &&
  git -C ../4velo-deploy fetch -q "$server" '+refs/remotes/origin/*:refs/remotes/server/*' &&
  git -C ../4velo-deploy checkout -q --detach "$T" &&
  cp .env.home ../4velo-deploy/ &&
  cd ../4velo-deploy &&
  [ "$(git rev-parse HEAD)" = "$T" ] &&
  echo "CLONE READY" || echo "STOP"
```

After `CLONE READY`, the backup:

<!-- drill:existing-clone-backup -->
```sh
[ "$(git rev-parse HEAD)" = "$T" ] && python3 scripts/home_lab.py backup </dev/null || echo "STOP"
```

Then `verify-restore` and the return to the server folder as in step 8.

**Second way: rollback with the volume copy** (the rollback by code does not work, or there are other migrations). The database returns exactly as before the deployment: **data saved after it (rides too) disappears from the database** and stays only in `4velo_pgdata_after_deploy`.

1. Do rollback steps 1–2 above, stop the services as in step 7 and the database as in step 9.
2. Save the current state into another new volume; `COPY OK` is required. After a successful comparison the copy gets a `.copy_ok` mark with the sum of `global/pg_control`:

   <!-- drill:volume-save -->
   ```sh
   image=$(docker inspect -f '{{.Config.Image}}' 4velo_db)
   [ "$(docker inspect -f '{{.State.Status}} {{.State.ExitCode}}' 4velo_db)" = "exited 0" ] &&
     docker volume create 4velo_pgdata_after_deploy &&
     docker run --rm --user root --entrypoint sh -v 4velo-home_pgdata_ha:/from:ro -v 4velo_pgdata_after_deploy:/to "$image" -c '
     [ -z "$(ls -A /to)" ] || { echo "target volume is not empty - refusing" >&2; exit 1; }
     list() { cd "$1" && find . -type f -exec sha256sum {} + | sort -k2 && find . -exec ls -ldn {} + | awk "{print \$1, \$3, \$4, \$NF}" | sort -k4; }
     cp -a /from/. /to/ && test -f /to/PG_VERSION && list /from > /tmp/from && list /to > /tmp/to && cmp /tmp/from /tmp/to && (cd /from && sha256sum global/pg_control) > /to/.copy_ok && echo "COPY OK"' || echo "STOP"
   ```

   When the block refuses because `4velo_pgdata_after_deploy` already exists, the same rule applies as after the refusal in step 3. A copy of an earlier rollback may be the only copy of newer rides: do not remove it without the owner's decision.

3. Only after `COPY OK`: put the copy from before the deployment back. The block deletes the content of `4velo-home_pgdata_ha`, and refuses when the database is not stopped, when one of the copies or the mark is missing, and when the copy is older than the database (the database was started after the copy). `RESTORE OK` is required; after an error during the restore repeat only this block. After a refusal for an older copy delete nothing: `4velo_pgdata_after_deploy` may be the only copy of the newer rides. It may be removed and saved again only when the restore block has not started deleting since it was made (no `RESTORE OK` and no interrupted restore). Otherwise STOP and call the coordinator.

   <!-- drill:volume-restore -->
   ```sh
   image=$(docker inspect -f '{{.Config.Image}}' 4velo_db)
   [ "$(docker inspect -f '{{.State.Status}} {{.State.ExitCode}}' 4velo_db)" = "exited 0" ] &&
     docker run --rm --user root --entrypoint sh -v 4velo_pgdata_before_deploy:/from:ro -v 4velo-home_pgdata_ha:/to -v 4velo_pgdata_after_deploy:/saved:ro "$image" -c '
     test -f /from/PG_VERSION && test -f /saved/PG_VERSION && test -f /saved/.copy_ok || { echo "a copy is missing or incomplete - refusing" >&2; exit 1; }
     # Delete only what is in the saved copy, or what an interrupted restore left.
     if [ -f /to/global/pg_control ]; then
       now=$(cd /to && sha256sum global/pg_control)
       [ "$now" = "$(cat /saved/.copy_ok)" ] || [ "$now" = "$(cd /from && sha256sum global/pg_control)" ] ||
         { echo "the saved copy is older than the database - refusing" >&2; exit 1; }
     fi
     list() { cd "$1" && find . -type f -exec sha256sum {} + | sort -k2 && find . -exec ls -ldn {} + | awk "{print \$1, \$3, \$4, \$NF}" | sort -k4; }
     find /to -mindepth 1 -delete && cp -a /from/. /to/ && list /from > /tmp/from && list /to > /tmp/to && cmp /tmp/from /tmp/to && echo "RESTORE OK"' || echo "STOP"
   ```

4. `git checkout <noted-commit>`, `python3 scripts/home_lab.py up </dev/null`, `check`, a test ride.

**Third way: rollback with the backup of step 8** (there is no volume copy). Older code alone does not take the database back. The backup from step 8 has to be restored, and **data saved after it (rides too) will not be in the restored database**. This path has not been tried; before deploying with migrations other than `users/0024` and `activities/0043`, rehearse it on a separate stack.

1. Do rollback steps 1–2 above (timer disabled and removed), then stop only the services: `docker stop -t 60 4velo_backend 4velo_telemetry 4velo_celery_worker 4velo_celery_beat`.
2. Restore the backup into a new database next to the current one (with the script of the clone, after the "Existing clone" block; older versions restore unreliably):

   ```sh
   python3 scripts/home_lab.py restore <backup-file> --database 4velo_rollback </dev/null || echo "STOP"
   cd "$server" && rm ../4velo-deploy/.env.home
   ```

**STOP** when `restore` printed `STOP` or the swap below showed `ERROR`: do not start the services and delete nothing; check the state and give the names back as under "An interrupted swap", then `up` from `T` and find the cause.

3. Swap the database names. The current one stays as `<name>_after_deploy`, so nothing is deleted:

   ```sh
   docker exec -i 4velo_db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -v db="$POSTGRES_DB" -v kept="${POSTGRES_DB}_after_deploy"' <<'SQL'
   ALTER DATABASE :"db" WITH ALLOW_CONNECTIONS false;
   SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = :'db';
   ALTER DATABASE :"db" RENAME TO :"kept";
   ALTER DATABASE "4velo_rollback" RENAME TO :"db";
   SQL
   ```

   **An interrupted swap** (an error or a lost session halfway): check the state first, delete nothing:

   ```sh
   docker exec 4velo_db sh -c 'psql -U "$POSTGRES_USER" -d postgres -c "SELECT datname, datallowconn FROM pg_database ORDER BY 1"'
   # <name> exists, datallowconn = f
   docker exec 4velo_db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -c "ALTER DATABASE \"$POSTGRES_DB\" WITH ALLOW_CONNECTIONS true"'
   # <name> missing, <name>_after_deploy exists
   docker exec 4velo_db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -c "ALTER DATABASE \"${POSTGRES_DB}_after_deploy\" RENAME TO \"$POSTGRES_DB\"" -c "ALTER DATABASE \"$POSTGRES_DB\" WITH ALLOW_CONNECTIONS true"'
   ```

   If `<name>` exists but has `datallowconn = f` (no rename happened), allow connections again. If `<name>` is missing and `<name>_after_deploy` exists, give it its name and connections back. Then repeat step 3. These commands have not been tried.

4. `docker stop -s SIGINT -t 300 4velo_db`, `git checkout <noted-commit>`, `python3 scripts/home_lab.py up </dev/null`, `check`, a test ride.

## Migrating a pre-fix database

Before issue #448 the `db` volume was mounted at `/var/lib/postgresql/data`, but the `timescaledb-ha` image keeps PostgreSQL in `/home/postgres/pgdata/data`. A database created by an older checkout therefore lives only in the writable layer of the `4velo_db` container and is **lost when that container is removed or recreated** (`down`, `up` after a config change, `--force-recreate`; a plain `restart` is safe). The volume is now `pgdata_ha`, mounted exactly at PGDATA, and the image is pinned by tag and digest.

**Safety gate.** `docker-compose.yml` now requires `DB_PGDATA_MIGRATED` (`${DB_PGDATA_MIGRATED:?...}`). Without it every Compose command on that file (`up`, `down`, `ps`, `logs`, ...) exits non-zero with a message pointing here, **before anything is recreated**; `home_lab.py up/down/cold-start-smoke` refuse as well. Fresh installs get `DB_PGDATA_MIGRATED=1` from `.env.example` / the `home_lab.py init` template. **The variable alone proves nothing**, so `home_lab.py` additionally inspects `4velo_db` on every `up`/`down`/`migrate`/`cold-start-smoke` (and the T76 restart): a pre-fix container is passed through only when the variable is set **and** the project's `pgdata_ha` volume already holds a PostgreSQL cluster (`PG_VERSION`), i.e. after step 4. A new checkout plus `init` on a machine that still has the old `4velo_db` is therefore refused. If you have an existing `4velo_db`, never copy `DB_PGDATA_MIGRATED` from `.env.example`/`.env.home.example`; set it only as step 5 says (or when the data is disposable). Never run `docker compose -p 4velo-home down` **without** the `-f` files: without a Compose file there is no gate and it removes the old container. While you migrate, use plain `docker` commands (and `compose exec`) only; do not run `compose up`/`down` in the new checkout before step 5.

Commands use the home-lab project name `4velo-home` and the layered files; a manual stack uses its own `-p` name and volume `<project>_pgdata_ha`. Do not delete anything until step 6 succeeds. Not covered by CI: Docker Desktop, Podman and real 4VELO data (hypertables, PostGIS, roles).

1. **Stop the timer first** (`sudo systemctl stop 4velo-restart-failed.timer`, if installed; for the rollback too), **then back up** (logical, encrypted). Bash: `DB_PGDATA_MIGRATED=1 python scripts/home_lab.py backup`; PowerShell: `$env:DB_PGDATA_MIGRATED = "1"; python scripts/home_lab.py backup; Remove-Item Env:DB_PGDATA_MIGRATED`. Then `python scripts/home_lab.py verify-restore <artifact>` (`exec`/`pg_dump` do not recreate the container).
2. **Stop the old database cleanly:** `docker stop -t 60 4velo_db`.
3. **Snapshot it into a retreat container that Compose cannot see.** `docker commit` copies container labels into the image, so overwrite the Compose project/service labels; otherwise Compose would treat the retreat container as the `db` service and remove it:

   ```sh
   docker commit --change 'LABEL com.docker.compose.project=legacy-retreat' --change 'LABEL com.docker.compose.service=legacy-retreat' 4velo_db 4velo-db-legacy-snapshot
   docker create --name 4velo_db_legacy 4velo-db-legacy-snapshot
   ```

   **The snapshot image contains the whole database unencrypted** (the step 1 backup is encrypted, this is not). Keep it on this machine, never push it, and delete it in step 6.
4. **Create the new volume and copy the cluster into it, still without any `compose up`.** The command refuses a volume that is not empty (so two clusters are never mixed):

   ```sh
   docker volume create --label com.docker.compose.project=4velo-home --label com.docker.compose.volume=pgdata_ha 4velo-home_pgdata_ha
   docker run --rm --user root --entrypoint sh -v 4velo-home_pgdata_ha:/dst 4velo-db-legacy-snapshot -c '[ -z "$(ls -A /dst)" ] || { echo "target volume is not empty - refusing" >&2; exit 1; }; cp -a /home/postgres/pgdata/data/. /dst/'
   ```

   **If step 4 fails or is interrupted:** the new volume is incomplete. Remove **only that volume**, `docker volume rm 4velo-home_pgdata_ha`, and repeat step 4 from the `docker volume create`. Never remove `4velo_db_legacy`, the `4velo-db-legacy-snapshot` image or the stopped `4velo_db` container: they are your only copy of the data.

5. **Acknowledge and start the new stack:** add `DB_PGDATA_MIGRATED=1` to `.env.home` (or your `.env`) and run `python scripts/home_lab.py up` (manual stack: `docker compose up -d`). Compose replaces the stopped old `4velo_db` with a new container on the populated volume; the old container is expected to disappear, the retreat container and snapshot stay.
6. **Verify, then clean up.** Check your data and `python scripts/home_lab.py check`. Only then remove the retreat: `docker rm 4velo_db_legacy` and `docker rmi 4velo-db-legacy-snapshot`.

### Rollback to the pre-fix stack (until step 6 is done)

Data written **after** step 5 stays only in the new volume. If it matters, take a `home_lab.py backup` first; the rollback returns to the state of step 2.

1. In the new checkout: `python scripts/home_lab.py down` (without `-v`). **Keep `4velo-home_pgdata_ha`**; it is harmless, and a later retry of step 4 refuses it while it is non-empty. Remove it (`docker volume rm 4velo-home_pgdata_ha`) only when you want to retry from scratch.
2. Check out the pre-fix commit and **remove `DB_PGDATA_MIGRATED` from `.env.home` (mandatory)**: left in place it would later let a new checkout treat the rolled-back, old-layout database as acknowledged. Returning to the new stack afterwards always means the **full migration again (steps 2-5) into a clean, empty `4velo-home_pgdata_ha`**; never just set the variable again.
3. Create the old-layout container without starting it, then copy the cluster back from the retreat container:

   ```sh
   docker compose -p 4velo-home --env-file .env.home -f docker-compose.yml -f docker-compose.home.yml up --no-start db
   docker cp 4velo_db_legacy:/home/postgres/pgdata/data - | docker cp - 4velo_db:/home/postgres/pgdata/
   ```

4. Start the old stack (`python scripts/home_lab.py up` from the old checkout) and verify. Keep the retreat container and snapshot until you are sure; then remove them as in step 6.

CI exercises this sequence on a Linux runner with Docker Engine (one Compose project with the home overlay, a refused non-empty target volume, the surviving retreat container, the rollback, the guard refusing a legacy container with a missing or empty volume, and plain Compose without the variable leaving a legacy database untouched) in `.github/workflows/db-persistence.yml` (`scripts/db_persistence_check.sh`). The image pin is changed only deliberately: update tag and digest together and let that workflow pass.

## Private HTTPS with Tailscale Serve (hardened)

The phone reaches the lab through **Tailscale Serve** (private HTTPS inside the tailnet). **Funnel (public internet) is never used.** Nothing in this repo contains your tailnet host name; the commands read it from `tailscale status` at runtime.

1. **Hardened environment in `.env.home`** (the lab itself stays `DEBUG=1` until you do this):
   - `DEBUG=0`.
   - `ALLOWED_HOSTS=localhost,127.0.0.1,backend,<exact node DNS name from tailscale status>`: exact names only, **no `*` and no leading-dot wildcards**; `127.0.0.1` is required for the health probes. The backend container receives this value and Compose/`home_lab.py` refuse to start when it is empty or wildcarded, and the backend itself refuses to boot with `*` or a leading-dot wildcard even if you ran `docker compose up` by hand (it checks this whenever `SECURE_REDIRECT_EXEMPT_HEALTH=1`, i.e. only in the home lab).
   - Then `python scripts/home_lab.py up` (or `cold-start-smoke`).
2. **Behind Serve** the TLS is terminated by Tailscale, which forwards `X-Forwarded-Proto: https` and the original `Host`. Django (`SECURE_PROXY_SSL_HEADER`) therefore sees HTTPS: no redirect loop, secure cookies work. Plain-HTTP loopback probes (container healthcheck, `home_lab.py check`) hit `/health/`, which is exempt from the https redirect through `SECURE_REDIRECT_EXEMPT_HEALTH=1` set **only in `docker-compose.home.yml`**; production and the normal dev compose are unchanged.
3. **Enable / check / disable.** `serve-on` refuses unless `DEBUG=0` and `ALLOWED_HOSTS` contains this node's exact DNS name, and refuses an existing Serve configuration that is not the allowlist (run `serve-off` first):

   ```sh
   python scripts/home_lab.py serve-on
   python scripts/home_lab.py serve-check
   python scripts/home_lab.py serve-off
   ```

   If the `tailscale` CLI needs elevated rights in your distro, set `HOME_LAB_TAILSCALE="sudo tailscale"` (or run `tailscale set --operator=$USER` once).
4. **Published paths only.** Every Serve mount is a **prefix** mount, with or without a trailing slash: each path below also exposes everything under it, so the list contains only prefixes whose whole subtree is app traffic (a test asserts no other telemetry route shares a published prefix). Port **443** to the backend `127.0.0.1:8000`, port **8443** to telemetry `127.0.0.1:8001`; no other ports). Everything else has no Serve handler and returns 404:

   | Port | Path | Used for |
   |---|---|---|
   | 443 | `/api/auth/token/` | login, token refresh, verify |
   | 443 | `/api/users/profile/`, `/api/users/tenants/public/`, `/api/users/branding/`, `/api/users/preferences/`, `/api/core/notices/active/` | app start |
   | 443 | `/api/users/departments/tree/` | first start: the list of departments (the tree only; joining is not published) |
   | 443 | `/api/activities/sessions/` | create/sync route, finalize, telemetry token, detail |
   | 443 | `/api/activities/privacy-zones/` | privacy zones |
   | 443 | `/api/activities/beta-feedback/` | "Send feedback"; also exposes `list/` and `<id>/resolve/` (exception below) |
   | 443 | `/api/mobile-updates/` | signed fixes of the app (#560), read only; 404 while switched off |
   | 8443 | `/api/telemetry/ingest/batch`, `/ws/telemetry/ingest`, `/api/telemetry/health` | telemetry |

   **Never published:** `/admin/`, `/api/docs/`, `/api/schema/`, telemetry docs/OpenAPI/queue endpoints, `/health/`, the database, Redis and the admin panel (these stay bound to `127.0.0.1`). Media is not published (the mobile app does not need it for a ride). To publish one more path, add it to `SERVE_ROUTES` in `scripts/home_lab.py` together with a test, and keep the allowlist minimal. An address the app uses but this list lacks answers 404 on the phone. A test watches this: every such address must be in `SERVE_ROUTES` or, with a reason, in `NOT_PUBLISHED` in `scripts/app_server_paths.py`. After adding a path run `serve-on` and `serve-check` on the server (after removing one, `serve-off` first); pulling the code alone does not change the running configuration.

   **Deliberate exception:** `/api/activities/beta-feedback/list/` and `/api/activities/beta-feedback/<id>/resolve/` are for operators, not for the app. They require signing in and the administrator or moderator role. The exception holds only inside the private network: cut both off before any public address or Funnel. `serve-check` verifies that they refuse without signing in, and a test stops any further address under this prefix.
5. `serve-check` first re-validates `DEBUG=0` and the exact `ALLOWED_HOSTS` (like `serve-on`), then verifies: only ports 443/8443, only allowlisted paths with loopback proxy targets, Funnel off, every published container port bound to loopback, and that the forbidden paths answer with a denial on both ports: `/`, `/admin/`, `/api/docs/`, `/api/schema/`, telemetry docs/queue, `/health/` **and the bypass attempts** `/api/auth/token/../../admin/`, `/api/auth/token/%2e%2e/%2e%2e/admin/`, `//admin/` (sent with the path exactly as written; a redirect is followed and the final status must still be a denial).

5b. **WSL: the server cannot resolve its own MagicDNS name.** If `serve-check` stops with `socket.gaierror` for this node's own name, the distro's resolver does not know it. Workaround, inside the distro (use the values shown by `tailscale ip -4` and `tailscale status`; never commit them):

   ```sh
   # 1. keep WSL from regenerating /etc/hosts
   printf '[network]\ngenerateHosts=false\n' | sudo tee -a /etc/wsl.conf
   # 2. map this node's own Tailscale address to its own name
   echo "<tailscale-ip> <node-dns-name>" | sudo tee -a /etc/hosts
   ```

   Then restart the distro from Windows with `wsl --terminate <distro>` (**never** `wsl --shutdown`; other distros and workers may be running) and run `serve-check` again. If `/etc/wsl.conf` already has a `[network]` section, add the `generateHosts=false` line to it instead of a second section. With `generateHosts=false`, `/etc/hosts` is no longer regenerated, so keep the `127.0.0.1 localhost` line and re-check the entry if the Tailscale address changes.

## Fixes of the app (OTA)

The server can hand out signed fixes to phones (#560, rules in [MOBILE.md](MOBILE.md#update-server-560)). **This is off by default** and the address of the fixes answers 404. Switching it on needs separate consent of the server owner.

`.env.home` has two settings:

- `MOBILE_UPDATES_ENABLED`: only `true` switches it on.
- `MOBILE_UPDATES_HOST_DIR`: a folder of its own under `/srv` on the Linux disk, e.g. `/srv/4velo-updates`. Without this setting nothing is mounted.

`up` refuses, before it touches the containers, when:

- the folder lies outside `/srv` (the system, home folders, a Windows disk, also through a link), is `/srv` itself, the repository, or a folder above or below it;
- the path has characters other than letters, digits, `.`, `_`, `-` and `/`;
- one of these two settings stands in the file more than once or in another form than `NAME=value` (e.g. with `export`). Compose and the script could then read it differently.

Only `.env.home` counts. The same variables set in the shell would come first in Compose, so `home_lab.py` removes them from the environment of its command and says so. Plain `docker compose` does not.

The backend container sees the folder as `/srv/mobile-updates`, read-only:

```text
<folder>/certificate.pem   the public certificate, the same as in the APK
<folder>/releases/         the releases; this is --updates of mobile_update_release.py
```

Put nothing else here, above all not the private key or the register of signatures: the backend sees the whole folder. Make it before you write the setting, because Docker creates a missing folder as root and the release tool could not write there:

```sh
sudo install -d -m 755 -o "$USER" <folder> <folder>/releases
install -m 644 <certificate.pem> <folder>/certificate.pem
```

A missing folder or certificate does not stop the server from starting. When fixes are switched on, their address then answers 503 and the reason is in the backend log. A change of the settings in `.env.home` works only after `up`.

### Switching off

In the repository folder of the server, on the deployed commit:

```sh
python3 scripts/home_lab.py updates-off </dev/null
```

The command writes `MOBILE_UPDATES_ENABLED=false` to `.env.home`, recreates the backend container alone and checks that the address of the fixes answers 404. **Neither the change in `.env.home` alone nor `docker restart` is enough:** a container keeps the settings it was created with. The backend does not answer for a moment while it is recreated; telemetry and the database keep running. A repeated entry or one with `export` does not stop the switch-off: the command leaves one, `false`.

Fixes are off only once the command has printed `answers 404` and ended with code 0. After an error the message says what happened:

- **`NOT saved`:** `.env.home` could not be written, e.g. the disk is full. Nothing has changed and **fixes that were on still go out.** Stop the backend at once, then remove the cause and repeat `updates-off`.
- **`is saved, but the backend did not come back` or `NOT confirmed off`:** the setting is saved, but the switch-off is not confirmed. Look at `docker logs --tail 50 4velo_backend`, and when the cause cannot be removed quickly, stop the backend.

Stopping the backend: `docker stop -t 60 4velo_backend`. Rides then stay on the phones and are sent later. After a restart of Docker or of the computer the container starts by itself, perhaps with the old settings, so repeat `updates-off` until it confirms.

A check by hand, on the server, has to show `404`:

```sh
curl -sS -o /dev/null -w '%{http_code}\n' -H 'X-Forwarded-Proto: https' http://127.0.0.1:8000/api/mobile-updates/proby/manifest/
```

Ask the backend directly, as above: a 404 at the Tailscale address can also mean that Serve does not publish this path.

Switching off stops only new downloads. A fix the phone has already downloaded stays; it is withdrawn with a [new release](MOBILE.md#releasing-and-withdrawing-a-fix).

In CI the Home Lab job checks this on real containers and test data (`scripts/home_lab_serve_probe.py`): 404 without settings and with a missing folder, the manifest and the file once switched on, no writing from the container, 404 again after `updates-off`.

## Test tenant, test account and ride verification (no password is stored)

A fresh server has **no tenant**. Without one the backend rejects every ride (`tenant_context_required`) and the app's onboarding city list is empty, so the account must belong to an active tenant:

```sh
python scripts/home_lab.py create-tenant "Test City" </dev/null             # idempotent, no demo data
python scripts/home_lab.py create-test-account rider.one --tenant "Test City"   # prompts for the password twice
python scripts/home_lab.py verify-ride rider.one                              # after a ride from the phone
python scripts/home_lab.py ride-delivery --skip-user rider.one               # how long from STOP to the last batch
```

`ride-delivery` only reads. For the latest 20 rides (`--last N`) of 30 days it shows the number of the ride, STOP, the time from STOP until the last batch of points was received and whether the server has the end of the ride, then the median and the longest time. `--user NAME` shows one account and `--skip-user NAME` (may be repeated) leaves test accounts out; the result has no account names and no position. The time includes any lack of coverage, because the server cannot tell it from slow sending. The end of the ride has no time of arrival of its own. STOP is by the clock of the phone, the arrival by the clock of the server.

`create-tenant` only creates one active tenant row (re-running reports the existing one; it adds no demo data and no extra permissions). `create-test-account` **requires `--tenant`**, refuses an unknown or inactive tenant with a clear message, and sets `tenant_id` on the new `ATHLETE` account. The password is read with a hidden prompt and passed to Django on stdin only: it never appears in a command line, an environment file, the repo or a log; keep it in your password manager. It is checked by Django's password validators. `verify-ride` runs one **read-only** SQL query (`default_transaction_read_only = on`), lists the account's latest activities and judges **only the newest one**: it must have an `end_time` (finalized), `gps_points > 0` and `gps_points` equal to the acknowledged points. Older rides are only listed, never accepted instead of the newest; any failure exits non-zero.

In CI the real stack runs this whole chain (`scripts/home_lab_ride_e2e.py`): tenant, account with `tenant_id`, login, ride, telemetry batch, durable finalize, `verify-ride` PASS, and a newer empty ride making `verify-ride` fail.

Items that only a live run can confirm (not covered by CI): the installed `tailscale` CLI accepts `serve --set-path` on this version; the path-bypass attempts also fail when run by hand (`curl --path-as-is -k -o /dev/null -w '%{http_code}\n' https://<node>/api/auth/token/../../admin/`, the same with `/api/auth/token/%2e%2e/%2e%2e/admin/` and `//admin/`, on both ports: expect 404/403, never 200); Serve forwards the original `Host` and `X-Forwarded-Proto: https`; the app logs in and finishes a route through the allowlisted paths only (if a screen needs another path, extend the allowlist deliberately); the WebSocket telemetry path works through Serve; the tenant selection of the new account in the app.

## Critical-path test

After a successful T87 operator gate, role-specific T84/T85/T86 runtime acceptance remains separate: physical Android acceptance, TENANT_ADMIN smoke, and GLOBAL_OWNER role smoke each keep their own evidence boundary.

The home lab does not prove production domains, TLS, provider-managed backups, production capacity, or Railway variables. It proves the repo-controlled pilot configuration, migrations, core service communication, encrypted backup, and isolated restore path before pilot sign-off.
