# 4VELO · DS-04 · Checkpoint (APPROVED / CLOSED)

- Data: 2026-12-18 · Issue: #423 · Design: ALPINE IVORY FROZEN
- Gałąź: `design/423-first-run` · stan kodu ikon: `88b9e87a` (D06), ostatni zielony run CI na stanie z poprawką DS05-T02-FIX: `6546880e`
- Status DS-04: **APPROVED / CLOSED** (odebrane przez Adama na rekomendację Doradcy, 2026-12-18; checkpoint `57462a00`). MASTER STATE: [DS-04 CLOSED](4VELO_MASTER_STATE_2026-12-18_DS-04_CLOSED.md).
- Rejestr decyzji: [DS-04_DECYZJE.md](DS-04_DECYZJE.md) · Karta: [DS-04_KARTA.md](DS-04_KARTA.md) · Dowody: [DS04-T01](DS04-T01/README.md), [DS04-T02](DS04-T02/README.md), [DS04-PNG](DS04-PNG/README.md) · Zakres SVG poza prototypami: [SVG_ZAKRES.md](DS04-T02/SVG_ZAKRES.md)

## Zakres

Jeden zestaw ikon w prototypach `docs/design/prototypes/e5-10` i moście programu. Wykonane: T01 (spis ikon i grafik), T02 (jedno źródło ikon 1:1), decyzje D01–D08, wycofanie SVG z prototypów. Poza zakresem (bez zmian): admin, mobile, MVP, wdrożenia, układy (DS-05), stany błędów (DS-06), animacje (DS-07), pomiar na urządzeniu (DS-08).

## Etapy i decyzje

| ID | Wynik | Status |
|---|---|---|
| T01 | spis: 9 `<svg`, 46 `<img`, 4 PNG marki, znaki tekstowe jako ikony; `inventory.json`, kontrola `icons-inventory` w CI | wykonane |
| T02 | `shared/icons.js` jako jedyne źródło (9 miejsc `<svg` → 1 szablon), kontrole `icons_check.py` i `svg_freeze_check.py`; 7285 zrzutów, 0 zmienionych po wyjaśnieniu 9 artefaktów harnessu, computed style 0 różnic | wykonane, wygląd 1:1 |
| D01 | ikony liniowe 2 px na siatce 24 px | wdrożone z **odstępstwem D08: kreska 1,5 px** |
| D02 | ikona 24 px w polu dotyku 48 px | wdrożone (PNG 24/48/72 px w polu ≥ 48 px) |
| D03 | pixel art tylko w marce i ilustracjach | zapis |
| D04 | pixel art w całkowitej skali, tylko natywny | zapis |
| D05 | ✓ i strzałki CSS zastąpione ikonami | wdrożone jako PNG stylu B, z tekstem „zaliczono” dla czytnika |
| D06 | SVG wycofane z UI; docelowo PNG | prototypy: **zero SVG**, CI uruchamia `svg_freeze_check.py --post-migration`; admin i mobile niżej |
| D07 | dwa kształty ikony Aktywności | zapis, kształty zastąpione przez PNG stylu B |
| D08 | ikony belki: wariant B, jednobarwny, PNG 24/48/72 px, dzień `#28221c`, noc `#fff5e6` | wdrożone |

### Odstępstwo D08 od D01: 1,5 px zamiast 2 px

Zatwierdzone przez Adama: kreska 1,5 px dla ikon belki (czytelność detali rowerów i sylwetek przy 24 px). Kontrast 5,94–15,14 : 1 w dzień i 6,98–12,76 : 1 w nocy. Pole dotyku 48 px bez zmian, ikony ozdobne (`alt=""`, `aria-hidden`), nazwę niesie etykieta. Zapis w [DS-04_DECYZJE.md](DS-04_DECYZJE.md).

### Zmiany wyglądu (zrzuty przed/po, 72 zrzuty na etap)

Źródło: [DS04-D08_zrzuty.json](DS04-PNG/evidence/DS04-D08_zrzuty.json), każda zmiana przypisana do decyzji.

| Etap | Decyzje | Zmienione / identyczne |
|---|---|---|
| belka | D08, odstępstwo D01 | 24 / 48 |
| D05 (✓ i strzałki) | D05 | 64 / 8 |
| D06 (pozostałe SVG) | D06, D08 | 16 / 56 |

### Podglądy `previews/*.png`

Podglądy generowane przez `tests/check.py` prototypów odświeżono (Chromium, Playwright 1.62.0): 49 plików z 10 prototypów, z czego **3 faktycznie zmienione** (`e5-program-bridge/previews/390-{history,joined,new-version}.png`, wysokość 1087 → 1095 px, pokazują ikony PNG B w belce), a 46 identycznych co do piksela z poprzednimi, więc bez zmiany w repo. Wyglądu prototypów nie zmieniano. Katalog historyczny `docs/design/4velo/history/4VELO/previews` pozostaje bez zmian.

## Commity

