#!/usr/bin/env bash
# DB persistence proof for the real docker-compose.yml `db` service (CI only; needs Docker).
# Scenarios: down (no -v) + up, restart, up --force-recreate, and the documented
# legacy-container migration. Fails if PGDATA is not on the mounted volume or data is lost.
set -uo pipefail
cd "$(dirname "$0")/.."
export POSTGRES_DB=persistdb POSTGRES_USER=persistuser DB_PASSWORD=ci-not-a-secret \
  SECRET_KEY=ci-not-a-secret TELEMETRY_INGEST_JWT_SECRET=ci-not-a-secret
P=dbp
FAILED=0
dc() { docker compose -p "$P" -f docker-compose.yml "$@"; }
wait_ready() {
  for _ in $(seq 1 90); do
    dc exec -T db pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1 && return 0
    sleep 2
  done
  echo "db never became ready"; dc logs db | tail -30; return 1
}
q() { dc exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "$1"; }
fresh() { dc down -v >/dev/null 2>&1; docker rm -f 4velo_db 4velo_db_legacy >/dev/null 2>&1; docker volume rm -f "${P}_pgdata_ha" >/dev/null 2>&1; }
verdict() { # name got
  if [ "$2" = "survives" ]; then echo "RESULT[$1]=DATA_SURVIVED"; else echo "RESULT[$1]=DATA_LOST (got: '$2')"; FAILED=1; fi
}

fresh
dc up -d db && wait_ready || exit 1
PGDATA_ENV=$(dc exec -T db printenv PGDATA)
DATA_DIR=$(q 'SHOW data_directory')
echo "PGDATA env:     $PGDATA_ENV"
echo "data_directory: $DATA_DIR"
echo "image:          $(docker inspect -f '{{.Config.Image}} {{.Image}}' 4velo_db)"
echo "mounts:";        docker inspect -f '{{range .Mounts}}  {{.Type}} name={{.Name}} dst={{.Destination}}{{println}}{{end}}' 4velo_db
echo "anonymous volumes: $(docker inspect -f '{{range .Mounts}}{{if eq .Type "volume"}}{{if not .Name}}anon {{end}}{{end}}{{end}}' 4velo_db)"
docker volume ls
if ! docker inspect -f '{{range .Mounts}}{{.Destination}}{{"\n"}}{{end}}' 4velo_db | grep -Fxq "$DATA_DIR"; then
  echo "FAIL: data_directory $DATA_DIR is not a mount destination"; FAILED=1
fi
if [ "$(docker inspect -f '{{len .Mounts}}' 4velo_db)" != "1" ]; then
  echo "FAIL: expected exactly one mount (the named volume)"; FAILED=1
fi

scenario() { # name, command run between write and read
  local name=$1; shift
  echo; echo "=========== $name ==========="
  fresh; dc up -d db && wait_ready || { FAILED=1; return; }
  q "CREATE TABLE persist_proof(v text); INSERT INTO persist_proof VALUES ('survives')" >/dev/null
  "$@"
  dc up -d db >/dev/null && wait_ready || { FAILED=1; return; }
  verdict "$name" "$(q 'SELECT v FROM persist_proof' 2>&1)"
}
scenario down-up        dc down
scenario restart        dc restart db
scenario force-recreate dc up -d --force-recreate db

echo; echo "=========== legacy-migration (documented procedure) ==========="
fresh
IMAGE=$(dc config --format json | jq -r .services.db.image)
LEGACY=$(mktemp -d)
cat > "$LEGACY/compose.yml" <<YML
services:
  db:
    image: $IMAGE
    container_name: 4velo_db
    environment:
      POSTGRES_DB: $POSTGRES_DB
      POSTGRES_USER: $POSTGRES_USER
      POSTGRES_PASSWORD: $DB_PASSWORD
    volumes:
      - pgdata:/var/lib/postgresql/data
volumes:
  pgdata:
YML
LC() { docker compose -p "${P}legacy" -f "$LEGACY/compose.yml" "$@"; }
LC up -d db
for _ in $(seq 1 90); do LC exec -T db pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1 && break; sleep 2; done
LC exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "CREATE TABLE persist_proof(v text); INSERT INTO persist_proof VALUES ('survives')" >/dev/null
echo "legacy PGDATA: $(LC exec -T db printenv PGDATA)"
python3 -m pip install -q -r scripts/requirements-home-lab.txt
if python3 -c "import sys; sys.path.insert(0,'scripts'); import home_lab; sys.exit(0 if home_lab.legacy_database_container() else 1)"; then
  echo "guard: legacy container detected (expected)"
else
  echo "FAIL: guard did not detect the legacy container"; FAILED=1
fi
# --- documented migration procedure (docs/en/operations/HOME_LAB.md) ---
docker stop 4velo_db
docker commit 4velo_db 4velo-db-legacy-snapshot
docker rename 4velo_db 4velo_db_legacy
dc up --no-start db
docker run --rm --user root -v "${P}_pgdata_ha:/dst" 4velo-db-legacy-snapshot \
  sh -c 'cp -a /home/postgres/pgdata/data/. /dst/'
dc up -d db && wait_ready || FAILED=1
verdict legacy-migration "$(q 'SELECT v FROM persist_proof' 2>&1)"
if python3 -c "import sys; sys.path.insert(0,'scripts'); import home_lab; sys.exit(1 if home_lab.legacy_database_container() else 0)"; then
  echo "guard: fixed container accepted (expected)"
else
  echo "FAIL: guard still refuses the migrated container"; FAILED=1
fi
LC down -v >/dev/null 2>&1; fresh
[ "$FAILED" = 0 ] && echo "ALL PERSISTENCE CHECKS PASSED" || { echo "PERSISTENCE CHECKS FAILED"; exit 1; }
