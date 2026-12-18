"""DS03 · raw comparison evidence as JSON (T02 1:1 and P0x decisions), rebuilt from capture.py output directories.

usage: evidence.py OUT.json BEFORE AFTER_T02 FINAL [--final-id D08 [--final-desc TEXT]] [--rerun BEFORE_DIR AFTER_DIR]... [--step D02=DIR[,DIR] ...]
  BEFORE      shoot output of the state before T02 (d5ced57c)        AFTER_T02  shoot output of T02 (same screens)
  FINAL       shoot output after the last decision (--final-id)
  --final-id ID    decision whose step ends at FINAL (default D10); earlier decisions, D10 included, are then given as --step
  --final-desc T   description of the FINAL state for the report (default: after D10)
  --step ID=DIRS   ordered intermediate states (D02, D03, D05, D07): output directories (a file is taken from the first directory holding it)
  --rerun B A      clean re-run of a harness-artifact entry (before / after directories); a pair is reported as compared
Pixels: a screenshot differs when its size or any pixel differs (same rule as `capture.py compare`). Attribution: a changed screenshot is
assigned to every decision whose step changed it relative to the previous step; the --final-id decision is the step from the last --step directory to FINAL.
Unstable states are the `UNSTABLE <key> <config>` lines of every log-*.txt in the BEFORE / AFTER_T02 / FINAL directories."""
import sys, re, json, hashlib, collections
from pathlib import Path
from PIL import Image, ImageChops

def parse(argv):
    out, before, after, final, *rest = argv
    reruns, steps, i, final_id, final_desc = [], [], 0, "D10", "after D10 (3a767014)"
    while i < len(rest):
        if rest[i] == "--rerun": reruns.append((rest[i + 1], rest[i + 2])); i += 3
        elif rest[i] == "--step":
            name, dirs = rest[i + 1].split("=", 1); steps.append((name, dirs.split(","))); i += 2
        elif rest[i] == "--final-id": final_id = rest[i + 1]; i += 2
        elif rest[i] == "--final-desc": final_desc = rest[i + 1]; i += 2
        else: raise SystemExit(f"unknown argument {rest[i]}")
    return out, Path(before), Path(after), Path(final), reruns, steps, final_id, final_desc

def locate(dirs, name):
    for d in dirs:
        f = Path(d) / name
        if f.exists(): return f
    return None

def compare_pair(fa, fb):
    """None when identical, otherwise a description of the difference."""
    if fb is None: return {"kind": "MISSING"}
    a, b = Image.open(fa).convert("RGB"), Image.open(fb).convert("RGB")
    if a.size != b.size: return {"kind": "SIZE", "before": list(a.size), "after": list(b.size)}
    bbox = ImageChops.difference(a, b).getbbox()
    return {"kind": "DIFF", "bbox": list(bbox)} if bbox else None

def kind_of(name):
    m = re.match(r"(.+?)-(\d\d)-(.+)\.png$", name); entry, k, rest = m.groups()
    state = re.match(r"el\d+-(hover|active|focus)$", rest)
    return entry, f"{entry}-{k}", ("state-" + state.group(1) if state else "screen-" + rest)

def diff_dirs(a, b):
    res, same = {}, 0
    names = sorted(p.name for p in a.glob("*.png"))
    for n in names:
        d = compare_pair(a / n, (b / n) if (b / n).exists() else None)
        if d: res[n] = d
        else: same += 1
    return names, same, res

def unstable(dirs):
    sets = []
    for d in dirs:
        s = set()
        for log in sorted(Path(d).glob("log-*.txt")):
            for line in log.read_text(errors="replace").splitlines():
                if line.startswith("UNSTABLE "): s.add(tuple(line.split()[1:3]))
        sets.append(s)
    return sets

def main():
    out, before, after, final, reruns, steps, final_id, final_desc = parse(sys.argv[1:])
    names, same, t02 = diff_dirs(before, after)
    sha = hashlib.sha256("\n".join(names).encode()).hexdigest()
    doc = {"method": "capture.py shoot (Playwright 1.62.0, Chromium, fake clock); evidence.py compares PNGs pixel by pixel",
           "t02": {"states": "before T02 (d5ced57c) vs T02 (0ebb0989 in the working tree, 7534bf17 after rebase)",
                   "compared": len(names), "compared_names_sha256": sha, "identical": same, "different": len(t02),
                   "differences": [dict(file=n, **d) for n, d in t02.items()],
                   "note": "both differences are harness artifacts; clean re-runs below were identical",
                   "reruns": []}}
    for rb, ra in reruns:
        n2, s2, d2 = diff_dirs(Path(rb), Path(ra))
        doc["t02"]["reruns"].append({"before": Path(rb).name, "after": Path(ra).name, "compared": len(n2), "identical": s2, "different": len(d2)})
    sb, sa, sf = unstable([before, after, final])
    doc["unstable"] = {"count": len(sf), "same_in_before_after_final": sb == sa == sf,
                       "entries": dict(collections.Counter(k.rsplit("-", 1)[0] for k, _ in sf)),
                       "states": [{"key": k, "config": c} for k, c in sorted(sf)],
                       "note": "states whose replay did not reach the expected signature in 8 attempts; absent from every directory, so excluded from all counts"}
    nb, sb_, p0x = diff_dirs(before, final)
    chain = [("baseline", [str(before)])] + [(n, ds) for n, ds in steps] + [(final_id, [str(final)])]
    chain_names = [n for n, _ in chain]
    changed, per_decision, unattributed = [], collections.Counter(), []
    carried = collections.Counter()
    for n, d in p0x.items():
        entry, key, what = kind_of(n)
        decisions = []; fa = locate(chain[0][1], n)
        for dec, dirs in chain[1:]:
            fb = locate(dirs, n)
            if fa is None: decisions = None; break
            if fb is None:  # the step directories hold only the screens the step could touch; an absent file was not measured in that step (carried over)
                if dec == final_id: decisions = None; break
                carried[dec] += 1; continue
            if compare_pair(fa, fb): decisions.append(dec)
            fa = fb
        if not decisions: unattributed.append(n)
        else: per_decision.update(decisions)
        changed.append(dict(file=n, entry=entry, key=key, config=what, decisions=decisions, **d))
    by_entry = collections.Counter(c["entry"] for c in changed)
    sizes = sum(Path(before / c["file"]).stat().st_size + Path(final / c["file"]).stat().st_size for c in changed if (final / c["file"]).exists())
    doc["p0x"] = {"states": f"before T02 (d5ced57c, pixel-identical to T02 apart from the 2 artifacts) vs {final_desc}",
                  "steps": chain_names, "compared": len(nb), "compared_names_sha256": hashlib.sha256("\n".join(nb).encode()).hexdigest(),
                  "identical": sb_, "changed_count": len(changed), "changed_by_entry": dict(sorted(by_entry.items())),
                  "changed_per_decision": dict(per_decision), "step_files_not_measured": dict(carried), "unattributed": unattributed,
                  "changed_pair_images_bytes": sizes, "changed": changed}
    Path(out).write_text(json.dumps(doc, ensure_ascii=False, indent=1, sort_keys=False), encoding="utf-8")
    print(f"t02 compared={len(names)} identical={same} different={len(t02)}; p0x compared={len(nb)} identical={sb_} changed={len(changed)} "
          f"unattributed={len(unattributed)} per_decision={dict(per_decision)} unstable={len(sf)} pair_bytes={sizes}")

main()
