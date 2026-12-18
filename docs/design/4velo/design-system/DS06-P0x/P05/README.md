# DS06-P05 (A) · brak uprawnień: wyjaśnienie po co + ścieżka dalej, nie wygląda jak awaria

18 grudnia 2026 · #423 · zatwierdzone przez Adama na rekomendację Doradcy · [rejestr](../../DS-06-07_DECYZJE.md)

Status: **wdrożone poza RIDE i sprawdzone technicznie; stan lokalizacji w RIDE tylko zaprojektowany (niewdrożony, wymaga osobnej zgody). Bez odbioru wizualnego, bez pomiaru na urządzeniu.**

## Zmiana (wdrożona)

- OPERATIONS, odmowa „Brak dostępu” (`role=alert` od T02): dodane wyjaśnienie („Publikacja zmienia program widoczny dla innych, dlatego wymaga aktualnego uprawnienia organizatora. To nie jest awaria. Nic nie zostało zmienione.”) i przycisk „Wybierz inny zakres” (fokus na wyborze organizacji). Wcześniej ślepy zaułek.
- Most programu bez uprawnień (`przyklad=brak-prawa`, utrata prawa w trakcie): komunikat `role=alert` z przyczyną („To nie jest awaria. Nic nie zostało zgłoszone ani zmienione.”) i przycisk „Wróć do widoku organizatora”. Etykieta „Brak dostępnych programów” bez zmian (testy mostu).
- „Otwórz ustawienia” dotyczy uprawnień systemowych (lokalizacja); żaden ekran poza RIDE ich nie wymaga, więc przycisku tam nie ma.

## Zaprojektowane, niewdrożone: brak uprawnień do lokalizacji (RIDE)

Zasady (DS06-P05 A, do wdrożenia po osobnej zgodzie Adama i pomiarze na urządzeniu w DS-09): tytuł „Lokalizacja jest wyłączona”; wyjaśnienie po co („Potrzebujemy jej, żeby liczyć dystans i prędkość. Zapis jazdy działa też bez lokalizacji, ale bez dystansu.”); akcje: „Otwórz ustawienia” (główna), „Jedź bez lokalizacji” (ścieżka bez zgody: czas i tętno, jak dziś przy `pomiar=brak`), nigdy modal blokujący jazdę; komunikat `role=alert` + tekst + ramka (nie sam kolor ani sama ikona); zapis jazdy nietknięty. Dziś RIDE pokazuje tylko „Brak sygnału GPS” (inny przypadek: sygnał, nie zgoda).

## Zrzuty przed/po ([evidence-ds06-p05.json](evidence-ds06-p05.json))

56 zrzutów: **8 zmienionych, wszystkie DS06-P05** (`ops-denied`, `bridge-denied` × 4 konfiguracje), 48 identycznych (RIDE dzień/noc, pusty, ładowanie, błąd), niespodziewane 0. Montaże `ds06-p05-*.png`. Testy `e5-program-bridge` i `e5-operations` PASS lokalnie.
