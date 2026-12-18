#!/usr/bin/env python3
"""Scala JSON etapów (shots.py --compare --json) w jeden plik dowodowy: zmiany zamierzone wg decyzji i porządki 1:1 (identyczne).
  python merge_evidence.py WYJŚCIE.json etap1.json etap2.json ..."""
import json, sys
from pathlib import Path
stages = [json.loads(Path(p).read_text(encoding="utf-8")) for p in sys.argv[2:]]
by_decision = {}
for st in stages:
    for d in st["decisions"]:
        by_decision.setdefault(d, 0)
        by_decision[d] += len(st["changed_intended"])
out = {"schema": "DS04-PNG/evidence.v1", "note": "Zrzuty Chromium 320 i 1280 px, tekst 100 % i 200 %, dzień i noc (ride-night); zmiana = inny sha256 pikseli względem poprzedniego etapu. Zmiany zamierzone przypisane do decyzji etapu; identyczne = porządki 1:1 bez zmiany wyglądu.",
       "stages": stages, "changed_by_stage": {s["stage"]: len(s["changed_intended"]) for s in stages},
       "stage_decisions": {s["stage"]: s["decisions"] for s in stages}}
Path(sys.argv[1]).write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
print({s["stage"]: (len(s["changed_intended"]), len(s["identical_1to1"])) for s in stages})
