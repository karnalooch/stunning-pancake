# DS-04 · Autorskie ikony PNG dolnej belki nawigacji

Komplet 6 ikon dolnej belki nawigacji (`docs/design/prototypes/e5-10`) zaprojektowanych od nowa jako przezroczyste PNG (RGBA) wyrównane do siatki pikseli `24×24 px`, w trzech skalach (`1x = 24 px`, `2x = 48 px`, `3x = 72 px`).

## Zawartość katalogu

- [`plansza.png`](plansza.png) (plik `plansza.html` nie jest częścią repozytorium) — plansza porównawcza: cała belka w dzień i w nocy, ikony `24 px` w polach dotyku `≥ 48×48 px`, stan zwykły i aktywny (zakładka oraz `Mapa`), oba warianty obok siebie, powiększenie `4×` (`96×96 px`) na siatce pikseli oraz podgląd przy zoomie `200%` (`@2x`).
- [`icons/manifest.json`](icons/manifest.json) — manifest JSON z mapowaniem znaczenie → pliki (`1x`, `2x`, `3x`, `day`, `night`), dostępną nazwą oraz zmierzonymi kontrastami WCAG.
- `icons/variant-a/{day,night}/` — **Wariant A**: brązowy kontur (`#4b3521` / `#fff5e6`, `2 px`) z oszczędnym złotym wypełnieniem (`#d69d54`).
- `icons/variant-b/{day,night}/` — **Wariant B**: lżejszy jednobarwny (`#28221c` / `#fff5e6`, `1.5 px`).
- [`scripts/generate_icons.py`](scripts/generate_icons.py) — generator deterministyczny PNG + manifestu.

## Pozycje belki i nazewnictwo

| Znaczenie (`nav_id`) | Etykieta / dostępna nazwa | Nazwa plików |
|---|---|---|
| `today` | Dzisiaj | `nav-today.png`, `nav-today@2x.png`, `nav-today@3x.png` |
| `activities` | Aktywności (rower szosowy z barankiem) | `nav-activity.png`, `nav-activity@2x.png`, `nav-activity@3x.png` |
| `pillars` | Filary | `nav-pillars.png`, `nav-pillars@2x.png`, `nav-pillars@3x.png` |
| `teams` | Organizacje | `nav-teams.png`, `nav-teams@2x.png`, `nav-teams@3x.png` |
| `account` | Konto | `nav-account.png`, `nav-account@2x.png`, `nav-account@3x.png` |
| `map` | Mapa | `nav-map.png`, `nav-map@2x.png`, `nav-map@3x.png` |

## Pomiary kontrastu (ALPINE IVORY `tokens.css`)

| Wariant / Tryb | Kontur (Wypełnienie) | Szyna | Aktywna zakładka | Przycisk Mapa |
|---|---|---|---|---|
| **A · Dzień** | `#4b3521` (`#d69d54`) | `8.38–11.05 : 1` | `4.33–9.43 : 1` | `4.81–9.74 : 1` |
| **A · Noc** | `#fff5e6` (`#d69d54`) | `12.76 : 1` (wyp. `5.78:1`) | `6.98 : 1` (wyp. `3.16:1`) | `6.98 : 1` (wyp. `3.16:1`) |
| **B · Dzień** | `#28221c` | `11.49–15.14 : 1` | `5.94–12.92 : 1` | `6.60–13.35 : 1` |
| **B · Noc** | `#fff5e6` | `12.76 : 1` | `6.98 : 1` | `6.98 : 1` |

Żaden pojedynczy ciemny kolor nie osiąga ≥ 3:1 na nocnej aktywnej zakładce `#6a4f37` (`#000` daje max `2.90:1`), stąd dedykowane warianty `day/` i `night/` pod wspólną ścieżką `icons/`.

## Rekomendacja

Rekomendowany wybór: **Wariant B (`lżejszy jednobarwny`)** — maksymalna czytelność drobnych detali (rower szosowy z barankiem, troje kolarzy w Organizacjach) przy `24 px`, najwyższy kontrast na aktywnej zakładce i Mapie (`5.94–15.14 : 1`) oraz spójna waga optyczna z typografią `Instrument Sans`.

## Wdrożenie (DS04-D08)

Zatwierdzony przez Adama jest **Wariant B** (kreska 1,5 px zamiast 2 px z DS04-D01, odstępstwo zapisane w [DS-04_DECYZJE.md](../DS-04_DECYZJE.md)). Prototypy `e5-10` i most programu używają kopii wariantu B z `docs/design/prototypes/e5-10/assets/icons/{day,night}/` (tworzy ją `scripts/generate_icons.py`; `icons_check.py` w CI pilnuje zgodności bajt w bajt i rozmiarów 24/48/72 px). Ikony pomocnicze `ui-*` (play, explore, progress, check, strzałki) są narysowane w stylu B, w tym samym katalogu i manifeście (`ui_icons`). Obrazy są ozdobne (`alt=""`, `aria-hidden`), nazwę niesie etykieta. Dowody przed/po: [evidence/DS04-D08_zrzuty.json](evidence/DS04-D08_zrzuty.json); zrzuty robi `scripts/shots.py`, scala `scripts/merge_evidence.py`.
