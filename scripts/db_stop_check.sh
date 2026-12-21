#!/usr/bin/env bash
# The home lab database has to stop quickly and cleanly while a client is in the middle of
# a query. Own throwaway project, invented password, no published ports.
set -euo pipefail

cd "$(dirname "$0")/.."
PROJECT="4velo-dbstop-$$"
ENV_FILE="$(mktemp)"
cat > "$ENV_FILE" <<ENV
POSTGRES_DB=stoptest
POSTGRES_USER=stop_owner
DB_PASSWORD=invented-stop-test-password
DB_PGDATA_MIGRATED=1
SECRET_KEY=invented-stop-test-secret-key-0123456789-0123456789-0123456789
TELEMETRY_INGEST_JWT_SECRET=invented-stop-test-jwt-secret-0123456789
ADMIN_PASSWORD=invented-Stop-Admin-91753
ALLOWED_HOSTS=localhost
ENV

compose() {
    docker compose -p "$PROJECT" --env-file "$ENV_FILE" -f docker-compose.yml \
        -f docker-compose.home.yml -f infrastructure/home/db-outage-test.override.yml "$@"
}
fail() { echo "FAIL: $*" >&2; exit 1; }
cleanup() {
    code=$?
    [ "$code" -eq 0 ] || compose logs --tail 60 db || true
    compose down -v --remove-orphans >/dev/null 2>&1 || true
    rm -f "$ENV_FILE"
    exit "$code"
}
trap cleanup EXIT

compose up -d --wait db
db=$(compose ps -q db)
signal=$(docker inspect -f '{{.Config.StopSignal}}' "$db")
[ "$signal" = "SIGINT" ] || fail "stop signal of the container: '$signal'"
compose exec -d db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT pg_sleep(600)"'
running() {
    compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc \
        "SELECT count(*) FROM pg_stat_activity WHERE query = '"'"'SELECT pg_sleep(600)'"'"' AND state = '"'"'active'"'"'"' |
        grep -qx 1
}
for _ in $(seq 30); do running && break; sleep 1; done
running || fail "the long query did not start"

since=$(date -u +%Y-%m-%dT%H:%M:%SZ)
before=$SECONDS
compose stop db
took=$((SECONDS - before))
result=$(docker inspect -f '{{.State.Status}} {{.State.ExitCode}}' "$db")
echo "stop took ${took}s: $result"
[ "$took" -lt 30 ] || fail "stop took ${took}s"
[ "$result" = "exited 0" ] || fail "unexpected state: $result"
logs=$(docker logs --since "$since" "$db" 2>&1)
echo "$logs" | tail -n 8
[[ "$logs" == *"received fast shutdown request"* ]] || fail "not a fast shutdown"
[[ "$logs" == *"database system is shut down"* ]] || fail "no clean shutdown in the log"
echo "PASS: clean stop in ${took}s with a client connected"
