#!/bin/sh
set -eu

# Home lab: every command waits for the database instead of failing while it recovers.
# depends_on only orders "compose up"; a restart by Docker or a reboot ignores it.
if [ "${WAIT_FOR_DB:-0}" = "1" ]; then
    python wait_for_db.py &
    waiter=$!
    # This shell is PID 1: without the trap "docker stop" would only end with SIGKILL.
    trap 'kill "$waiter" 2>/dev/null; exit 143' TERM INT
    wait "$waiter"
    trap - TERM INT
fi

# Explicit commands (workers, beat, maintenance) must not start the web server.
if [ "$#" -gt 0 ]; then
    exec "$@"
fi

# T17: schema mutation belongs to an explicit migration/bootstrap job.
# A normal web replica only receives the runtime DATABASE_URL and fails
# closed when the deployment forgot to apply required migrations first.
python manage.py migrate --check --no-input

# In production and the opted-in pilot home lab this includes core.E002,
# which fails closed if DATABASE_URL can bypass PostgreSQL RLS.
python manage.py check --deploy
python manage.py create_admin

if [ "${RUN_DEMO_SEED:-0}" = "1" ]; then
    echo "RUN_DEMO_SEED=1: loading demonstration data"
    python seed_data.py
fi

python manage.py collectstatic --no-input

# With WAIT_FOR_DB the application is loaded once, in the master. Otherwise every new
# worker asks the database for its role, and one that starts during a recovery fails to
# boot and takes the whole server down with exit code 3.
if [ "${WAIT_FOR_DB:-0}" = "1" ]; then
    set -- --preload
fi

exec gunicorn "$@" \
    --bind "0.0.0.0:${PORT:-8000}" \
    --workers "${GUNICORN_WORKERS:-3}" \
    core.wsgi:application
