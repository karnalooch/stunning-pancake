# DS05-T02 · nawigacja w RIDE i aktywnościach, OPERATIONS 200 %, kafelki filarów, safe-area

18 grudnia 2026 · design/423-first-run · #423 · baza `0cd99f29`

Status: **wdrożone i sprawdzone technicznie (lokalnie i w CI, patrz niżej); bez odbioru wizualnego przez Adama i bez pomiaru na urządzeniu.** Zakres: zlecenie T02 po odbiorze T01 ([DS05-T01](../DS05-T01/README.md)) i karta [DS-05](../DS-05_KARTA.md). T03 nie zaczęte. Bez PR, merge, wdrożeń i wpisu do MASTER STATE.

## Co się zmieniło

| Pkt | Zmiana | Pliki |
|---|---|---|
| 1 | `shared/navigation.css` podpięty w `ride-flow` i `activity-flow`; ich pas nawigacji dostał ten sam znacznik co wspólny (`<div class="rail">` na pięć kart i osobny przycisk Mapa). Wcześniej strona bez stylów: ikony bez rozmiaru, pas ok. 2500 px. Ikony i ścieżki SVG nietknięte (DS-04) | `ride-flow/index.html`, `activity-flow/index.html`, `ride-flow/today.js`, `activity-flow/today.js` (tylko linie składania `<nav>`, nie linie z ikonami) |
| 2 | OPERATIONS: układ jednokolumnowy także wtedy, gdy powiększony tekst zwęża kontener (`@container (width < 45rem)` = 720 px przy 100 %); media query ignoruje rozmiar tekstu ustawiony w `html`. Likwiduje 2 px poziomego przewijania przy 768 px i 200 % oraz łamanie słów w wąskich kolumnach. Strona mostu, która dzieli `ops.css`, zachowuje samo `@media` | `e5-operations/ops.css` |
| 3 | Kafelki filarów (COMPETE, COOPERATE, EXPLORE, PROGRESS): dwie kolumny poniżej 26 rem kontenera, jedna poniżej 14 rem; słowa COOPERATE i PROGRESS nie łamią się w środku (320 i 360 px, a także Filary przy 390 px i tekście 200 %) | `r1-f/today.css` |
| 4 | `viewport-fit=cover` w 11 plikach HTML; nowy `shared/layout.css` (ładowany ostatni): `--av-inset-t/r/b/l` = hak CI `--av-safe-*` albo `env(safe-area-inset-*, 0px)`; `body` ma padding top/prawo/lewo o te wartości; `min-height` ekranów pełnoekranowych oddaje górny inset (`r1/style.css`, `bridge.css`), żeby dolna nawigacja została w pierwszym ekranie; pas nawigacji dostaje barwę pod wycięciem bocznym przez dwa zewnętrzne cienie (`navigation.css`); dolny odstęp `main` w R1 używa `--av-inset-b` (dawniej `env()` bez wartości zapasowej). **Bez insetu wartości są 0 px, więc wygląd identyczny** (dowód niżej) | `shared/layout.css`, 11× `index.html`, `r1/style.css`, `bridge.css`, `navigation.css` |

Poza tym: `nav_edge_check.py` nie ma już wyjątku KNOWN (strona bez `navigation.css` jest teraz naruszeniem), a nowa kontrola `layout_check.py` weszła do workflow `4VELO DS-01`.

## Dowody przed/po (zrzuty + JSON)

[evidence-t02.json](evidence-t02.json): 204 zrzuty (17 stanów × 320, 360, 390, 454, 768, 1280 px × tekst 100/200 %, Chromium, `prefers-reduced-motion: reduce`, dane syntetyczne), każdy z SHA-256 przed i po. Zamierzone zmiany wyglądu są **rozdzielone od porządków 1:1**: reguły przypisania zadeklarowano w skrypcie z góry (stan + zmierzona przyczyna: zmiana prostokąta nawigacji, kafelków albo deklarowane szerokości OPERATIONS), zrzut zmieniony poza regułą = `UNEXPECTED` i kod wyjścia 1.

| Grupa | Zrzutów | Uwagi |
|---|---|---|
| **identyczne (porządki 1:1, w tym pkt 4)** | **167** | wszystkie stany bez reguły, także wszystkie szerokości mostu, OPERATIONS 100 %, R1…R1 E, intro, RIDE, RIDE noc |
| zmienione, pkt 1 (nawigacja RIDE i aktywności) | 24 | `ride-today` 12, `activity-today` 12; z tego 12 także pkt 3 |
| zmienione, pkt 2 (OPERATIONS) | 2 | 768 px i 1280 px przy tekście 200 % |
| zmienione, pkt 3 (kafelki filarów) | 23 | `r1f-today`, `ride-today`, `activity-today`, `r1f-filary` tam, gdzie zmieniła się geometria kafelków |
| zmienione, pkt 4 (viewport-fit, safe-area) | **0** | bez insetu brak zmiany widocznej, zgodnie z założeniem |
| zmienione bez przypisania (`UNEXPECTED`) | **0** | |
| **zmienionych łącznie (unikalne)** | **37** | 12 tylko pkt 1 + 12 pkt 1 i 3 + 11 tylko pkt 3 + 2 pkt 2 |

