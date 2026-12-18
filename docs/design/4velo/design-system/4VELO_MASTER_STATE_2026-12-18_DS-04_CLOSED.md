# 4VELO · MASTER STATE · DS-04 CLOSED

18 grudnia 2026 · ALPINE IVORY FROZEN · design/423-first-run · #423 · bez nowego PR i merge

## Decyzja właściciela

**DS-04 · APPROVED / CLOSED.** Adam formalnie odebrał i zamknął DS-04 18.12.2026 na rekomendację Doradcy, na stanie checkpointu `57462a00` ([checkpoint](4VELO_DS-04_CHECKPOINT_2026-12-18.md)). Odbiór obejmuje jedno źródło ikon w prototypach `docs/design/prototypes/e5-10` (`shared/icons.js`), decyzje DS04-D01…D08 (w tym odstępstwo D08: kreska 1,5 px) i wycofanie SVG z prototypów (zero SVG, `svg_freeze_check.py --post-migration`). Nie oznacza odbioru produktu, GPS, mapy, admina, aplikacji mobilnej ani kolejnych etapów.

## Dowody

- Stan odbioru: `57462a00`. CI 4VELO DS-01: [50271631007](https://github.com/karnalooch/stunning-pancake/actions/runs/50271631007) (`14eee5a4`, success), [50265632677](https://github.com/karnalooch/stunning-pancake/actions/runs/50265632677) (`6546880e`, success, obejmuje cały stos D05/D06/D08).
- [Checkpoint DS-04](4VELO_DS-04_CHECKPOINT_2026-12-18.md): commity, decyzje D01–D08, zrzuty przed/po, podglądy, tabela CI.
- [Rejestr decyzji](DS-04_DECYZJE.md), [karta](DS-04_KARTA.md), [dowody T01](DS04-T01/README.md), [dowody T02](DS04-T02/README.md), [PNG i evidence](DS04-PNG/README.md), [zakres SVG](DS04-T02/SVG_ZAKRES.md).

## Stan etapów

- **DS-00…DS-04: CLOSED.**
- **DS-05 (układy ekranów): W TOKU.** Trwają DS05-T03 (generator wzorców zrzutów, kontrola routingu) i weryfikacja nocnego RIDE ([DS-05_DECYZJE.md](DS-05_DECYZJE.md)).
- **DS-06 i DS-07:** przygotowane do startu po zamknięciu DS-05 (można w jednej transzy, [karty](DS-04-12_KARTY_PROPOZYCJA.md)); start wymaga odrębnej decyzji Adama.
- **MIG-MOBILE-SVG:** po zamknięciu DS-05. **MIG-ADMIN-SVG:** odłożone do osobnego etapu (niższy priorytet). Czytelność ikon na telefonie: w etapach z testami na urządzeniu (DS-08/DS-09).

## Ograniczenia

- Ograniczenia DS-02/DS-03 bez zmian: L01–L14, L16–L17 ([rejestr](DS02_RAPORT_ODBIOROWY.md#rejestr-ograniczeń)); odłożone DS03-D01 → DS-06, DS03-D12 → DS-08.
- Znane: **nocne PNG belki nie są używane w RIDE** (istnieją w katalogu i manifeście); **brak pomiaru na urządzeniu** (L13: czytelność 1,5 px, słońce, TalkBack; DS-08/DS-09); guard `check_docs_freshness.py` FAIL na `main` dla `docs/pl/operations/README.md` i `docs/en/operations/README.md` (przegląd 197 dni, SLA 180), poza zakresem DS-04.
- CI nie porównuje zrzutów D08 pikselowo (dowód lokalny w evidence JSON).
- Zachowane: SOURCE VERIFICATION INCOMPLETE, GAP-05F-12, BL-06 i pozostałe bramki. Bez zmian MVP, produkcji, migracji i wdrożeń.

## Weryfikacja manifestu

Ścieżki w [manifeście](4VELO_MASTER_STATE_2026-12-18_DS-04_CLOSED.sha256) są względem `docs/design/4velo` (jak DS-03). Z tego katalogu: `sha256sum -c design-system/4VELO_MASTER_STATE_2026-12-18_DS-04_CLOSED.sha256`. Suma liczona na treści z końcami linii LF.