| Commit | Treść |
|---|---|
| `3b840cb9` | DS04-T01: spis ikon i grafik, rejestr D01–D05, kontrola a11y ikon w CI |
| `4ace6c43` | DS04-T02: jedno źródło ikon 1:1, blokada nowych SVG, `SVG_ZAKRES.md` |
| `9a581bda` | autorskie ikony PNG dolnej belki (warianty A i B) |
| `0cd99f29` | doprecyzowanie D06, prace MIG-ADMIN-SVG i MIG-MOBILE-SVG |
| `1d947096` | DS04-D08: ikony belki PNG wariant B (1,5 px), odstępstwo od D01 |
| `dcca45aa` | DS04-D05: ✓ i strzałki jako ikony PNG stylu B |
| `88b9e87a` | DS04-D06: pozostałe SVG prototypów na PNG, zero SVG, `svg-freeze --post-migration` |

Poza DS-04, w tej samej gałęzi (wykonawca DS-05): `627b4615` i `6546880e` (DS05-T02-FIX), `5344fb80` (odświeżenie `layout-inventory.json`).

## CI

Workflow `4VELO DS-01`:

| Run | Stan | Wynik |
|---|---|---|
| [50245117670](https://github.com/karnalooch/stunning-pancake/actions/runs/50245117670) | `3b840cb9` (T01) | success |
| [50254851919](https://github.com/karnalooch/stunning-pancake/actions/runs/50254851919) | `4ace6c43` (T02) | success |
| [50263531160](https://github.com/karnalooch/stunning-pancake/actions/runs/50263531160) | `88b9e87a` (D06) | cancelled (zastąpiony nowszym pushem, bez własnego wyniku) |
| [50264223712](https://github.com/karnalooch/stunning-pancake/actions/runs/50264223712) | `627b4615` (DS05-T02-FIX) | failure, naprawione w `6546880e` |
| [50265218237](https://github.com/karnalooch/stunning-pancake/actions/runs/50265218237) | `5344fb80` | cancelled (zastąpiony) |
| [50265632677](https://github.com/karnalooch/stunning-pancake/actions/runs/50265632677) | `6546880e` | success |
| [50271631007](https://github.com/karnalooch/stunning-pancake/actions/runs/50271631007) | `14eee5a4` (checkpoint, odświeżone podglądy) | success |

`1d947096` i `dcca45aa` nie mają własnych runów (wypchnięte razem z kolejnymi commitami). Kontrole D08, D05 i D06 pokrywa zielony run `6546880e`, który obejmuje cały stos. Run dla commita z checkpointem i odświeżonymi podglądami (`14eee5a4`): success.

## Prace poza prototypami: NIEROZPOCZĘTE

| Praca | Zakres | Status |
|---|---|---|
| MIG-ADMIN-SVG | `admin/` (Lucide, Tabler, favicon, loga, znaczniki mapy), źródła `assets/branding/*.svg` i `assets/admin/icons_admin.svg` | **NIEROZPOCZĘTE**, odłożone do osobnego etapu (niższy priorytet) |
| MIG-MOBILE-SVG | `mobile/src/navigation/ProductTabIcon.tsx` na PNG, potem usunięcie `react-native-svg` i `react-native-svg-transformer` (zmiana manifestów, nie auto-merge) | **NIEROZPOCZĘTE**, po zamknięciu DS-05 |

Opis w [DS-04-12_KARTY_PROPOZYCJA.md](DS-04-12_KARTY_PROPOZYCJA.md#prace-migracyjne-poza-prototypami-nierozpoczete). W repozytorium nadal są pliki `.svg` poza prototypami (`admin/public`, `assets/`, `DS04-ROWER/antigravity`); wycofanie SVG dotyczy tylko prototypów.

## Znane ograniczenia

1. **Nocne PNG belki nie są używane w RIDE.** Wersje `night/` istnieją w katalogu i w manifeście, ale ekran RIDE ich nie wykorzystuje; kontrast nocny 6,98–12,76 : 1 dotyczy wariantów, nie wyświetlanego RIDE.
2. **Brak pomiaru na urządzeniu** (L13): czytelność ikon 1,5 px przy 24 px w słońcu i na małym ekranie oraz TalkBack nie były mierzone; przypisane do DS-08/DS-09.
3. **Freshness na `main`:** `check_docs_freshness.py` zgłasza FAIL dla `docs/{pl,en}/operations/README.md` (przegląd 197 dni, SLA 180). Istniejący problem poza zakresem DS-04, nieodnoszący się do plików DS-04.
4. Zrzuty D08 porównuje harness lokalny, CI ich nie porównuje pikselowo; CI pilnuje `icons_check.py`, `svg_freeze_check.py --post-migration` i pozostałych kontroli.
5. L01–L17 z rejestru DS-02: bez zmian poza wymienionymi powyżej.

## Decyzje właścicielskie (odbiór)

- **DS-04 odebrane** przez Adama na rekomendację Doradcy.
- **MIG-MOBILE-SVG:** do wykonania po zamknięciu DS-05 (osobna transza, zmiana manifestów, nie auto-merge).
- **MIG-ADMIN-SVG:** odłożone do osobnego etapu, niższy priorytet.
- **Czytelność ikon na telefonie** (kreska 1,5 px przy 24 px, słońce, mały ekran): w etapach z testami na urządzeniu (DS-08/DS-09), bez zmiany w DS-04.
- Nocne PNG belki w RIDE: weryfikacja nocnego RIDE trwa w DS-05; osobna decyzja o ich użyciu nadal otwarta.
