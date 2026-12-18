# DS03-T02 · refaktor komponentów 1:1

Status: **WYKONANE** (2026-12-18). Commit: „DS03-T02 shared component sheet” (SHA w raporcie). Refaktor nie zmienia wyglądu: każdy zrzut i każdy computed style są identyczne z stanem sprzed zmiany (`28c04841`).

## Co zrobiono

- Nowy wspólny arkusz [components.css](../../../prototypes/e5-10/shared/components.css): reguły komponentów aplikacji i OPERATIONS (przyciski, pola, checkbox, disclosure, kafel, filary, chipy, komunikaty, stany disabled).
- Zakres profilu przez `<html data-av=...>` i `:where()`, więc specyficzność selektorów nie wzrosła.
- Nowe tokeny COMPONENT w `tokens.css` (pola, checkbox, chip, kafel, disabled, promień kompaktowy). Wartości przez `var()`, bez surowych hexów.
- Usunięte duplikaty definicji z r1/style.css, r1-f/today.css, r1-b/registration.css, r1-c/access.css, r1-d/conditions.css, activity.css, ride.css, bridge.css, ops.css, first.css oraz z markupu JS/HTML (klasy `av-*`).
- Nowa kontrola CI [components_check.py](../../../prototypes/e5-10/shared/components_check.py): „brak lokalnych definicji komponentów” z allowlistą; krok `check components` w `4velo-ds01.yml`.
- Znalezisko: martwy kod w przyciskach RIDE (deklaracje border/radius nadpisywane przez `.tile`), usunięty bez skutku wizualnego.

## Dowód 1:1

Harness: [capture.py](scripts/capture.py) (Playwright 1.62.0, Chromium, sztuczny zegar, deterministyczne flagi rastra), stan przed vs po w osobnych worktree.

| Pomiar | Wynik |
|---|---|
| Zrzuty pikseli (dzień/noc, wąski/szeroki, zoom 200 %, stany hover/active/focus/disabled/invalid) | 7285 porównanych, 7283 identyczne w pierwszym przebiegu |
| 2 różnice | artefakty harnessu (przerwane żądanie arkusza, timing `:active`); po poprawce harnessu ponowny przebieg `bridge` 603/603 i `r1d` 438/438 identycznych, różnic 0 |
| Computed style | 405 stanów, 10794 elementów, różnic 0 |
| Intro | część stanów niestabilna pod obciążeniem w obu wersjach jednakowo; intro nie było zmieniane w T02 poza przeniesieniem reguł |

Hash stanu T02: `tokens.css` SHA-256 `05d6772ee14ae2998674b57c0af9b054daa8694c2d52ca963018e88fa9b5fe8a`, `components.css` `51aeee8c0a5d1e7100d0c95b9d91ae622e50164b2eb73abce0650d345ba014a1`. Manifest tokenów DS-03 zostanie zapisany po decyzjach P0x (`DS-03_TOKENS.sha256`); `DS-02_TOKENS.sha256` nie jest zmieniany.

## Rejestr odstępstw

| ID | Odstępstwo | Powód / dalszy los |
|---|---|---|
| E-01 | intro i panel testera zostają z lokalnymi regułami | poza katalogiem komponentów aplikacji; allowlista kontroli |
| E-02 | zakres profilu przez `data-av` | konieczny, by zachować specyficzność 1:1 |
| E-03 | `#registration button:disabled` z id | zachowane 1:1; temat P01 → DS-06 |
| E-04 | warianty zachowane 1:1: paddingi pól, select OPS (P06), komunikaty (P11), marginesy checkboxa | decyzje P0x/zapisy, nie T02 |
| E-05 | pozostałe duplikaty typografii/układu bridge.css vs ops.css | nie są komponentami z katalogu; do DS-04+ |
| E-06 | `navigation.css` i powłoka nietknięte (focus offset −3 px) | zakaz zmian nawigacji |
| E-07 | progress, `.board`, `.ride-grid`, `.scene` poza katalogiem | układ, nie komponenty |
| E-08 | zakres kontroli: selektory komponentów z katalogu T01 | rozszerzenie wymaga decyzji |
| E-09 | porównanie ignoruje natywne właściwości niewyrenderowanego checkboxa | brak wpływu na piksele (zrzuty identyczne) |

## Czego nie zrobiono

- Decyzje wizualne P0x (osobne commity, patrz [DS-03_DECYZJE.md](../DS-03_DECYZJE.md)).
- L15 pozostaje otwarte; MASTER STATE bez zmian.

## Weryfikacja dokumentacji

SSOT: `docs/design/4velo/design-system/` (karta DS-03, katalog T01). Karta i katalog zaktualizowane w `28c04841`; ten raport zamyka T02. Guardy dokumentacji uruchomione przed pushem (wynik w raporcie końcowym).
