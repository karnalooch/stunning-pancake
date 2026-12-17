# DS02-P01 · przycisk A w RIDE i moście COMPETE/COOPERATE · wdrożone

17 grudnia 2026 · ALPINE IVORY FROZEN · design/423-first-run · #423 · baza 8eb20ee, kod 74617b6

Status: **sprawdzone technicznie, czeka na odbiór właściciela.** Decyzje DS02-D01 (wariant A) i DS02-D02 (kolejność T03 → P01). Propozycja z [DS02-T02](../DS02-T02/proposal-button-A/README.md) przeniesiona na tokeny T03.

## Co się zmieniło

| Miejsce | Zmiana | Bez zmian |
|---|---|---|
| RIDE dzień: Pauza, Wznów, Zakończ (zapis i pauza) | Twarz `--av-btn-a-face` i cień `--av-btn-a-shadow` przycisku A | Kształt i krawędź kafla RIDE (promień 18 px, krawędź 1 px, tak jak na pokazanym wcześniej podglądzie). Zakończ zachowuje własny terakotowy gradient. Pressed i focus-visible jak dotąd |
| RIDE noc | Nic, zrzuty identyczne | Cały wygląd nocny |
| Most COMPETE/COOPERATE, przyciski `primary` (Mój wynik, Zasady programu, Potwierdź udział i inne) | Twarz, cień, krawędź 2 px i kształt pigułki przycisku A. Nowy stan pressed z R1 (`filter: brightness(.91)`). Wcześniej most nie miał stanu pressed | Focus-visible (obrys 3 px #073e61), rozmiary, przyciski drugorzędne i linki |
| Tokeny | Usunięte nieużywane `--av-ride-action-face` i `--av-bridge-btn-primary-face` | Pozostałe wartości |

## Zrzuty przed i po (Chromium, 390 px, skala 2)

- [P01-RIDE-stany.png](P01-RIDE-stany.png): wzorzec A z Dzisiaj, Pauza, Zakończ, Wznów, noc. Stany default, pressed i focus-visible.
- [P01-most-stany.png](P01-most-stany.png): Mój wynik (COMPETE), Zasady programu (COOPERATE), Potwierdź udział (disabled, default, pressed, focus-visible).
- Kontrola stanów w skrypcie: pressed potwierdzony `:active`, focus-visible osiągnięty klawiszem Tab i potwierdzony `:focus-visible`, disabled potwierdzony. log `states.log` niedostępny (nie zachowano w git ani CI), [skrypt](scripts/states.py)

## Regresja

| Kontrola | Wynik |
|---|---|
| 16 ekranów, pełne strony | 12 identycznych. Różnice tylko w rzędzie przycisków: ride-active, ride-pause, bridge-compete, bridge-coop · log `screens-16.log` niedostępny (nie zachowano w git ani CI) |
| 25 zrzutów stanów | Wzorzec A z Dzisiaj i RIDE noc identyczne. Pozostałe różnią się zgodnie z zakresem |
| Harness DS01 Chromium | 36/36 obrazów znormalizowanych (sama nawigacja) identycznych. 11 obrazów naturalnych mostu przy 200% różni się przesunięciem subpikselowym, bo przycisk z krawędzią 2 px jest o 2 px wyższy (jeden obraz o 1 px wyższy). Nawigacja bez zmian · log `ds01-72.log` niedostępny (nie zachowano w git ani CI) |
| 9 × `tests/check.py`, `shared/check.py`, `tokens_check.py`, DS01 Chromium | exit 0 · log `regressions-tail.log` niedostępny (nie zachowano w git ani CI) |
| CI: Chromium, Firefox, zoom, tokens, trzy check.py | [50090196040](https://github.com/karnalooch/stunning-pancake/actions/runs/50090196040) SUCCESS dla 74617b6 |

## Do decyzji właściciela (bez zmian w P01)

- **Disabled w moście** wygląda jak default, przed i po zmianie (kursor i brak reakcji to jedyne różnice). To luka istniejąca wcześniej, poza zakresem P01. Propozycja: osobny stan disabled w DS-03 (przyciski i kontrolki).
- **Kształt w RIDE** został przy kaflu (18 px). Pełna pigułka A w RIDE byłaby osobną zmianą wizualną.
