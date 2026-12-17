# DS02-T03 · tokeny typografii, odstępów i promieni 1:1

17 grudnia 2026 · ALPINE IVORY FROZEN · design/423-first-run · #423 · baza 9313a59, kod 25797f0

Status: **sprawdzone technicznie, bez zmian wizualnych.** Decyzja DS02-D02. Wartości bez łączenia i zaokrągleń.

## Wynik

- Zakres: 11 arkuszy prototypów oraz blok `<style>` w `e5-10/index.html` (intro). W tym bloku stokenizowano też 23 kolory, których brakowało w T02.
- BASE razem 306: kolory, 2 rodziny fontu (`IS,sans-serif` i `IS`), 47 rozmiarów fontu, 9 interlinii, 8 rozstawów liter, 54 odstępy (margin, padding, gap w rem/px/em), 21 promieni. Nazwa tokenu zawiera dokładną wartość, np. `--av-space-p75rem`.
- SEMANTIC +5 (razem 28): `--av-font-ui`, `--av-font-ui-short`, `--av-tracking-display`, `--av-leading-body`, `--av-leading-body-ops`.
- COMPONENT +4 (razem 23): `--av-btn-a-radius`, `--av-nav-label-size`, `--av-ride-speed-size`, `--av-ride-metric-size`.
- Poza tokenami zostały celowo: wartości względne układu (`%`, `cqw`, `cqh`, `svh`, `auto`, `0`), szerokości i wysokości, warunki `@media` i `@container` (CSS nie dopuszcza w nich `var()`), deklaracje `@font-face` oraz 3 kolory w JS.

## Dowody 1:1

| Kontrola | Wynik |
|---|---|
| Rozwinięcie wszystkich `var(--av-*)` względem 9313a59 (11 arkuszy + intro) | 12/12 identyczne · log `expand_check.log` niedostępny (nie zachowano w git ani CI) |
| Zrzuty 16 stanów, Chromium, przed (9313a59) i po | 16/16 identyczne pikselowo · log `screens-16.log` niedostępny (nie zachowano w git ani CI) |
| Harness DS01 Chromium, 72 obrazy (320–844 px, tekst 100/200%) | 72/72 identyczne · log `ds01-72.log` niedostępny (nie zachowano w git ani CI) |
| `tokens_check.py`: warstwy, brak surowego hex, rozmiaru, odstępu, promienia i rodziny fontu poza tokens.css | PASS · test negatywny (`padding:7px`) FAIL zgodnie z oczekiwaniem |
| 9 × `tests/check.py`, `shared/check.py`, DS01 Chromium | exit 0 · log `regressions-tail.log` niedostępny (nie zachowano w git ani CI) |
| CI: Chromium, Firefox, zoom, tokens, trzy check.py | [50087874630](https://github.com/karnalooch/stunning-pancake/actions/runs/50087874630) SUCCESS dla 25797f0 |
| `e5-10/r1/tests/check.py` | NOT RUN (zaszyta ścieżka `/usr/bin/chromium`, poza CI) |
