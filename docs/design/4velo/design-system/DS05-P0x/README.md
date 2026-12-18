# DS05-P0x · DS05-D04 (P04-B): pas nawigacji do krawędzi ekranu

18 grudnia 2026 · design/423-first-run · #423 · baza `42bddfdc` · zatwierdzone przez Adama na rekomendację Doradcy

Status: **wdrożone i sprawdzone technicznie; bez odbioru wizualnego przez właściciela.** Decyzja: [DS05-D04](../DS-05_DECYZJE.md). Zmiana punktowa w DS-01, nic więcej.

## Co się zmieniło

`shared/navigation.css` i reguła safe-area w `e5-program-bridge/bridge.css`: pas `.dash-nav` ma nieprzezroczyste tło `--av-bg-bottom` i linię u góry, sięga lewej, prawej i dolnej krawędzi ekranu; odstęp pod kontrolkami `max(10 px, safe-area-inset-bottom)` jest teraz częścią pasa (dawniej padding `main`). Kontrolki, kolory, ikony, etykiety, fokus i aria bez zmian; kontrolki nie przesunęły się (≤ 0,1 px). Szczegóły i granice: [DS-05_DECYZJE.md](../DS-05_DECYZJE.md).

## Dowody (automatyczne, powtarzalne)

- Kontrola CI [nav_edge_check.py](../../../prototypes/e5-10/shared/nav_edge_check.py) (krok `nav-edge` w `4VELO DS-01`): dla ekranów z `navigation.css` (R1 F Dzisiaj i Filary, most COMPETE i COOPERATE) × 320, 390, 454, 1280 px, tekst 200 %, zoom 200 % (195 px @2×), poziomo 568×320 × inset 0 i 34 px (poziomo 0 i 21 px): tło pasa nieprzezroczyste; dół i boki pasa = krawędzie ekranu (±0,5 px); każda kontrolka co najmniej `inset` nad krawędzią; wysokość pola dotyku ≥ 48 px, szerokość ≥ 48 px od 320 px szerokości. **Po zmianie: 98 stanów, 0 naruszeń. Na bazie `42bddfdc` (emulacja starej reguły): 168 naruszeń**, więc kontrola rzeczywiście zatrzymuje stan sprzed zmiany.
- Przed/po: [nav_before_after.py](../DS05-T01/scripts/nav_before_after.py) → [evidence-p04.json](evidence-p04.json) (SHA-256 każdego zrzutu przed i po).

| Zrzuty (98 stanów, Chromium, dane syntetyczne) | Liczba | Przypisanie |
|---|---|---|
| **zmienione** | **56** | wszystkie **DS05-P04-B**: różnica tylko w obrębie pasa (tło, linia u góry, dolna krawędź); R1 F Dzisiaj 14, R1 F Filary 14, most COMPETE 14, most COOPERATE 14; po 8 na szerokość/konfigurację (320, 390, 454, 1280, tekst 200 %, zoom 200 %, poziomo) |
| identyczne | 42 | RIDE noc (kontrola, brak nawigacji w RIDE) 14, RIDE Dzisiaj 14 i aktywności 14 (KNOWN: strony bez `navigation.css`, bez zmiany) |
| niespodziewane | 0 | |

Dzień/noc: nocny tryb istnieje tylko w RIDE, a RIDE nie pokazuje nawigacji; zrzuty nocne zostały więc kontrolą braku zmian (14 identycznych). Zmienione zrzuty dotyczą trybu dziennego, jedynego w ekranach z nawigacją.

Montaże przed | po (lewy = przed, prawy = po; inset 34 px dla pionu, 21 px poziomo):

| Plik | Zawartość |
|---|---|
| [p04-przed-po-waski.png](p04-przed-po-waski.png) | R1 F Dzisiaj: 320, 390, tekst 200 % |
| [p04-przed-po-szeroki-zoom.png](p04-przed-po-szeroki-zoom.png) | R1 F 1280, most 390, zoom 200 % |
| [p04-przed-po-pozioma.png](p04-przed-po-pozioma.png) | R1 F i most 568×320 |
| [p04-kontrola-noc-ride.png](p04-kontrola-noc-ride.png) | RIDE noc: kontrola bez zmian |

SHA-256 montaży:

```
a552d8f684074efdeef7e63dcf52f7ef1f6e68936dff8e11c76ac8654fc3c29a  p04-kontrola-noc-ride.png
12ab97a6567bd8bf00987ab5f03be95bff23d01e0a2abd5cb9f4cb6b9b421a1e  p04-przed-po-pozioma.png
f688b187d34dba3488cdd50966fdb9b4326e287afaf07c800dc00f09e3b52773  p04-przed-po-szeroki-zoom.png
0a52fe0dac395e6bcf766974a9194d9bd089269a699f7174af1ca03dd7a99812  p04-przed-po-waski.png
```

Zmiany w istniejących kontrolach DS-01 (nie osłabiają ich): normalizacja zrzutu pasa w `e5-10/shared/check.py` i `check-ds01.cjs` zeruje teraz także `padding` i cień pasa (padding zależy od miejsca użycia, jak wcześniej `margin`), nadal porównuje piksele wnętrza belki w trzech kontekstach, wymiary pól ≥ 48 px, etykiety i zawijanie. Lokalnie po zmianie: `check.py`, `check-ds01.cjs` (Chromium i Firefox), `ds01-zoom.py`, `tokens_check.py`, `components_check.py`, `decisions_check.py`, `ride-flow/tests/check.py` PASS (ten ostatni wymaga `PYTHONUTF8=1` na Windows; na bazie też).

Odtworzenie: `python nav_edge_check.py --out DIR --report-only [--legacy]` na bazie i na zmianie, potem `nav_before_after.py BEFORE AFTER OUT` (Pillow + NumPy, lokalnie). Emulacja `env()`: przeglądarka nie pozwala go ustawić; „po” używa haka `--av-safe-bottom`, „przed” (`--legacy`) odtwarza dawną regułę `main{padding-bottom:max(10px,N)}`. Pomiar na prawdziwym wycięciu i pasku gestów: **brak pomiaru na urządzeniu**.

Do odbioru przez Adama: czy wygląd pasa (linia u góry, tło do krawędzi) jest akceptowalny; jeśli nie, zmiana jest jednym blokiem w `navigation.css`.
