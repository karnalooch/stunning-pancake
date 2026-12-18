# DS06-P03 (B) · stan ładowania: animowany wskaźnik, statyczny przy ograniczeniu ruchu

18 grudnia 2026 · #423 · zatwierdzone przez Adama na rekomendację Doradcy · [rejestr](../../DS-06-07_DECYZJE.md)

Status: **wdrożone i sprawdzone technicznie; bez odbioru wizualnego, bez pomiaru na urządzeniu.**

## Zmiana

- Linia `role=status` w trakcie wysyłki dostaje `data-state="loading"` i pierścień przed tekstem (logowanie „Sprawdzam w symulacji…”, rejestracja „Sprawdzam dane w próbie…”, warunki „Sprawdzam potwierdzenie w symulacji…”). Istniejące teksty zostają (są dokładniejsze niż „Ładuję…”; sens niesie tekst, pierścień jest ozdobą). Zdejmowanie: po wyniku (błąd logowania, wynik rejestracji) lub przez przerysowanie ekranu.
- Wygląd pierścienia w `components.css` (CSS, **zero SVG**, kolor `--av-label`), ruch w `states.css` (`av-spin` .9 s, liniowo). Jedyny zapętlony ruch w prototypach, dozwolony dla postępu. Przy `prefers-reduced-motion: reduce` pierścień jest statyczny (reguła globalna); w RIDE zawsze statyczny.
- Szkielet (wariant C) nie wdrażany.

## Zrzuty przed/po ([evidence-ds06-p03.json](evidence-ds06-p03.json))

Zrzuty z `reduce` (deterministyczne, pierścień statyczny): 52 zrzuty, **12 zmienionych, wszystkie DS06-P03** (`cond-pending`, `login-pending`, `reg-pending` × 4 konfiguracje), 40 identycznych (RIDE dzień i noc, błędy, pusty), niespodziewane 0. Montaże `ds06-p03-*.png`.

Kontrola CI `states_check.py`: przy `no-preference` pierścień animuje się (≥ 1 animacja), przy `reduce` brak ruchu, RIDE statyczny w obu trybach.
