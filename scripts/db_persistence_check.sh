#!/usr/bin/env bash
# DB persistence proof for the real docker-compose.yml + docker-compose.home.yml `db` service
# (CI only; needs Docker). One Compose project (dbp) throughout, like a real home lab.
# Proves: PGDATA is the mounted volume; down+up / restart / force-recreate keep data; a plain
# Compose command without DB_PGDATA_MIGRATED is refused and leaves a legacy database intact;
# the documented migration (docs/*/operations/HOME_LAB.md) keeps the source recoverable,
# refuses a non-empty target volume, and the documented rollback restores the old stack.
set -uo pipefail
cd "$(dirname "$0")/.."
export POSTGRES_DB=persistdb POSTGRES_USER=persistuser DB_PASSWORD=ci-not-a-secret \
  SECRET_KEY=ci-not-a-secret TELEMETRY_INGEST_JWT_SECRET=ci-not-a-secret ADMIN_PASSWORD=ci-not-a-secret \
  ALLOWED_HOSTS=localhost,127.0.0.1,backend
unset DB_PGDATA_MIGRATED
P=dbp
FAILED=0
fail() { echo "FAIL: $*"; FAILED=1; }
WORK=$(mktemp -d)

OVERLAY=(-f docker-compose.home.yml)
# New layout. DB_PGDATA_MIGRATED=1 plays the role of the acknowledgement in .env.home.
dc()  { DB_PGDATA_MIGRATED=1 docker compose -p "$P" -f docker-compose.yml "${OVERLAY[@]}" "$@"; }
# New compose file WITHOUT the acknowledgement (what a plain `docker compose up` after `git pull` does).
dcn() { docker compose -p "$P" -f docker-compose.yml "${OVERLAY[@]}" "$@"; }

# Pre-fix layout, generated from the current file so only the db layout differs.
python3 - "$WORK/legacy-compose.yml" <<'PY'
import re, sys
s = open("docker-compose.yml", encoding="utf-8").read()
n = re.sub(r"    labels:\n(?:      #.*\n)+      com\.4velo\.pgdata-layout:.*\n", "", s)
assert n != s, "label block not found"
a = n.replace("pgdata_ha:/home/postgres/pgdata/data", "pgdata:/var/lib/postgresql/data")
assert a != n
b = a.replace("\nvolumes:\n  pgdata_ha:\n", "\nvolumes:\n  pgdata:\n")
assert b != a
c = re.sub(r"image: timescale/timescaledb-ha:\S+", "image: timescale/timescaledb-ha:pg15-latest@sha256:a8e3322e1cf936828698cb4de2a9c4b59acae1b123909f023bb15f42270af95d", b)
assert c != b
open(sys.argv[1], "w", encoding="utf-8").write(c)
PY
lc() { docker compose -p "$P" --project-directory . -f "$WORK/legacy-compose.yml" "${OVERLAY[@]}" "$@"; }

# home_lab guard with the acknowledgement set (what a fresh .env.home always has). rc 0 = passes.
guard_rc() {
  DB_PGDATA_MIGRATED=1 python3 -c "import sys; sys.path.insert(0,'scripts'); import home_lab; home_lab.PROJECT='$P'; home_lab.guard_legacy_database()" >/dev/null 2>&1
}
ready() { # <compose-fn>
  for _ in $(seq 1 90); do
    # TCP (-h) on purpose: the entrypoint's temporary init server listens on the socket only,
    # so a socket check can pass while initdb is still running and writes would hit that server.
    "$1" exec -T db pg_isready -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1 && return 0
    sleep 2
  done
  echo "db never became ready"; "$1" logs db | tail -30; return 1
}
sql() { "$1" exec -T db psql -h 127.0.0.1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "$2"; }
fresh() {
  dc down -v >/dev/null 2>&1; lc down -v >/dev/null 2>&1
  docker rm -f 4velo_db 4velo_db_legacy >/dev/null 2>&1
  docker volume rm -f "${P}_pgdata_ha" "${P}_pgdata" >/dev/null 2>&1
  docker rmi -f 4velo-db-legacy-snapshot >/dev/null 2>&1
  return 0
}
verdict() { # name got expected
  if [ "$2" = "$3" ]; then echo "RESULT[$1]=DATA_SURVIVED"; else echo "RESULT[$1]=DATA_LOST (got: '$2')"; FAILED=1; fi
}

