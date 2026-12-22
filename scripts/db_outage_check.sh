#!/usr/bin/env bash
# Breaks the database of a throwaway copy of the home lab and checks that the services
# wait for it and come back by themselves. Invented data, own project, no published ports.
#
# The recovery is imitated with a standby that has hot_standby=off: the server runs and
# refuses every connection ("the database system is not ... accepting connections"), for
# as long as HOLD_SECONDS says, until "pg_ctl promote".
set -euo pipefail

cd "$(dirname "$0")/.."
PROJECT="4velo-dbtest-$$"
HOLD_SECONDS="${HOLD_SECONDS:-90}"
WORK="$(mktemp -d)"
ENV_FILE="$WORK/env"
GIVEUP="$PROJECT-giveup"
STOPPED="$PROJECT-stopped"
APPS=(backend telemetry celery_worker celery_beat)
# Invented. Every character here would break an address that is not encoded.
PASSWORD='Kestrel@Harbor:Juniper/Meadow#Lantern?Quartz%Orchid'

cat > "$ENV_FILE" <<ENV
POSTGRES_DB=outagetest
POSTGRES_USER=outage_owner
DB_PASSWORD='$PASSWORD'
DB_PGDATA_MIGRATED=1
DEBUG=0
SECRET_KEY=invented-outage-test-secret-key-0123456789-0123456789-0123456789
TELEMETRY_INGEST_JWT_SECRET=invented-outage-test-jwt-secret-0123456789
ADMIN_PASSWORD=invented-Outage-Admin-91753
ALLOWED_HOSTS=localhost,127.0.0.1,backend
ENV

compose() {
    docker compose -p "$PROJECT" --env-file "$ENV_FILE" -f docker-compose.yml \
        -f docker-compose.home.yml -f infrastructure/home/db-outage-test.override.yml "$@"
}
cid() { compose ps -aq "$1"; }
state() { docker inspect -f "$2" "$(cid "$1")"; }
say() { printf '\n=== %s\n' "$*"; }
fail() { echo "FAIL: $*" >&2; exit 1; }

cleanup() {
    code=$?
    if [ "$code" -ne 0 ]; then
        compose ps -a || true
        compose logs --tail 60 db "${APPS[@]}" || true
    fi
    docker rm -f "$GIVEUP" "$STOPPED" >/dev/null 2>&1 || true
    # Only the project made above.
    compose --profile bootstrap down -v --rmi local --remove-orphans >/dev/null 2>&1 || true
    rm -rf "$WORK"
    exit "$code"
}
trap cleanup EXIT

wait_for() { # seconds, description, command...
    local deadline=$((SECONDS + $1)) what=$2
    shift 2
    until "$@" >/dev/null 2>&1; do
        [ "$SECONDS" -lt "$deadline" ] || fail "timeout: $what"
        sleep 2
    done
}
healthy() { [ "$(state "$1" '{{.State.Health.Status}}')" = healthy ]; }
refusing() { ! compose exec -T db sh -c 'pg_isready -q'; }

hold_database() {
    compose exec -T db sh -c 'echo "hot_standby = off" >> "$PGDATA/postgresql.auto.conf" && touch "$PGDATA/standby.signal"'
    compose restart db >/dev/null
    wait_for 60 "database refuses connections" refusing
}
release_database() {
    compose exec -T db sh -c 'pg_ctl promote -D "$PGDATA"'
}
kill_web_workers() {
    compose exec -T backend sh -c 'for p in /proc/[0-9]*; do
        if grep -q "^PPid:[[:space:]]*1$" "$p/status" 2>/dev/null &&
            tr "\0" " " < "$p/cmdline" | grep -q gunicorn; then kill -9 "${p#/proc/}"; fi; done'
}

say "build and start the test stack ($PROJECT)"
compose --profile bootstrap build --quiet backend backend_migrate telemetry telemetry_migrate celery_worker celery_beat
compose up -d --wait db redis
compose --profile bootstrap run --rm backend_migrate >/dev/null
compose --profile bootstrap run --rm telemetry_migrate >/dev/null
compose up -d --wait backend telemetry celery_worker celery_beat
compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "CREATE TABLE outage_marker (note text); INSERT INTO outage_marker VALUES ('"'"'invented'"'"')"'

say "before the fix (WAIT_FOR_DB=0): a new web worker during a recovery ends the server"
OUTAGE_TEST_WAIT=0 compose up -d --wait --no-deps backend
hold_database
kill_web_workers
restarted() { [ "$(state backend '{{.RestartCount}}')" -gt 0 ]; }
wait_for 90 "backend exits without the fix" restarted
# Into a file first: "grep -m1" closing a pipe early fails it under "pipefail".
compose logs backend >"$WORK/boot" 2>&1
grep -m1 "Worker failed to boot" "$WORK/boot" || fail "expected 'Worker failed to boot'"
echo "reproduced: RestartCount=$(state backend '{{.RestartCount}}')"
release_database
wait_for 120 "database back" compose exec -T db sh -c 'pg_isready -q'

