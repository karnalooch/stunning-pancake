# DS-06 + DS-07 · rejestr decyzji DS06-P01…P05 i DS07-P06…P07

18 grudnia 2026 · design/423-first-run · #423

Decyzja Adama z 2026-12-18: zatwierdza paczkę z [karty DS-06+DS-07](DS-06-07_KARTA.md), sekcja 7, **na rekomendację Doradcy** (A, A, B, A, A, A, A) i wydaje zgodę na start etapu. Zgoda nie obejmuje MASTER STATE, PR, merge, wdrożeń ani kolejnych etapów. Stany w RIDE (błąd GPS, brak uprawnień) pozostają poza zakresem bez osobnej zgody.

| ID | Wariant | Decyzja | Status | Data | Adnotacja |
|---|---|---|---|---|---|
| DS06-P01 | A | Wyłączony przycisk (DS03-D01): jeden wspólny wygląd „płaski kamień” z tekstem powodu lub informacją o wysyłce. | wdrożone (zrzuty: DS06-P0x/P01), bez odbioru wizualnego | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS06-P02 | A | Stan pusty: krótki tekst + jedna akcja, bez ilustracji i bez ikony. | wdrożone (dowody: DS06-P0x/P02), bez odbioru wizualnego | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS06-P03 | B | Stan ładowania: animowany wskaźnik (CSS, bez SVG), statyczny przy `prefers-reduced-motion: reduce`, tekst w `role=status`. | wdrożone (dowody: DS06-P0x/P03), bez odbioru wizualnego | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS06-P04 | A | Błąd: komunikat z przyczyną w prostym języku i przycisk „Spróbuj ponownie”, kolor + tekst + ramka. | wdrożone (dowody: DS06-P0x/P04), bez odbioru wizualnego | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS06-P05 | A | Brak uprawnień: wyjaśnienie po co + przejście do ustawień + ścieżka bez zgody, gdzie to możliwe. W RIDE: stan zaprojektowany, wdrożenie po osobnej zgodzie. | wdrożone (dowody: DS06-P0x/P05), bez odbioru wizualnego | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS07-P06 | A | Ruch: tylko krótkie przejścia (≤ 200 ms), `ease-out`, wyłączane przy `reduce`; RIDE statyczny. | wdrożone (DS07-T01), bez odbioru wizualnego | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS07-P07 | A | Haptyka: tylko zapis zasad (potwierdzenie i błąd krytyczny, wyłączana ustawieniem), bez wdrożenia w prototypach. **Brak pomiaru na urządzeniu.** | zapisane (zasady, DS07-T01); bez wdrożenia w prototypach, brak pomiaru na urządzeniu | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |

Powiązanie: DS03-D01 ([DS-03_DECYZJE.md](DS-03_DECYZJE.md)) jest wdrażane przez DS06-P01. Wynik i zrzuty przed/po: katalogi `DS06-*` i `DS07-*` oraz kolumna „Status” tej tabeli, aktualizowana po każdym commicie decyzji.
