#!/bin/sh
# usage: run_all.sh discover ROOT OUTDIR | shoot ROOT PATHS OUTDIR   (runs entry groups in parallel)
H=$(dirname "$0"); mode=$1; shift
G="intro-welcome intro-known,intro-resume intro-pending,intro-revision r1,r1b,r1c,r1c-new r1d,r1d-new,r1e r1f,r1f-new ride ride-night activity bridge bridge-compete,bridge-cooperate,ops"
i=0
for g in $G; do
  i=$((i+1))
  if [ "$mode" = discover ]; then python "$H/capture.py" discover "$1" "$2/paths-$i.json" "$g" > "$2/log-$i.txt" 2>&1 &
  else python "$H/capture.py" shoot "$1" "$2" "$3" "$g" > "$3/log-$i.txt" 2>&1 & fi
done
wait
