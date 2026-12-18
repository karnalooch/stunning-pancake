"""DS06-T01 · spis stanów, animacji i haptyki prototypów (e5-10, e5-operations, e5-program-bridge).

  python states_inventory.py [--check] [--out FILE]

Bez przeglądarki, deterministyczny, bez dat. Dwie części:
  static   skan plików CSS/JS/HTML: disabled, role=status/alert, aria-live/busy, animation/transition/@keyframes,
           prefers-reduced-motion, navigator.vibrate (liczby i miejsca; numery linii pomijane przy --check)
  catalog  ręcznie opisane stany ekranów (pusty, ładowanie, błąd, brak uprawnień, wyłączony, ruch, haptyka);
           każdy wpis ma fragment tekstu, który MUSI występować w wymienionym pliku (--check: wpis nie może się zestarzeć)
--check porównuje wynik z DS06-T01/states-inventory.json (bez numerów linii) i sprawdza fragmenty; kod 1 przy różnicy.
Dane syntetyczne prototypów, bez danych użytkownika.
"""
import re, sys, json, argparse
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[5]
PROTO = REPO / "docs/design/prototypes"
JSON_PATH = HERE.parent / "states-inventory.json"
SKIP_DIRS = {"tests", "previews", "assets", "evidence", "node_modules"}
EXT = {".css", ".js", ".html"}
SKIP_FILES = {"icons.js"}  # data URIs / generated

PATTERNS = {  # kind: regex (searched per line)
    "disabled-css": r":disabled",
    "disabled-js": r"\.disabled\s*=|\sdisabled[\s>'\"`]|\bdisabled=",
    "role-status": r"role=[\"']?status",
    "role-alert": r"role=[\"']?alert",
    "aria-live": r"aria-live",
    "aria-busy": r"aria-busy",
    "keyframes": r"@keyframes",
    "animation": r"(?<![-\w])animation\s*:",
    "transition": r"(?<![-\w])transition\s*:",
    "reduced-motion": r"prefers-reduced-motion",
    "vibrate": r"vibrate",
}

# (ekran, stan, plik, fragment tekstu w pliku, rola/ARIA dziś, akcja odzyskania dziś)
CATALOG = [
    ("R1 B–F Rejestracja", "ładowanie", "e5-10/r1-f/registration.js", "Sprawdzam dane w próbie", "role=status (aria-atomic), fieldset disabled + aria-busy (od DS06-T02)", "brak (krótkie, wynik zastępuje tekst)"),
    ("R1 B–F Rejestracja", "błąd (serwer, nazwa zajęta)", "e5-10/r1-f/registration.js", "Ta nazwa jest niedostępna", "pole aria-invalid + .field-error, status role=status", "poprawa pola i ponowne wysłanie"),
    ("R1 B–F Rejestracja", "błąd (niepotwierdzone konto)", "e5-10/r1-f/registration.js", "Nie udało się potwierdzić, czy konto zostało utworzone", "role=status", "przejście do logowania / warunków"),
    ("R1 C–F Dostęp (logowanie)", "ładowanie", "e5-10/r1-f/access.js", "Sprawdzam w symulacji", "role=status, fieldset disabled + aria-busy (od DS06-T02)", "brak"),
    ("R1 C–F Dostęp (logowanie)", "błąd (odmowa, brak połączenia, profil)", "e5-10/r1-f/access.js", "Nie udało się potwierdzić logowania", "role=status (nie alert)", "ponowne wysłanie ręcznie; brak przycisku „Spróbuj ponownie”"),
    ("R1 C–F Dostęp (logowanie)", "błąd (sesja wygasła)", "e5-10/r1-f/access.js", "Sesja wygasła. Zaloguj się ponownie", "role=status", "formularz logowania w miejscu"),
    ("R1 C–F Dostęp (link)", "błąd (link nieważny)", "e5-10/r1-f/access.js", "Link jest nieważny lub wygasł", "h1 z fokusem, bez role", "„Poproś o nowy link”"),
    ("R1 D–F Warunki", "wyłączony (przycisk do czasu zaznaczenia)", "e5-10/r1-f/conditions.js", "Potwierdź warunki", "button disabled + powód w tekście i aria-describedby (od DS06-P01)", "zaznaczenie pola akceptacji"),
    ("R1 D–F Warunki", "ładowanie", "e5-10/r1-f/conditions.js", "Sprawdzam potwierdzenie w symulacji", "role=status, wszystkie przyciski disabled", "„Wróć później” w scenariuszu przerwania"),
    ("R1 D–F Warunki", "błąd (zapis niepotwierdzony)", "e5-10/r1-f/conditions.js", "Nie wiadomo jeszcze, czy akceptacja została zapisana", "h1 z fokusem; status role=status", "„Sprawdź status”"),
    ("RIDE / aktywności (przygotowanie)", "błąd (start niepotwierdzony)", "e5-10/ride-flow/ride.js", "Nie udało się potwierdzić rozpoczęcia", "role=status", "„Sprawdź stan”; RIDE poza P0x"),
    ("RIDE (jazda)", "brak pomiaru (GPS, tętno)", "e5-10/ride-flow/ride.js", "Brak sygnału GPS", "tekst w dd/small, bez role", "RIDE poza P0x bez osobnej zgody; brak stanu „brak uprawnień do lokalizacji”"),
    ("Aktywności", "pusty", "e5-10/activity-flow/activity.js", "Brak aktywności w tej próbce", "kafelek .tile bez role (osobny role=status na komunikaty)", "„Dodaj aktywność” pod kafelkiem"),
    ("Most programu", "pusty (brak programów)", "e5-program-bridge/bridge.js", "Brak dostępnych programów", ".notice role=status (state())", "dziś brak akcji (ślepy zaułek wg kryterium 1)"),
    ("Most programu", "błąd (brak potwierdzenia)", "e5-program-bridge/bridge.js", "Nadal brak potwierdzenia", "role=status", "„Sprawdź” (ponowne sprawdzenie), niczego nie wysyła ponownie"),
    ("Most programu", "wyłączony (przycisk do czasu zaznaczenia)", "e5-program-bridge/bridge.js", "confirm.disabled", "button disabled, wygląd „kamień” z components.css", "zaznaczenie pola"),
    ("OPERATIONS", "pusty (organizacja bez programów)", "e5-operations/ops.js", "Brak programów w tym zakresie", "bez role (karta)", "dziś brak akcji (ślepy zaułek wg kryterium 1)"),
    ("OPERATIONS", "brak uprawnień", "e5-operations/ops.js", "Uprawnienie do działania nie jest już potwierdzone", "role=alert (od DS06-T02; wcześniej status)", "dziś brak akcji (ślepy zaułek wg kryterium 1)"),
    ("OPERATIONS", "błąd (konflikt wersji)", "e5-operations/ops.js", "Konflikt wersji", "bez role", "„Wróć do programów”"),
    ("Intro (demo)", "wibracja", "e5-10/demo.js", "navigator.vibrate", "role=status (#pulse)", "tekst „Brak obsługi wibracji”; jedyne miejsce z haptyką (strona demonstracyjna)"),
    ("Intro", "ruch (pojawianie ekranu)", "e5-10/first.css", "animation:appear var(--av-motion-base)", "—", "200 ms (od DS07-T01, wcześniej 240 ms); włączane tylko przy prefers-reduced-motion:no-preference"),
]


