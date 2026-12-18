# DS06-P04 (A) · błąd: przyczyna prostym językiem + „Spróbuj ponownie”, kolor + tekst + ramka

18 grudnia 2026 · #423 · zatwierdzone przez Adama na rekomendację Doradcy · [rejestr](../../DS-06-07_DECYZJE.md)

Status: **wdrożone i sprawdzone technicznie; bez odbioru wizualnego.**

## Zmiana

- Błąd logowania (odmowa, brak połączenia, niepotwierdzony profil; R1 D–F): komunikat `role=status` dostaje `data-state="error"` (ramka w kolorze błędu `--av-error`, lewa krawędź grubsza; przyczyna zostaje tekstem) i przycisk **„Spróbuj ponownie”** w miejscu błędu. Przycisk zamyka komunikat i ustawia fokus w polu hasła (hasło jest czyszczone po każdym błędzie, bez zmiany tej zasady bezpieczeństwa).
- R1 C (starszy wariant) bez zmiany: jego test wymaga dokładnego tekstu komunikatu; pozostałe stany błędu (zapis niepotwierdzony, konflikt wersji, rejestracja) mają już akcję odzyskania (patrz [DS06-T01](../../DS06-T01/README.md)).
- Bez paska na górze i bez okna modalnego. RIDE bez zmian (stany w RIDE po osobnej zgodzie).

## Zrzuty przed/po ([evidence-ds06-p04.json](evidence-ds06-p04.json))

52 zrzuty: **8 zmienionych, wszystkie DS06-P04** (`login-error-brak`, `login-error-odmowa` × 4 konfiguracje), 44 identyczne (RIDE dzień/noc, w tym stan błędu startu RIDE, pusty, brak uprawnień, ładowanie), niespodziewane 0. Montaże `ds06-p04-*.png`. Kontrola CI `states_check.py`: stan błędu ma jeden komunikat w ramce z jednym przyciskiem „Spróbuj ponownie”.
