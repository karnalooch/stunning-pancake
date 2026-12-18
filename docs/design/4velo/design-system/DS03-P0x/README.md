# DS-03 · decyzje P0x: zrzuty przed/po

18 grudnia 2026 · design/423-first-run · #423. Decyzje: [DS-03_DECYZJE.md](../DS-03_DECYZJE.md). Wdrożone D02, D03, D05, D07, D08 i D10, każda jako osobny commit. D08 (P08 wariant A, zatwierdzone przez Adama na rekomendację Doradcy): [plansza wariantów](../DS03-P08/p08-karty.png).

Metoda: harness [capture.py](../DS03-T02/scripts/capture.py) z T02 (Chromium, sztuczny zegar, szerokości 320/390/454/844/1280, tekst 200 % przy 320 i 390, zoom 200 %, hover/active/focus). Każdy commit porównano z commitem poprzednim na ekranach OPERATIONS, mostu, RIDE, R1-D (nowe konto) i aktywności. Plansze: [montage.py](../DS03-T02/scripts/montage.py), lewa kolumna przed, prawa po.

| Decyzja | Commit | Zmienione zrzuty względem poprzedniego commitu | Plansza |
|---|---|---|---|
| DS03-D02 · min. 48 px | `3a7f2752` | most 471/603, OPERATIONS 37/74; RIDE, R1-D, aktywności 0 | [d02-przed-po.png](d02-przed-po.png) |
| DS03-D03 · promienie | `441129a2` | most 396/603, OPERATIONS 48/74, RIDE 169/711 (przyciski jazdy); R1-D i aktywności 0 (48 px już było) | [d03-przed-po.png](d03-przed-po.png) |
| DS03-D05 · checkbox | `73237053` | most 36/603 (zapis do programu); pozostałe 0 (znak miał już 1,4 rem, etykieta klikalna bez zmiany wyglądu) | [d05-przed-po.png](d05-przed-po.png) |
| DS03-D07 · pole z błędem | `2da522f4` | tylko formularz rejestracji z błędnym polem (aktywności 15, RIDE 15, R1-D 40 ze ścieżek przez ten formularz); strona o 2 px na pole niższa, tak jak w stanie poprawnym | [d07-przed-po.png](d07-przed-po.png) |
| DS03-D10 · fokus 2 px | `3a767014` | most 107/603, OPERATIONS 27/74 (obwódka fokusu); pozostałe 0 | [d10-przed-po.png](d10-przed-po.png) |
| DS03-D08 · kafel, karta, panel | `4120eb07` | **266 zrzutów z 7285** (203 nowo zmienione, 63 zmienione także wcześniej): lista R1 (kafle) i karty intro; ekrany RIDE (panel, dzień i noc), OPERATIONS, most: 0 | [d08-przed-po.png](d08-przed-po.png), [d08-panel-bez-zmian.png](d08-panel-bez-zmian.png) |

Kontrole wymagane decyzją:

- D02: OPERATIONS przy 320 px i tekście 200 % bez poziomego przewijania; żaden zrzut po zmianie nie jest szerszy niż przed (wszystkie 5 kroków).
- D07: ramka 1 px plus wewnętrzny pierścień 1 px; tekst w polu nie przesuwa się względem stanu poprawnego, obwódka fokusu nie jest zasłonięta.
- D08: tylko kafel listy R1 (ramka 1 px edge-light, tło i cień jak `.tile`) i karta intro (18 px, ramka edge-light, tło karty, cień `0 3px 4px`); panel RIDE 26 px dzień i noc, karta OPERATIONS i `.tile` bez zmian; computed style: 1064 różnic, wszystkie na `.list button` (z jego treścią: 1 px ramki zwęża pole treści) i `#intro .card`; 73 zmienionych zrzutów intro bez pomiaru computed style (stan niestabilny przy 390 px) sprawdzono pikselowo: każdy różniący się piksel leży w obrysie karty ±14 px.
- D10: kolor nocny bez zmian; obwódka mieści się w kadrze (zrzuty fokusu mają 8 px zapasu) i nie jest przycinana.

Łącznie T02 → po D08 (wszystkie 21 wejść, 7285 zrzutów): zmienionych 1608 (po D10: 1405; D08 dodaje 203), w tym intro 241 (po D10: 158; D08 zmienia karty intro; według pomiaru krokowego dotąd tylko D05 i D10; D03 nie zmienia zrzutów intro). Stany niestabilne: 321, wszystkie w intro, te same co w przebiegu przed zmianą. Computed style (405 stanów, 10794 elementy): 2018 różnic, wszystkie przypisane do decyzji: promienie przycisków 992 (D03, np. most 30→48 px, OPERATIONS 16 px), ramka i pierścień pola z błędem 530 (D07, 2 px → 1 px + pierścień 1 px), wysokość przycisków 44→48 px i wynikowe wysokości kontenerów 275 (D02), rozmiar, akcent i kursor etykiety checkboxa 220 (D05), odsunięcie fokusu listy wyboru 3→2 px 1 (D10; obwódki przycisków zmierzono zrzutami fokusu). Poza sześcioma decyzjami nic nie zmieniono; różnice D08 (computed style 1064) są wyłącznie na kaflach listy R1 i kartach intro.

Kontrola CI [decisions_check.py](../../../prototypes/e5-10/shared/decisions_check.py) sprawdza D02, D03, D05, D07, D08 (kafel = karta w promieniu 18 px, kafle R1 i Dzisiaj identyczne, karta z własnym cieniem, OPERATIONS z profilem, panel RIDE 26 px dzień i noc) i D10 w przeglądarce w workflow `4velo-ds01.yml`.

## Surowe dowody

[evidence-t02-p0x.json](evidence-t02-p0x.json), generator [evidence.py](../DS03-T02/scripts/evidence.py) (wejście: katalogi wyjściowe `capture.py shoot`):

- `t02`: 7285 porównanych, 7283 identycznych; lista 2 różnic (artefakty harnessu) i dwa czyste ponowne przebiegi (most 603/603, R1-D 438/438 identycznych).
- `p0x`: stan przed T02 (pikselowo równy T02 poza 2 artefaktami) vs po D08; 7285 porównanych, 5677 identycznych, 1608 zmienionych. Sekcja `d08`: krok D10→D08, 266 zrzutów, rozbicie na wejścia, podsumowanie computed style i kontrola obrysu kart. Każdy zmieniony zrzut ma pole `decisions` z krokami (D02, D03, D05, D07, D10, D08), w których zmienił się względem kroku poprzedniego; zrzut zmieniony w kilku krokach ma kilka wpisów, więc suma `changed_per_decision` (2213) przekracza 1608. Nieprzypisanych: 0. Kroki D02–D07 zmierzono osobnymi przebiegami na commitach `3a7f2752`, `441129a2`, `73237053`, `2da522f4`.
- `unstable`: 321 stanów intro (znane: 73, welcome: 63, revision: 63, resume: 62, pending: 60), identyczna lista w przebiegu przed, po T02 i po D10; nie wchodzą do żadnych liczb.
- Obrazy par zmienionych zrzutów nie są dołączone: 1608 par to ok. 236 MB. Reprezentatywne pary pokazują plansze D02–D10 powyżej.
