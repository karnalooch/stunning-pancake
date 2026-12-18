"""DS04-D06 · blokada nowych SVG w UI prototypów względem zamrożonej listy.

Skanuje docs/design/prototypes (bez tests/ i previews/): pliki .svg oraz w plikach .html/.css/.js/.json wystąpienia
`<svg`, `data:image/svg`, `image/svg+xml` i odwołań `.svg`. Wynik porównuje z shared/svg_frozen.json (plik -> liczba użyć).
FAIL: plik spoza listy albo więcej użyć niż na liście (nowe SVG). NOTE: mniej użyć niż na liście (zmniejsz listę).
Tryb po migracji: `--post-migration` wymaga zera SVG niezależnie od listy (lista pusta = zero SVG).
Uruchomienie z docs/design/prototypes: python e5-10/shared/svg_freeze_check.py [--post-migration]"""
import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[2]
frozen_path = Path(__file__).with_name("svg_frozen.json")
PATTERN = re.compile(r"<svg\b|data:image/svg|image/svg\+xml|\.svg\b", re.I)
TEXT = {".html", ".css", ".js", ".cjs", ".json"}

def scan():
    found = {}
    for f in sorted(root.rglob("*")):
        rel = f.relative_to(root).as_posix()
        if not f.is_file() or "/tests/" in "/" + rel or "/previews/" in "/" + rel or rel.startswith("evidence/"):
            continue
        if f.suffix.lower() == ".svg":
            found[rel] = found.get(rel, 0) + 1
        elif f.suffix.lower() in TEXT and rel != "e5-10/shared/svg_frozen.json":
            n = len(PATTERN.findall(f.read_text(encoding="utf-8", errors="replace")))
            if n:
                found[rel] = n
    return found

post = "--post-migration" in sys.argv
found = scan()
frozen = json.loads(frozen_path.read_text(encoding="utf-8"))["uses"]
fail = False
for rel, n in sorted(found.items()):
    allowed = 0 if post else frozen.get(rel, 0)
    if n > allowed:
        fail = True
        print(f"FAIL {rel}: {n} użyć SVG, dozwolone {allowed}" + (" (tryb po migracji: zero SVG)" if post else " (nowe SVG poza zamrożoną listą)"))
for rel, n in sorted(frozen.items()):
    if found.get(rel, 0) < n and not post:
        print(f"NOTE {rel}: {found.get(rel, 0)} użyć, na liście {n}; zmniejsz svg_frozen.json")
print(f"svg freeze: {'FAIL' if fail else 'PASS'} (użycia: {sum(found.values())} w {len(found)} plikach; zamrożone: {sum(frozen.values())} w {len(frozen)} plikach)"
      + (" [tryb po migracji]" if post else ""))
sys.exit(1 if fail else 0)