echo "=========== layout ==========="
fresh
dc config -q || { echo "compose config invalid"; exit 1; }
if env -u ALLOWED_HOSTS DB_PGDATA_MIGRATED=1 docker compose -p "$P" -f docker-compose.yml "${OVERLAY[@]}" config -q 2>/dev/null; then
  fail "home compose must refuse an empty/missing ALLOWED_HOSTS"
else echo "home compose refuses missing ALLOWED_HOSTS (expected)"; fi
dc up -d db && ready dc || exit 1
PGDATA_ENV=$(dc exec -T db printenv PGDATA)
DATA_DIR=$(sql dc 'SHOW data_directory')
echo "PGDATA env:     $PGDATA_ENV"
echo "data_directory: $DATA_DIR"
echo "image:          $(docker inspect -f '{{.Config.Image}} {{.Image}}' 4velo_db)"
echo "mounts:"; docker inspect -f '{{range .Mounts}}  {{.Type}} name={{.Name}} dst={{.Destination}}{{println}}{{end}}' 4velo_db
docker volume ls
docker inspect -f '{{range .Mounts}}{{.Destination}}{{"\n"}}{{end}}' 4velo_db | grep -Fxq "$DATA_DIR" || fail "data_directory $DATA_DIR is not a mount destination"
[ "$(docker inspect -f '{{len .Mounts}}' 4velo_db)" = "1" ] || fail "expected exactly one mount (the named volume)"

scenario() { # name, command run between write and read
  local name=$1; shift
  echo; echo "=========== $name ==========="
  fresh; dc up -d db && ready dc || { fail "$name: start"; return; }
  sql dc "CREATE TABLE persist_proof(v text); INSERT INTO persist_proof VALUES ('survives')" >/dev/null
  "$@"
  dc up -d db >/dev/null && ready dc || { fail "$name: restart"; return; }
  verdict "$name" "$(sql dc 'SELECT v FROM persist_proof' 2>&1)" survives
}
scenario down-up        dc down
scenario restart        dc restart db
scenario force-recreate dc up -d --force-recreate db

echo; echo "=========== B4: plain compose on a legacy database is refused ==========="
fresh
lc up -d db && ready lc || { fail "legacy start"; exit 1; }
sql lc "CREATE TABLE persist_proof(v text); INSERT INTO persist_proof VALUES ('survives')" >/dev/null
OLD_ID=$(docker inspect -f '{{.Id}}' 4velo_db)
echo "legacy PGDATA: $(lc exec -T db printenv PGDATA)"
for cmd in "up -d db" "down" "ps" "up -d --force-recreate db"; do
  out=$(dcn $cmd 2>&1); rc=$?
  echo "dcn $cmd -> exit $rc"
  [ "$rc" -ne 0 ] || fail "compose '$cmd' without DB_PGDATA_MIGRATED must fail"
  echo "$out" | grep -q "HOME_LAB.md" || fail "'$cmd' refusal does not point to HOME_LAB.md: $out"
done
[ "$(docker inspect -f '{{.Id}} {{.State.Running}}' 4velo_db)" = "$OLD_ID true" ] || fail "legacy container was touched"
verdict B4-legacy-data "$(sql lc 'SELECT v FROM persist_proof' 2>&1)" survives
python3 -m pip install -q -r scripts/requirements-home-lab.txt
python3 -c "import sys; sys.path.insert(0,'scripts'); import home_lab; sys.exit(0 if home_lab.legacy_database_container() else 1)" \
  && echo "home_lab guard: legacy container detected (expected)" || fail "guard did not detect the legacy container"

