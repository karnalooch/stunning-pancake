# DS07-T01 · ruch (DS07-P06 A) i zasady haptyki (DS07-P07 A)

18 grudnia 2026 · design/423-first-run · #423 · zatwierdzone przez Adama na rekomendację Doradcy · [rejestr](../DS-06-07_DECYZJE.md)

Status: **wdrożone i sprawdzone technicznie; bez odbioru wizualnego, bez pomiaru na urządzeniu.** Haptyka: **tylko zapis zasad**, bez wdrożenia w prototypach.

## Ruch: zasady i wdrożenie

| Reguła | Wdrożenie |
|---|---|
| Tylko krótkie przejścia, **≤ 200 ms**, `ease-out` | `shared/motion.css`: tokeny `--av-motion-fast` 120 ms, `--av-motion-base` 200 ms, `--av-motion-ease` ease-out |
| Jedno przejście interakcji | przyciski: `transition: filter 120 ms ease-out` (informacja zwrotna przy naciśnięciu), tylko przy `prefers-reduced-motion: no-preference` |
| Animacja wejścia ekranu intro | `first.css`: `appear` z 240 ms na `var(--av-motion-base)` (200 ms), bez zmiany krzywej i zakresu (`opacity .55 → 1`) |
| Jedyny ruch zapętlony | pierścień ładowania (DS06-P03 B), `states.css`; dozwolony dla postępu |
| `prefers-reduced-motion: reduce` | `states.css`: brak animacji, przejść i płynnego przewijania (reguła globalna); pierścień statyczny |
| **RIDE zawsze statyczny** (DS-07E-02) | `.ride-shell button`, `.ride-review button`: `transition: none`; pierścień w RIDE `animation: none`; ikony RIDE statyczne (DS04-D06) |

Zrzuty są deterministyczne (`reduce`): **56 stanów, 56 identycznych przed i po** ([evidence-ds07-p06.json](evidence-ds07-p06.json)); ruch nie jest widoczny na zrzutach statycznych, więc zmiany ruchu nie mają zrzutów „zmienionych”. Pomiar w przeglądarce (computed style, [motion-probe.json](motion-probe.json), [motion_probe.py](scripts/motion_probe.py)): `reduce`: czas przejścia 0 s, brak animacji (intro i pierścień `none`); `no-preference`: przyciski 0,12 s, intro `appear` 0,2 s, pierścień `av-spin` 0,9 s; RIDE przygotowanie i jazda w nocy: 0 s i brak animacji w obu trybach.

Kontrole CI: `motion_check.py` (krok `motion`; statyczna: tokeny ≤ 200 ms i `ease-out`, każda deklaracja `transition`/`animation` ≤ 200 ms albo token, jedyny zapętlony `av-spin`, lista `@keyframes`, przełącznik `reduce`, `states.css` i `motion.css` na każdej stronie, brak `navigator.vibrate` w ekranach roboczych, brak ruchu w `ride.css`) oraz `states_check.py` (`reduce`: brak ruchu; RIDE statyczny także przy `no-preference`; pierścień animuje się przy `no-preference`). Na kopii z naruszeniami (animacja 240 ms, przejście 300 ms, `vibrate` w ekranie) `motion_check.py` zgłasza 3 naruszenia.

## Haptyka: zapis zasad (bez wdrożenia, DS07-P07 A)

Stan prototypów: haptyka istnieje tylko na stronie demonstracyjnej intro (`demo.js`, `first.js`; test wibracji z przełącznikiem). Ekrany robocze jej nie mają i mają jej nie dostać do czasu aplikacji.

| Zdarzenie | Haptyka |
|---|---|
| Potwierdzenie ważnej czynności (zapis jazdy zakończony, konto potwierdzone) | **krótki impuls** (do ok. 30 ms) |
| Błąd krytyczny (utrata zapisu, nieudane potwierdzenie startu jazdy) | **dwa krótkie impulsy** |
| Dotknięcie przycisku, przewijanie, zmiana zakładki, ładowanie, komunikaty informacyjne i wszystko w trakcie jazdy poza potwierdzeniem zakończenia | **nigdy** |
| Ustawienie | wyłączana w ustawieniach aplikacji; domyślnie zgodnie z ustawieniem systemu; brak haptyki nigdy nie zmienia komunikatu (tekst i `role` niosą sens, nie wibracja) |
| Jazda (RIDE) | tylko potwierdzenie zakończenia i błąd krytyczny; żadnych impulsów podczas pomiaru |

Zakres: zasady dla aplikacji (DS-08/DS-09). **Brak pomiaru na urządzeniu**: odczucie, siła i energia niezweryfikowane (prototyp w przeglądarce nie może tego ocenić); nie deklarować zgodności.
