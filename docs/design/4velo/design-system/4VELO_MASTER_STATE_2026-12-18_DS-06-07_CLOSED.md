# 4VELO · MASTER STATE · DS-06 + DS-07 CLOSED

18 grudnia 2026 · ALPINE IVORY FROZEN · design/423-first-run · #423 · bez nowego PR i merge

## Decyzja właściciela

**DS-06 i DS-07 · APPROVED / CLOSED** (odebrane przez Adama na rekomendację Doradcy, 2026-12-18), z ograniczeniami poniżej. Stan kodu i dowodów: `5a7bac75`; kolejne `d6e8a2a7` i `f2d3a8b9` to dokumentacja i dowody axe ([checkpoint](4VELO_DS-06-07_CHECKPOINT_2026-12-18.md)). Odbiór obejmuje jednolite stany (pusty, ładowanie, błąd, brak uprawnień, wyłączony; L08, DS03-D01), decyzje DS06-P01…P05 i DS07-P06…P07 (A, A, B, A, A, A, A), ruch (≤ 200 ms, `ease-out`, RIDE statyczny) i zapis zasad haptyki. Nie oznacza odbioru produktu, GPS, mapy, admina, aplikacji mobilnej ani kolejnych etapów.

## Dowody

- CI 4VELO DS-01 na dokładnym SHA `5a7bac75`: [50294922469](https://github.com/karnalooch/stunning-pancake/actions/runs/50294922469), success.
- [Checkpoint DS-06/07](4VELO_DS-06-07_CHECKPOINT_2026-12-18.md): zadania i commity, decyzje, zrzuty, ograniczenia.
- [Rejestr decyzji](DS-06-07_DECYZJE.md), [karta](DS-06-07_KARTA.md), [DS06-T01](DS06-T01/README.md), [DS06-T02](DS06-T02/README.md) (axe), [DS06-P0x](DS06-P0x/P01/README.md), [DS07-T01](DS07-T01/README.md).

## Stan etapów

- **DS-00…DS-07: CLOSED.**
- **NASTĘPNY ETAP: DS-08** (dostępność i ergonomia): [DS-08_KARTA.md](DS-08_KARTA.md), **PRZYGOTOWANE, NIEROZPOCZĘTE**; start wymaga odrębnej decyzji Adama po paczce DS08-P01…P04.
- **Poza etapami DS (stan w chwili zapisu):** [PR #426](https://github.com/karnalooch/stunning-pancake/pull/426) (Draft, Expo + docs operations + ikony PNG paska zakładek, **niescalony**, z manifestami: nie auto-merge); poprawka backendu **w toku** (poza tym zadaniem, bez statusu w tym dokumencie).
- MIG-MOBILE-SVG i MIG-ADMIN-SVG: wg [DS-04-12_KARTY_PROPOZYCJA.md](DS-04-12_KARTY_PROPOZYCJA.md); MIG-MOBILE-SVG częściowo w PR #426, nadal wymaga merge i zgody.

## Ograniczenia

- **Brak lokalizacji w RIDE → DS-09:** stan zaprojektowany, niewdrożony ([DS06-P05](DS06-P0x/P05/README.md)).
- **8 istniejących problemów axe → DS-08:** `region` w widokach mostu (6 par scen z 3 scen × 2 konfiguracje), `definition-list` w RIDE noc (2 pary); 0 nowych, 0 naprawionych w DS-06/07.
- **Wyjątek R1-C:** bez „Spróbuj ponownie”, bo test wymaga dokładnego tekstu; docelowo poprawić test (DS-08).
- **Brak pomiaru na urządzeniu:** ruch i haptyka na telefonie (DS-08/DS-09); haptyka tylko jako zasady; L13 otwarte.
- Odbiór na rekomendację Doradcy, bez osobnego przeglądu wizualnego każdego zrzutu.
- Ograniczenia DS-02/DS-03/DS-05 bez zmian poza L08 (zamknięte); **L11 otwarte**, DS05-D02 (kolumna 480 px) niewdrożone.
- Guard `check_docs_freshness.py`: FAIL dla `docs/pl/operations/README.md` i `docs/en/operations/README.md` (przegląd 197 dni, SLA 180) na tej gałęzi; poprawka jest w PR #426, poza zakresem DS-06/07. Guardy links, i18n i structure: PASS (2026-12-18, wynik w raporcie zadania).
- Zachowane: SOURCE VERIFICATION INCOMPLETE, GAP-05F-12, BL-06 i pozostałe bramki. Bez zmian MVP, produkcji, migracji i wdrożeń.

## Weryfikacja manifestu

Ścieżki w [manifeście](4VELO_MASTER_STATE_2026-12-18_DS-06-07_CLOSED.sha256) są względem `docs/design/4velo` (jak DS-03…DS-05). Z tego katalogu: `sha256sum -c design-system/4VELO_MASTER_STATE_2026-12-18_DS-06-07_CLOSED.sha256`. Suma liczona na treści z końcami linii LF.