guard_rc && fail "guard let a legacy container through with the variable set but NO volume" || echo "guard: refuses legacy container + variable + no volume (expected)"

echo; echo "=========== migration (exact documented procedure) ==========="
SNAP=4velo-db-legacy-snapshot
VOL="${P}_pgdata_ha"
COPY_CMD='[ -z "$(ls -A /dst)" ] || { echo "target volume is not empty - refusing" >&2; exit 1; }; cp -a /home/postgres/pgdata/data/. /dst/'
docker stop -t 60 4velo_db
docker commit --change 'LABEL com.docker.compose.project=legacy-retreat' --change 'LABEL com.docker.compose.service=legacy-retreat' 4velo_db "$SNAP"
docker create --name 4velo_db_legacy "$SNAP"
[ "$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' 4velo_db_legacy)" = "legacy-retreat" ] || fail "retreat container still carries the project label"
dc ps -a -q | grep -q "$(docker inspect -f '{{.Id}}' 4velo_db_legacy | cut -c1-12)" && fail "Compose can see the retreat container"
docker volume create --label "com.docker.compose.project=$P" --label com.docker.compose.volume=pgdata_ha "$VOL"
guard_rc && fail "guard let a legacy container through with an EMPTY volume" || echo "guard: refuses legacy container + variable + empty volume (expected)"
docker run --rm --user root --entrypoint sh -v "$VOL:/dst" "$SNAP" -c "$COPY_CMD" || fail "copy into the empty volume failed"
guard_rc && echo "guard: passes after the real migration (expected)" || fail "guard refuses after a populated volume"
echo "-- second copy into the now non-empty volume must be refused:"
if docker run --rm --user root --entrypoint sh -v "$VOL:/dst" "$SNAP" -c "$COPY_CMD"; then fail "non-empty target volume was NOT refused"; else echo "refused (expected)"; fi
dc up -d db && ready dc || fail "new stack did not start"
verdict migration "$(sql dc 'SELECT v FROM persist_proof' 2>&1)" survives
sql dc "INSERT INTO persist_proof VALUES ('post-migration')" >/dev/null
NEW_ID=$(docker inspect -f '{{.Id}}' 4velo_db)
[ "$NEW_ID" != "$OLD_ID" ] || fail "4velo_db was not recreated"
docker inspect "$OLD_ID" >/dev/null 2>&1 && fail "original container still exists (expected: replaced by Compose)"
echo "source survival: retreat container + snapshot image"
docker inspect -f '{{.Name}} created-only={{.State.Status}}' 4velo_db_legacy || fail "retreat container is gone"
docker image inspect "$SNAP" >/dev/null || fail "snapshot image is gone"
guard_rc && echo "home_lab guard: migrated container accepted (expected)" || fail "guard still refuses the migrated container"

echo; echo "=========== rollback (exact documented procedure) ==========="
dc down
docker volume inspect "$VOL" >/dev/null || fail "new volume must be kept by rollback"
lc up --no-start db
docker cp 4velo_db_legacy:/home/postgres/pgdata/data - | docker cp - 4velo_db:/home/postgres/pgdata/
lc up -d db && ready lc || fail "old stack did not start after rollback"
verdict rollback "$(sql lc 'SELECT v FROM persist_proof ORDER BY v' 2>&1)" survives
echo "-- re-migration into the kept (non-empty) volume must be refused:"
if docker run --rm --user root --entrypoint sh -v "$VOL:/dst" "$SNAP" -c "$COPY_CMD"; then fail "re-migration into non-empty volume was NOT refused"; else echo "refused (expected)"; fi

lc down -v >/dev/null 2>&1; fresh
[ "$FAILED" = 0 ] && echo "ALL PERSISTENCE CHECKS PASSED" || { echo "PERSISTENCE CHECKS FAILED"; exit 1; }
