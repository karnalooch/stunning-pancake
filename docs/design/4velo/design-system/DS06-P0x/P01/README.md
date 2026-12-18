# DS06-P01 (A) · jeden wygląd wyłączonego przycisku („płaski kamień”), wdrożenie DS03-D01

18 grudnia 2026 · #423 · zatwierdzone przez Adama na rekomendację Doradcy · [rejestr](../../DS-06-07_DECYZJE.md)

Status: **wdrożone i sprawdzone technicznie; bez odbioru wizualnego, bez pomiaru na urządzeniu.**

## Zmiana

- `components.css` (jedna zmiana w kolejce, właściciel DS-06/07): `#registration button:disabled` ma wygląd kamienia (`--av-disabled-face/-ink/-edge`, bez cienia, pełna nieprzezroczystość). Dawniej: przezroczystość 0,8 na twarzy przycisku (wysyłka w logowaniu i rejestracji). Warunki i most miały już kamień; reguła jest jedna. Suma `DS-03_TOKENS.sha256` odnowiona (tylko `components.css`, `tokens.css` bez zmian).
- Powód tekstem (`.av-reason`, spacing w `states.css`, wygląd w `components.css`): „Zaznacz akceptację, aby potwierdzić.” pod polem warunków i „Zaznacz zgodę, aby potwierdzić udział.” w moście; znika po zaznaczeniu (slot zachowuje wysokość), przycisk ma `aria-describedby`. Informację o wysyłce niesie linia `status` („Sprawdzam…”), bez zmian.
- Noc: istnieje tylko w RIDE, a RIDE nie ma wyłączonych przycisków (kontrola: sceny RIDE identyczne).

## Zrzuty przed/po ([evidence-ds06-p01.json](evidence-ds06-p01.json))

52 zrzuty (13 scen × 320, 390, 390 z tekstem 200 %, 1280; `reduce`): **20 zmienionych, wszystkie DS06-P01**: `cond-required`, `cond-pending`, `login-pending`, `reg-pending`, `bridge-join-disabled` × 4 konfiguracje; **32 identyczne** (błędy, pusty, brak uprawnień, RIDE dzień i noc); niespodziewane 0. Montaże przed | po: `ds06-p01-*.png` (320, 390 tekst 200 %, 1280).

Odtworzenie: `state_shots.py` na bazie `4b66ce67` i na zmianie, potem `shots_compare.py ... --decision DS06-P01 --expect ...` ([DS06-T02/scripts](../../DS06-T02/scripts)). Wzorce CI (DS05-T03) odnawiane po zebraniu wszystkich decyzji z artefaktu CI.
