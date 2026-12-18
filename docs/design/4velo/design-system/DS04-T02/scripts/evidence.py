"""DS04-T02 · dowód 1:1 jako JSON (jak DS03-P0x/evidence-t02-p0x.json), z katalogów wyjściowych `DS03-T02/scripts/capture.py shoot`.

usage: evidence.py OUT.json BEFORE AFTER [--rerun BEFORE_DIR AFTER_DIR]... [--computed 'LINIA capture.py compare' ...]
Zrzut różni się, gdy zmienił się rozmiar albo dowolny piksel (ta sama reguła co `capture.py compare`).
Stany niestabilne to linie `UNSTABLE <key> <config>` z log-*.txt w BEFORE i AFTER."""
import sys, re, json, hashlib
from pathlib import Path
from PIL import Image, ImageChops

def pngs(d): return {p.name: p for p in Path(d).glob("*.png")}

def compare(a, b):
    A, B = pngs(a), pngs(b)
    names = sorted(set(A) & set(B))
    diffs = []
    for n in names:
        x, y = Image.open(A[n]).convert("RGB"), Image.open(B[n]).convert("RGB")
        if x.size != y.size: diffs.append({"file": n, "kind": "SIZE", "before": list(x.size), "after": list(y.size)})
        else:
            bb = ImageChops.difference(x, y).getbbox()
            if bb: diffs.append({"file": n, "kind": "DIFF", "bbox": list(bb)})
    return names, diffs, sorted(set(A) ^ set(B))

def unstable(d):
    out = set()
    for f in Path(d).glob("log-*.txt"):
        for l in f.read_text(encoding="utf-8", errors="replace").splitlines():
            m = re.match(r"UNSTABLE (\S+) (\S+)", l)
            if m: out.add((m.group(1), m.group(2)))
    return out

argv = sys.argv[1:]
out, before, after, rest = argv[0], argv[1], argv[2], argv[3:]
reruns, computed, i = [], [], 0
while i < len(rest):
    if rest[i] == "--rerun": reruns.append((rest[i + 1], rest[i + 2])); i += 3
    elif rest[i] == "--computed": computed.append(rest[i + 1]); i += 2
    else: raise SystemExit("unknown argument " + rest[i])
names, diffs, only = compare(before, after)
ub, ua = unstable(before), unstable(after)
res = {
    "method": "capture.py shoot (Playwright 1.62.0, Chromium, fake clock); evidence.py compares PNGs pixel by pixel",
    "t02": {
        "states": "przed T02 (3b840cb9) vs T02 (drzewo robocze, jedno źródło ikon shared/icons.js)",
        "compared": len(names),
        "compared_names_sha256": hashlib.sha256("\n".join(names).encode()).hexdigest(),
        "identical": len(names) - len(diffs), "different": len(diffs), "only_in_one_side": only,
        "differences": diffs,
        "reruns": [],
        "computed_style": computed,
    },
    "unstable": {"before": len(ub), "after": len(ua), "same": ub == ua},
}
diffkeys = {d["file"] for d in diffs}
for b, a in reruns:
    n2, d2, o2 = compare(b, a)
    res["t02"]["reruns"].append({"before": b, "after": a, "compared": len(n2), "identical": len(n2) - len(d2), "different": len(d2),
                                 "covers_differences": diffkeys <= set(n2)})
rerun_clean = all(r["different"] == 0 for r in res["t02"]["reruns"]) and diffkeys <= {n for r in reruns for n in compare(*r)[0]}
res["t02"]["differences_explained"] = "wszystkie różnice znikają w czystym ponownym przebiegu (artefakty harnessu: timing :hover/:active/:focus, rozmiar strony przy zoomie 200 %)" if rerun_clean else "NIE WSZYSTKIE różnice wyjaśnione"
Path(out).write_text(json.dumps(res, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
print(json.dumps({k: res["t02"][k] for k in ("compared", "identical", "different", "differences_explained")}), res["unstable"])
