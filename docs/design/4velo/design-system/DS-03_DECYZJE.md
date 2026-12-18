# DS-03 · rejestr decyzji wyglądu DS03-D01…D12

18 grudnia 2026 · design/423-first-run · #423

Decyzja Adama z 2026-12-18: „Zatwierdzam rekomendacje Doradcy P01–P12, z wyjątkiem P08, które wymaga porównania wizualnego”. P08 Adam zatwierdził następnie w wariancie A na rekomendację Doradcy (DS03-D08). Źródło wariantów: [DS03-T01](DS03-T01/README.md#rozbieżności-wizualne-do-decyzji-adama-p01p12) i [plansza](DS03-T01/p0x-warianty.png). Każda pozycja poniżej: jedno zdanie, data, adnotacja „zatwierdzone przez Adama na rekomendację Doradcy”. Status: **wdrożone** (osobny commit, zrzuty przed/po, CI), **zapis** (tylko katalog i rejestr, bez zmiany wyglądu), **odłożone** (do etapu) albo **bez decyzji**.

| ID | Z | Decyzja | Status | Data | Adnotacja |
|---|---|---|---|---|---|
| DS03-D01 | P01 A | Jeden wspólny wygląd wyłączonego przycisku (płaski kamień) z zachowaniem informacji o wysyłce; wdrożenie w DS-06. | odłożone → DS-06 | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS03-D02 | P02 A | Pole dotyku ma minimum 48 px wszędzie, także w OPERATIONS i moście organizatora. | wdrożone | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS03-D03 | P03 A | Przyciski mają promień 48 px w aplikacji osobistej oraz 16 px w RIDE i OPERATIONS (16 px to `1rem`, czyli bazowy rozmiar tekstu, i skaluje się z nim: 16 px przy tekście 100 %, 32 px przy 200 %; to zamierzone zachowanie dostępne, bez zmiany CSS); 18 px nie przechodzi na karty, RIDE zostaje prostokątny (DS02-D03). | wdrożone | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS03-D04 | P04 C | Przyciski OPERATIONS zostają płaskie, lekki cień akcji głównej zostaje. | zapis | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS03-D05 | P05 A | Znak checkboxa ma 1,4 rem, jeden wspólny akcent (`--av-check`), a etykieta jest klikalna. | wdrożone | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS03-D06 | P06 B | Pole listy wyboru OPERATIONS zostaje odrębnym wariantem w katalogu. | zapis | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS03-D07 | P07 A | Pole z błędem ma ramkę 2 px bez przesunięcia tekstu i bez zasłaniania fokusu (ramka 1 px plus wewnętrzny pierścień 1 px). | wdrożone | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS03-D08 | P08 A | Trzy wzorce zamiast siedmiu: kafel = element interaktywny (Dzisiaj i przycisk-kafel listy R1: 18 px, cień e2), karta = prezentacja treści (karta intro: 19→18 px, cień `0 3px 4px`, bez własnego gradientu), panel = wskaźniki jazdy RIDE (26 px, bez zmian, dzień i noc); karta OPERATIONS zostaje odrębnym profilem kolorów ([plansza A/B/C](DS03-P08/p08-karty.png), [źródło](DS03-P08/p08-karty.html)). | wdrożone | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS03-D09 | P09 C | Bez globalnego przyciemniania wciśniętego przycisku; stany wciśnięte zostają jak dziś. | zapis | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS03-D10 | P10 A | Obwódka fokusu ma odsunięcie 2 px wszędzie (poza nawigacją DS-01), kolor nocny zostaje, obwódka nie jest przycinana. | wdrożone | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS03-D11 | P11 B | Profile komunikatu statusu (3 px w aplikacji, 4 px w OPERATIONS) zostają. | zapis | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS03-D12 | P12 A | Widoczny fokus klawiatury dla listy wyboru, checkboxa i `summary` intro, bez zależności od hover; wdrożenie w DS-08. | odłożone → DS-08 | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |

Zrzuty przed/po wdrożonych decyzji i liczby zmian: [DS03-P0x](DS03-P0x/README.md).

Granice: DS03-D01 i DS03-D12 nie są wdrożone w DS-03. Stan `tokens.css` i `components.css` po D02–D10 i D08 zapisany w [DS-03_TOKENS.sha256](DS-03_TOKENS.sha256) (treść pliku w repo, końce linii LF); `DS-02_TOKENS.sha256` nie jest zmieniany. L15 zamknięte w [checkpoincie DS-03](4VELO_DS-03_CHECKPOINT_2026-12-18.md#l15-zamknięte).
