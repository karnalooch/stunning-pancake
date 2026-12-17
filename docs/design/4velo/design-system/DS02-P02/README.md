# DS02-P02 · stan disabled i kontrast trybu nocnego

17 grudnia 2026 · ALPINE IVORY FROZEN · design/423-first-run · #423 · baza 4f0342f, kod 1a095a1

Status: **disabled wdrożony i sprawdzony technicznie, czeka na odbiór. Fokus nocny niezgodny z WCAG, poprawka czeka na decyzję właściciela.** Decyzja DS02-D03.

## Inwentarz stanów disabled

| Miejsce | Przed P02 | Decyzja w P02 |
|---|---|---|
| Most · `Potwierdź udział` przed zgodą (i każdy przycisk mostu z `disabled`) | Wyglądał jak aktywny | **Zmienione:** wzorzec R1-D |
| R1-D/E/F · `Potwierdź warunki` przed zgodą | Płaska kamienna twarz, przygaszony tekst, bez cienia | Bez zmian wizualnych. Przeniesione na wspólne tokeny 1:1 (wzorzec) |
| R1-B/C/D/E/F · formularz w trakcie wysyłki (`fieldset disabled`) | `opacity .8`, stan przejściowy „wysyłanie” | Bez zmian. Ekrany R1 A–D odebrane. Do rozważenia w DS-06 (stany) |
| Intro · panel testera (`Przerwij próbę`, `Sprawdź zasięg kciuka`, pole `xl`) | Bez stylu disabled | Bez zmian. Narzędzie próby, nie interfejs produktu |
| OPERATIONS · opcja listy zakresu | Natywny `option disabled` | Bez zmian |
| RIDE (dzień i noc) | Brak przycisków disabled | Nie dotyczy |

## Zmiana (kod 1a095a1)

- Tokeny SEMANTIC: `--av-disabled-face` (#e9e1d8), `--av-disabled-ink` (#5e5550), `--av-disabled-edge` (#ede6dd). Wartości wzięte z R1-D (DS00-06: ponowne użycie istniejącego wariantu).
- Most: `.athlete button:disabled` ma płaską twarz, przygaszony tekst, jasną krawędź, bez cienia, bez efektu wciśnięcia i z `cursor: default`.
- Semantyka: natywny atrybut `disabled` bez zmian. Przycisk jest poza kolejnością Tab, czytnik ekranu ogłasza go jako niedostępny, nazwa dostępna bez zmian. Bez `aria-disabled` i bez nowych tekstów (treść poza zakresem DS-02).
- Liczby: etykieta disabled 5,61:1 (czytelna, WCAG nie wymaga progu dla nieaktywnych). Odróżnienie od aktywnego: brak gradientu i cienia oraz różnica twarzy 1,59:1 względem dolnej barwy przycisku A i tekstu #5e5550 wobec #262018.
- Test funkcjonalny w `e5-program-bridge/tests/check.py`: disabled nie ma gradientu ani cienia, po zgodzie przycisk dostaje gradient, cień i inny kolor tekstu. Na CSS sprzed P02 test kończy się FAIL, po P02 PASS.

[P02-disabled-przed-po.png](P02-disabled-przed-po.png)

## Regresja

| Kontrola | Wynik |
|---|---|
| 30 zrzutów stanów (default, pressed, focus-visible, disabled; dzień i noc; RIDE, most, R1-D, wzorzec A) | 29 identycznych, zmienia się tylko `Most · Potwierdź udział · disabled` · log `states.log` niedostępny (nie zachowano w git ani CI) |
| 16 ekranów | 16/16 identyczne z P01 · log `screens-16.log` niedostępny (nie zachowano w git ani CI) |
| DS01 Chromium, 72 obrazy | 72/72 identyczne z P01 · log `ds01-72.log` niedostępny (nie zachowano w git ani CI) |
| 9 × `tests/check.py`, `shared/check.py`, `tokens_check.py`, DS01 Chromium | exit 0 · log `regressions-tail.log` niedostępny (nie zachowano w git ani CI) |
| CI: Chromium, Firefox, zoom, tokens, trzy check.py | [50096073124](https://github.com/karnalooch/stunning-pancake/actions/runs/50096073124) SUCCESS dla 1a095a1 |

## Kontrast trybu nocnego RIDE (pomiar automatyczny, [JSON](evidence/night-audit.json))

Zmierzone w stanach zapis, pauza i potwierdzenie zakończenia, dla każdego tekstu, przycisku i fokusu z klawiatury.

| Para | Wynik | Próg | Ocena |
|---|---|---|---|
| Teksty (18–19 na stan), najniższy: `Zakończ` #ffe0cc na #653224 | 8,25:1 | 4,5:1 | 🟢 |
| `Pauza` / `Wznów` #fff5e6 na #4e3825 | 10,15:1 | 4,5:1 | 🟢 |
| Etykiety `Zapis trwa` 9,09:1, `Pauza` (chip) 9,00:1, wartości 12,76:1 | ≥ 9,00:1 | 4,5:1 | 🟢 |
| Krawędź przycisku #857459 do tła | 3,33:1 (Zakończ 3,21:1) | 3:1 | 🟢 na granicy |
| Wypełnienie `Pauza` #4e3825 do tła #22272c | 1,37:1 | informacyjnie | 🟡 to powoduje wrażenie „ciemnego” przycisku. Granicę wyznacza krawędź |
| **Fokus klawiatury #073e61 do tła nocnego** | **1,34:1** | 3:1 | 🔴 niezgodne (WCAG 1.4.11, AA) |

Dzień: teksty i fokus spełniają progi (DS02-T01). Wypełnienie przycisku A do tła dziennego 1,01–1,6:1 (granicę wyznaczają cień i dolny gradient, tak jak na planszy FROZEN).

## Do decyzji właściciela · tryb nocny

[P02-noc-warianty.png](P02-noc-warianty.png), render na prawdziwym ekranie RIDE noc:

- Fokus: wariant 1 jasny błękit #8ec5ec (8,14:1 do tła, 5,92:1 do przycisku, ta sama rodzina barwy co fokus dzienny) albo wariant 2 kość słoniowa #fff5e6 (13,95:1).
- Wypełnienie Pauzy (opcjonalnie): obecne #4e3825, #5c4430 (1,67:1, tekst 8,37:1) albo #6a4f37 (2,0:1, tekst 6,98:1).
