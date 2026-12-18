# DS-04 · rejestr decyzji wyglądu DS04-D01…D05

18 grudnia 2026 · design/423-first-run · #423

Decyzja Adama z 2026-12-18: zatwierdzone DS04-P01…P05 w wariancie A (A, A, A, A, A) na rekomendację Doradcy. Źródło wariantów: [karta DS-04](DS-04_KARTA.md#9-paczka-decyzji-wizualnych-ds04-p--do-zatwierdzenia-przez-adama). Status: **zapis** (decyzja przyjęta, bez zmiany wyglądu), **do wdrożenia** (T02 lub DS04-P0x, osobny commit z zrzutami przed/po). Zgoda obejmuje tylko DS04-T01; T02 wymaga osobnego startu. Stan faktyczny, na którym oparto zapis: [DS04-T01](DS04-T01/README.md).

| ID | Z | Decyzja | Status | Data | Adnotacja |
|---|---|---|---|---|---|
| DS04-D01 | P01 A | Ikony liniowe, kreska 2 px na siatce 24 px; stan aktywny nadal niesiony kolorem i tekstem, bez wypełnionych wariantów. | do wdrożenia (P0x; dziś kreska 1,55–1,7 px) | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS04-D02 | P02 A | Jeden rozmiar ikony 24 px w polu dotyku 48 px (DS03-D02); ikona nie zmniejsza pola dotyku. | do wdrożenia (P0x; dziś 7–8 cqi, 27, 28 px i 1,35 rem) | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS04-D03 | P03 A | Pixel art tylko w marce, odznakach i ilustracjach (medal, logo, hero, guide); ekrany robocze (RIDE, OPERATIONS) bez pixel artu (DS-07E-02). | zapis | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS04-D04 | P04 A | Pixel art w całkowitej skali (×1, ×2, ×3) z `image-rendering: pixelated`; źródło tylko istniejące grafiki, nowe zasoby i wybór generatora (DS-07E-07) po osobnej decyzji. Wynik T01: żadna z czterech istniejących grafik nie jest natywnym pixel artem w siatce, więc reguła obowiązuje przyszłe zasoby natywne; nic nie jest dziś przełączane na `pixelated`. | zapis | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
| DS04-D05 | P05 A | Znaki tekstowe i strzałki rysowane CSS zastąpione ikonami z zestawu; tekst zostaje obok tam, gdzie niesie znaczenie. | do wdrożenia (T02/P0x; dziś 1 znak ✓ i 2 strzałki CSS) | 2026-12-18 | zatwierdzone przez Adama na rekomendację Doradcy |
