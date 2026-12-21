#!/bin/sh
# Docker's "restart: always" gives up for good when the restart itself fails (seen on a
# starved host: "AlreadyExists: task ... already exists"). Such a container keeps an error
# in .State.Error; one stopped by hand does not. Start only the former.
set -eu

project="${1:-4velo-home}"

# Apart from the loop: in a pipe a failed "docker ps" would end with success.
ids=$(docker ps -aq --filter "label=com.docker.compose.project=$project" \
    --filter status=exited --filter status=created)

for id in $ids; do
    info=$(docker inspect -f '{{.HostConfig.RestartPolicy.Name}}|{{if .State.Error}}failed{{end}}|{{.Name}}' "$id") || continue
    case "$info" in
        "always|failed|"*)
            if docker start "$id" >/dev/null; then
                echo "started ${info##*|}"
            else
                echo "could not start ${info##*|}, next try with the timer"
            fi
            ;;
    esac
done