say "with the fix: the same event during a recovery"
compose up -d --wait --no-deps backend
hold_database
started_before=$(state backend '{{.State.StartedAt}}')
kill_web_workers
sleep 20
[ "$(state backend '{{.State.Status}}|{{.RestartCount}}|{{.State.StartedAt}}')" = "running|0|$started_before" ] ||
    fail "backend did not stay up"
echo "backend stayed up, RestartCount=0"

say "with the fix: every service restarted during a recovery held for ${HOLD_SECONDS}s"
# Like a reboot or a restart of Docker, this ignores depends_on.
compose restart "${APPS[@]}" >/dev/null
held_at=$SECONDS
sleep "$HOLD_SECONDS"
for service in "${APPS[@]}"; do
    now=$(state "$service" '{{.State.Status}}|{{.RestartCount}}')
    echo "$service after $((SECONDS - held_at))s: $now"
    [ "$now" = "running|0" ] || fail "$service is not quietly waiting"
done
for service in backend celery_worker celery_beat; do
    lines=$(compose logs --since "${HOLD_SECONDS}s" "$service" | grep -c "waiting for the database" || true)
    echo "$service: $lines wait lines"
    [ "$lines" -ge 1 ] && [ "$lines" -le $((HOLD_SECONDS / 60 + 2)) ] || fail "$service wait log: $lines lines"
done
docker stats --no-stream --format '{{.Name}} cpu={{.CPUPerc}}' \
    "$(cid backend)" "$(cid telemetry)" "$(cid celery_worker)" "$(cid celery_beat)"

say "a stop during the wait ends at once"
before=$SECONDS
compose stop celery_beat >/dev/null
[ $((SECONDS - before)) -lt 8 ] || fail "stop took $((SECONDS - before))s"
[ "$(state celery_beat '{{.State.ExitCode}}')" = 143 ] || fail "unexpected exit code of the stopped waiter"
# Not "compose start": that would first wait for the database to be healthy.
docker start "$(cid celery_beat)" >/dev/null

say "no part of the database password in any log"
# Into a file first: in a pipe "grep -q" can hide its own hit under "pipefail".
compose logs >"$WORK/logs" 2>&1
for part in Kestrel Harbor Juniper Meadow Lantern Quartz Orchid; do
    if grep -q "$part" "$WORK/logs"; then fail "a log holds a part of the password"; fi
done
[ "$(docker inspect -f '{{.Config.StopTimeout}}' "$(cid db)")" = 300 ] || fail "database stop timeout"

say "database returns"
released_at=$SECONDS
release_database
wait_for 180 "backend healthy" healthy backend
echo "backend healthy $((SECONDS - released_at))s after the database"
wait_for 180 "telemetry healthy" healthy telemetry
echo "telemetry healthy $((SECONDS - released_at))s after the database"
for service in celery_worker celery_beat; do
    [ "$(state "$service" '{{.State.Status}}')" = running ] || fail "$service is not running"
done
compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT note FROM outage_marker"' |
    grep -qx invented || fail "invented data lost"

say "Docker gives up when a restart fails; the timer script picks the container up"
image=$(docker inspect -f '{{.Config.Image}}' "$(cid redis)")
mkdir "$WORK/app"
printf '#!/bin/sh\nsleep 15\nexit 3\n' > "$WORK/app/run.sh"
chmod +x "$WORK/app/run.sh"
for name in "$GIVEUP" "$STOPPED"; do
    docker run -d --name "$name" --restart always --label "com.docker.compose.project=$PROJECT-watch" \
        -v "$WORK/app:/app:ro" --entrypoint /app/run.sh "$image" >/dev/null
done
docker stop -t 1 "$STOPPED" >/dev/null
mv "$WORK/app/run.sh" "$WORK/run.sh.away"
sleep 45
[ "$(docker inspect -f '{{.State.Status}}' "$GIVEUP")" != running ] || fail "expected a failed restart"
[ -n "$(docker inspect -f '{{.State.Error}}' "$GIVEUP")" ] || fail "expected .State.Error"
mv "$WORK/run.sh.away" "$WORK/app/run.sh"
sleep 20
[ "$(docker inspect -f '{{.State.Status}}' "$GIVEUP")" != running ] || fail "Docker was expected to have given up"
echo "Docker gave up: it did not try again although the cause is gone"
sh infrastructure/home/4velo-restart-failed.sh "$PROJECT-watch"
[ "$(docker inspect -f '{{.State.Status}}' "$GIVEUP")" = running ] || fail "watchdog did not start it"
[ "$(docker inspect -f '{{.State.Status}}' "$STOPPED")" = exited ] || fail "watchdog started a stopped container"
echo "started by the script; the container stopped by hand stayed stopped"

say "PASS (recovery held ${HOLD_SECONDS}s)"