def files():
    for base in ("e5-10", "e5-operations", "e5-program-bridge"):
        for p in sorted((PROTO / base).rglob("*")):
            if p.suffix in EXT and p.is_file() and not (set(p.relative_to(PROTO).parts) & SKIP_DIRS) and p.name not in SKIP_FILES:
                yield p


def scan():
    hits = []
    for p in files():
        rel = p.relative_to(PROTO).as_posix()
        for n, line in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
            for kind, rx in PATTERNS.items():
                if re.search(rx, line):
                    snippet = re.search(rx, line)
                    s = max(0, snippet.start() - 20)
                    hits.append({"kind": kind, "file": rel, "line": n, "context": line[s:snippet.end() + 50].strip()})
    return hits


def build():
    hits = scan()
    counts = {}
    for h in hits:
        counts.setdefault(h["kind"], {}); counts[h["kind"]][h["file"]] = counts[h["kind"]].get(h["file"], 0) + 1
    problems = []
    cat = []
    for screen, state, f, frag, aria, recovery in CATALOG:
        path = PROTO / f
        ok = path.exists() and frag in path.read_text(encoding="utf-8")
        if not ok: problems.append(f"catalog fragment not found: {f}: {frag!r}")
        cat.append({"screen": screen, "state": state, "file": f, "fragment": frag, "aria_today": aria, "recovery_today": recovery})
    motion = [h for h in hits if h["kind"] in ("animation", "transition", "keyframes")]
    reduced = sorted({h["file"] for h in hits if h["kind"] == "reduced-motion"})
    return {"scope": "docs/design/prototypes: e5-10, e5-operations, e5-program-bridge (CSS, JS, HTML; bez testów, podglądów i zasobów)",
            "static": {"counts": counts, "hits": hits, "files_with_reduced_motion_query": reduced,
                       "motion_declarations_outside_tokens": [h for h in motion if not h["file"].endswith("tokens.css")]},
            "catalog": cat}, problems


def strip_lines(d):
    d = json.loads(json.dumps(d))
    for h in d["static"]["hits"] + d["static"]["motion_declarations_outside_tokens"]: h.pop("line", None)
    return d


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--check", action="store_true"); ap.add_argument("--out"); a = ap.parse_args()
    data, problems = build()
    for p in problems: print("FAIL", p)
    if a.check:
        if not JSON_PATH.exists(): print("FAIL states-inventory.json missing"); sys.exit(1)
        saved = json.loads(JSON_PATH.read_text(encoding="utf-8"))
        if strip_lines(saved) != strip_lines(data):
            print("FAIL states-inventory.json is stale: run `python states_inventory.py` and commit the result"); sys.exit(1)
        print(f"states_inventory: {len(data['static']['hits'])} hits, {len(data['catalog'])} catalog entries, {len(problems)} problem(s)")
        sys.exit(1 if problems else 0)
    out = Path(a.out) if a.out else JSON_PATH
    out.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"wrote {out}: {len(data['static']['hits'])} hits, {len(data['catalog'])} catalog entries, {len(problems)} problem(s)")
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
