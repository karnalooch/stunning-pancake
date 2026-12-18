# DS08-T01 · spis dostępności prototypów (baza przed zmianami)

18 grudnia 2026 · design/423-first-run · #423

Status: **wykonane (pomiar bez zmian w prototypach); bez odbioru wizualnego i bez pomiaru na urządzeniu.** Zakres: [karta DS-08](../DS-08_KARTA.md), zadanie DS08-T01.

## Narzędzie i wynik

- [scripts/a11y_inventory.py](scripts/a11y_inventory.py) (Playwright 1.62.0, Chromium, axe-core 4.14.1, zegar zatrzymany, `reduce`): 14 scen z [state_shots.py](../DS06-T02/scripts/state_shots.py) × 2 konfiguracje (390 px; 320 px z tekstem 200 %) = **28 par** oraz 11 stron startowych (390 px). Dla każdej: axe, lista elementów interaktywnych (rola, nazwa, cel dotyku), kolejność Tab, pierścień fokusu (styl, grubość, odstęp, kolor, kontrast z pikseli), przewijanie poziome przy 200 %.
- Wynik bazy, wygenerowany na HEAD `0eeef4ac` przed jakąkolwiek zmianą prototypów: [a11y-inventory-base.json](a11y-inventory-base.json). Piksele zależą od platformy (Windows, Chromium); wynik jest bazą porównawczą, nie wzorcem CI.

| Obszar | Wynik bazy | Uwagi |
|---|---|---|
| axe, 28 par scen | **8 par z naruszeniami**: `region` (6: `.switcher` w moście, 3 sceny × 2) i `definition-list` (2: `dl` w RIDE noc) | zgodne z DS06-T02; naprawa w DS08-T02 |
| axe, 11 stron startowych | 1 strona z naruszeniem: `region` (`.switcher`, most) | ta sama przyczyna co wyżej |
| Nazwy i role | 0 elementów bez nazwy (przybliżenie: aria-label/labelledby/label/alt/tekst/title) | |
| Kolejność Tab | 154 przystanki, 0 pułapek, 0 elementów włączonych poza kolejnością | `fieldset[aria-busy]` wyłącza pola, więc nie liczą się |
| Cel dotyku | 0 elementów poniżej 44 px (większe z pola i etykiety); jeden `summary` 47,2 px poniżej 48 px (strona startowa) | pole wyboru ma 22,4 px, cel to etykieta ≥ 48 px |
| Zoom 200 % (320 px) | 0 przewinięć poziomych; kontrolę układu robi `layout_check.py` w CI | |
| Pierścień fokusu | 23 przystanki inne niż wspólny 3 px / odstęp 2 px; 8 z kontrastem z pikseli < 3:1 | pole wyboru, `select`, `summary` na stronie startowej i w RIDE (domyślny pierścień przeglądarki, kontrast 1,0–1,2), pasek nawigacji (3 px, odstęp −3 px, do wewnątrz) |

Wniosek: poza pierścieniem fokusu i 8 naruszeniami axe nie ma zgłoszeń. Pierścień wspólny (DS08-P01) i naprawy semantyki (DS08-T02) są w osobnych commitach z zrzutami przed/po. Wynik nie jest deklaracją zgodności WCAG ani pomiarem na urządzeniu (TalkBack, rękawiczki, zoom systemowy: [DS08-DEV](../DS08-DEV/PROTOKOL.md)).