Pomiar (te same 204 stany): poziome przewijanie 5 → 4 stany (znika OPERATIONS 768/200 %; zostaje RIDE noc 200 %, patrz rejestr); stany z słowem uciętym w środku 27 → 9 (znikają kafelki filarów, patrz rejestr).

Montaże (lewy = przed, prawy = po):

| Plik | Zawartość |
|---|---|
| [t02-p1-nawigacja.png](t02-p1-nawigacja.png) | RIDE 390 px; aktywności 320 px i 390 px/tekst 200 % |
| [t02-p2-operations.png](t02-p2-operations.png) | OPERATIONS 768 i 1280 px, tekst 200 % |
| [t02-p3-kafelki.png](t02-p3-kafelki.png) | R1 F Dzisiaj 320, 360, 320/200 %; Filary 390 px |

## Kontrole CI (workflow `4VELO DS-01`, bez zmian zabezpieczeń)

Nowy krok `layout` (`e5-10/shared/layout_check.py`, timeout 300 s, ten sam szablon `check`): 17 stanów × 12 konfiguracji szerokości/tekstu + 2 emulacje insetu (pion 47/0/34/0 px, poziomo 568×320 z 0/47/21/47 px) × tekst 100/200 % = **272 stany**: brak poziomego przewijania, brak słów uciętych w kafelkach filarów, kontrolki i tekst w obszarze bezpiecznym, pola dotyku ≥ 48 px (checkbox/radio liczone po etykiecie). Wynik końcowy: 0 naruszeń. **Kontrola jest fail-closed:** na bazie `f14267f8` (przed poprawkami) wykrywa 54 stany z naruszeniami. Wyjątki (KNOWN, widoczne w wyniku i JSON, nie liczone): 23 ustalenia, patrz rejestr. `nav_edge_check.py` liczy teraz także `ride-today` i `activity-today` (98 stanów, 0 naruszeń). Workflow poza jednym krokiem bez zmian: `permissions: contents: read`, przypięte SHA akcji, `persist-credentials: false`, filtry ścieżek, `concurrency`, limity czasu.

## Rejestr odstępstw i ustalenia poza zakresem (nienaprawione)

1. **(Zamknięte w [DS05-T02-FIX](../DS05-T02-FIX/README.md).) RIDE noc, tekst 200 %: poziome przewijanie 22–140 px (320…454 px) i słowo „Rozpocznij” ucięte.** Stan sprzed T02 (nie był w macierzy T01). RIDE poza P0x bez osobnej zgody (karta, ryzyko GPS/zapis), więc wpis KNOWN w `layout_check.py`, nie poprawka. Wymaga decyzji Adama.
2. **(Zamknięte w [DS05-T02-FIX](../DS05-T02-FIX/README.md).) Most (COMPETE, COOPERATE) przy tekście 200 %:** słowa w nagłówku/etykiecie (COMPETE, COOPERATE, „Klasyfikacja”, „Wspólny”) łamią się w środku. Poza punktami 1–4 zlecenia (kafelki filarów ≠ etykiety mostu); nie objęte kontrolą i niepoprawiane.
3. **Intro (`e5-10/index.html`)** to ramka telefonu dla demo (przewijanie wewnątrz `#intro`), nie ekran aplikacji; dolny inset nie ma tam sensu (KNOWN `layout_check.py`). Zrzuty intro są niedeterministyczne bez `prefers-reduced-motion` (animacje), dlatego zrzuty dowodowe robione są z ograniczonym ruchem.
4. Pas nawigacji przy wycięciu bocznym: barwa pod wycięciem to cień; cienka linia u góry pasa kończy się na krawędzi ekranu treści (nie sięga pod wycięcie). Do oceny na urządzeniu.
5. DS05-D02 (kolumna max 480 px) i klasyfikacja 133 wartości względnych (L11) **nie** były w zakresie tego zlecenia; bez zmian. L05 (wzorce zrzutów w CI) to T03.

## Do odbioru i do decyzji Adama

- Wizualnie: pas nawigacji w RIDE i aktywnościach (zmiana pkt 1: dotąd bez stylów), siatka 2×2 / 1 kolumna kafelków filarów przy wąskim ekranie (pkt 3, zmienia wygląd także przy 360–390 px), OPERATIONS jednokolumnowe przy powiększonym tekście (pkt 2).
- **Pomiar na urządzeniu: BRAK POMIARU.** Wycięcie, pasek gestów i zaokrąglone rogi sprawdzono wyłącznie emulacją (`--av-safe-*`, przeglądarka nie pozwala ustawić `env()`); do potwierdzenia na fizycznym telefonie (zalecana jedna sesja w DS-08/DS-09), w tym pole dotyku 48 px na prawdziwym ekranie (L13).
- Decyzja: czy poprawić RIDE noc przy 200 % (pkt 1 rejestru) i etykiety mostu (pkt 2), osobno od T03.

## Odtworzenie

`python scripts/t02_before_after.py capture DIR_PROTOTYPOW OUT` (przed: worktree bazy, po: ta zmiana), potem `compare BEFORE AFTER OUT` (Pillow + NumPy, lokalnie; zapisuje `evidence-t02.json` i montaże). Kontrola CI: `python e5-10/shared/layout_check.py [--out DIR]` (Playwright 1.62.0).
