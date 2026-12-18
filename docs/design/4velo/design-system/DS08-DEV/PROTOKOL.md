# DS08-DEV · protokół testu na fizycznym telefonie

18 grudnia 2026 · #423 · decyzja DS08-P04 (A) · [rejestr](../DS-08_DECYZJE.md) · [karta](../DS-08_KARTA.md)

Status: **PRZYGOTOWANY, NIEWYKONANY. Brak pomiaru na urządzeniu. Ograniczenie L13 zostaje otwarte** ([rejestr](../DS02_RAPORT_ODBIOROWY.md#rejestr-ograniczeń)). Do czasu wypełnienia sekcji 8 i podpisania przez Adama nie deklarować zgodności z TalkBack, zoomem systemowym, rękawiczkami, ruchem ani haptyką. Słońce i noc w terenie: DS-09, nie tu.

Jedna sesja, ok. 60–75 minut: **Adam** (telefon, ocena odczuć) i **wykonawca** (prowadzi protokół, zapisuje wyniki, robi zrzuty ekranu). Dane w prototypach są syntetyczne; nie logować się prawdziwym kontem.

## 1. Przygotowanie (wykonawca, przed sesją)

1. Telefon z Androidem i TalkBack (wpisać model, wersję Androida, wersję TalkBack i Chrome w sekcji 8). Naładowany, tryb oszczędzania energii wyłączony.
2. Adres prototypu: z komputera w tej samej sieci `python -m http.server 8240 --directory docs/design/prototypes --bind 0.0.0.0`, na telefonie Chrome: `http://ADRES_KOMPUTERA:8240/e5-10/r1-f/index.html`. Wykonawca zapisuje **SHA commita** serwowanego repozytorium (`git rev-parse HEAD`) w sekcji 8. Strony do użycia (pełna lista wejść: [DS-05](../DS-05_KARTA.md)):

| Skrót | Adres po `:8240/` | Co sprawdza |
|---|---|---|
| W1 | `e5-10/r1-f/index.html` (przycisk „Mam już konto”, potem „Przejdź do Dzisiaj”) | logowanie, Dzisiaj, nawigacja dolna |
| W2 | `e5-10/r1-f/index.html?logowanie=brak` | błąd i „Spróbuj ponownie” |
| W3 | `e5-10/ride-flow/index.html?sesja=wazna&osoba=wraca` (Dzisiaj → „Rozpocznij jazdę” → „Rozpocznij zapis”) | RIDE: przygotowanie i jazda |
| W4 | to samo z `&tryb=noc` | RIDE noc |
| W5 | `e5-program-bridge/index.html` | most programu |
| W6 | `e5-operations/index.html` | OPERATIONS |
| W7 | `e5-10/index.html` | makieta gestu (pasek nawigacji) |

3. Telefon w trybie dziennym; jasność ręcznie ≥ 70 %. Ustawić jedną rękę dominującą (zapisać, którą).
4. Wydruk lub drugi ekran z tabelą z sekcji 8; zdjęcia/zrzuty zapisywać jako `DS08-DEV/zdjecia/<id kroku>.png` (nazwa = id kroku).

## 2. TalkBack (czytnik ekranu)

Włączyć TalkBack. Gesty: przesunięcie w prawo/w lewo = następny/poprzedni element, dwukrotne stuknięcie = aktywacja, przeciągnięcie jednym palcem = eksploracja dotykiem.

| ID | Krok | Oczekiwany wynik |
|---|---|---|
| TB-01 | W1: przejść przesunięciami przez cały ekran logowania i Dzisiaj | każdy element ma nazwę i rolę (przycisk, pole, nagłówek); kolejność zgodna z wizualną; brak elementów „bez etykiety”, brak powtórzonych odczytów |
| TB-02 | W1: przejść do Dzisiaj, użyć dolnej nawigacji | czytane „Dzisiaj, wybrane” (stan nie tylko kolorem); zmiana widoku ogłasza nowy nagłówek lub ustawia fokus na nim |
| TB-03 | W2: wywołać błąd logowania | komunikat czytany automatycznie (bez szukania); przycisk „Spróbuj ponownie” osiągalny; po aktywacji fokus w polu hasła |
| TB-04 | W3: Rozpocznij zapis, przejść przez metryki (Dystans, Czas jazdy, Śr. prędkość, Tętno) | czytane jako nazwa + wartość + jednostka (np. „Dystans, 19,6 km”), brak „nawiasów” ani pustych odczytów |
| TB-05 | W3: „Zakończ”, potwierdzenie | komunikat „Zakończyć tę sesję?” czytany; „Potwierdź zakończenie” i „Wróć do jazdy” osiągalne |
| TB-06 | W5: pasek „Sterowanie testem” i widoki mostu (pusty, brak uprawnień) | pasek ma nazwę regionu; stany pusty i brak uprawnień czytane z przyczyną i akcją |
| TB-07 | W6: wysyłka, błąd, brak uprawnień | odmowa ogłoszona jako alert; stany „w trakcie” jako status, bez dubli |
| TB-08 | dowolny formularz z polem wyboru (warunki, zgoda w W5) | pole wyboru czytane z etykietą i stanem (zaznaczone / niezaznaczone) |
| TB-09 | wyłączony przycisk (W1 warunki bez zgody) | czytany jako niedostępny, powód czytany osobno (tekst obok) |

Zapisać każdy element, który TalkBack czyta błędnie, razem z tym, co usłyszał dosłownie.

## 3. Zoom systemowy i rozmiar tekstu

| ID | Ustawienie telefonu | Krok | Oczekiwany wynik |
|---|---|---|---|
| ZM-01 | Rozmiar czcionki: największy (≥ 200 % jeśli dostępne; w przeciwnym razie największy i zapisać wartość) | W1, W3, W5, W6: przejść wszystkie ekrany | brak ucięć tekstu, brak przewijania poziomego, każdy przycisk w całości widoczny i dostępny, nic nie nachodzi na dolną nawigację |
| ZM-02 | Rozmiar wyświetlania: największy | ten sam przebieg | jak wyżej |
| ZM-03 | Oba ustawienia razem | W3 (RIDE) | metryki czytelne, „Zakończ”/„Pauza” osiągalne bez ucięcia |
| ZM-04 | Powiększenie systemowe (Ułatwienia dostępu → Powiększenie, potrójne stuknięcie) | W1 | po powiększeniu fokus i komunikaty błędu pozostają w polu widzenia |
| ZM-05 | Wymuszone ciemne motywy/odwrócenie kolorów w ustawieniach (jeśli włączone w telefonie) | W1 | wynik opisać; to nie jest wymaganie, tylko obserwacja |

Obserwacja z przeglądarki (DS08-P01), poprawiona w [DS08-P01-FIX](../DS08-P0x/P01-FIX/README.md): na 320 px z tekstem 200 % dolna nawigacja zasłaniała pierścień fokusu (np. „Wróć do listy” w moście); poprawka sprawdzona tylko w przeglądarce, **sprawdzić na telefonie i zapisać**.

## 4. Rękawiczki (cele dotyku)

Cienkie rękawiczki rowerowe z palcami zdatnymi do ekranu (zapisać model) oraz, jeśli dostępne, grube zimowe bez końcówek dotykowych (tylko opis, nie wymaganie).

| ID | Krok | Oczekiwany wynik |
|---|---|---|
| RK-01 | W1: dolna nawigacja, sześć pozycji, 10 prób każda | ≥ 9/10 trafień bez sąsiedniej pozycji (cel ≥ 44/48 px wg DS03) |
| RK-02 | W3: „Pauza”/„Wznów”, „Zakończ”, „Potwierdź zakończenie”, „Wróć do jazdy”, po 10 prób | ≥ 9/10; brak przypadkowego „Zakończ” przy próbie „Pauza” (zapisać każdy błąd) |
| RK-03 | W1/W5: pole wyboru (zgoda), wybór w liście, pole tekstowe | zaznaczenie etykietą działa; klawiatura ekranowa nie zasłania przycisku wysyłki |
| RK-04 | W7: długie przytrzymanie paska (makieta) w rękawiczce | wynik opisać (gest jest makietą, nie wymaganiem) |
| RK-05 | W1: tylko kciuk dominującej ręki, telefon trzymany jedną ręką | wszystkie akcje główne w zasięgu kciuka; zapisać, które nie |

## 5. Ruch

| ID | Ustawienie | Krok | Oczekiwany wynik |
|---|---|---|---|
| RU-01 | Domyślne (animacje włączone) | W1: zmiany ekranów, ładowanie (wysyłka logowania) | przejścia krótkie (≤ 200 ms wg DS07), wskaźnik ładowania animowany, brak migotania i skakania układu |
| RU-02 | Ułatwienia dostępu → „Usuń animacje” (lub „Ogranicz ruch”) | te same kroki | brak animacji i płynnego przewijania; wskaźnik ładowania statyczny, tekst statusu nadal czytelny |
| RU-03 | domyślne | W3 (RIDE): trwa zapis | ekran jazdy statyczny (żadnych przejść podczas pomiaru), wartości nie „skaczą” |
| RU-04 | domyślne | W3 w ruchu (spacer; wykonawca niesie telefon, Adam obserwuje, lub telefon w uchwycie) | metryki czytelne przy drganiu, nic nie przesuwa się pod palcem |

## 6. Haptyka

Prototypy w przeglądarce **nie implementują haptyki** poza stroną demonstracyjną intro (W7, przełącznik testu wibracji; [zasady DS07-T01](../DS07-T01/README.md)). Ten rozdział zbiera odczucia wzorców, nie zgodność aplikacji.

| ID | Krok | Oczekiwany wynik |
|---|---|---|
| HP-01 | W7: włączyć test wibracji, uruchomić | impuls krótki (zasada: potwierdzenie ≈ 30 ms); wyraźny, ale nie nachalny (ocena Adama 1–5) |
| HP-02 | W7: wzorzec podwójny (błąd krytyczny), jeśli dostępny; w przeciwnym razie zapisać „brak wzorca” | dwa krótkie impulsy, odróżnialne od pojedynczego (ocena Adama) |
| HP-03 | W1, W3, W5: przejść akcje (stuknięcia, nawigacja, zmiana zakładek) | **żadnej** wibracji z prototypu (zasada: dotknięcie, przewijanie, zmiana zakładki, ładowanie, w trakcie jazdy nic poza potwierdzeniem zakończenia); wibracje klawiatury systemu to ustawienie telefonu, nie prototypu |
| HP-04 | system: wyłączyć wibracje/dotykowe sprzężenie w ustawieniach | W7: test wibracji | brak impulsu przy wyłączonym ustawieniu systemu lub jawnie opisana różnica; brak haptyki nie zmienia komunikatu |
| HP-05 | W3 w rękawiczce | impuls potwierdzenia wyczuwalny przez rękawiczkę (tak/nie) |

## 7. Klawiatura i fokus na urządzeniu (opcjonalnie, jeśli jest klawiatura Bluetooth)

Tab po W1, W5, W6, W7: kolejność logiczna, pierścień fokusu 3 px z odstępem (DS08-P01) widoczny na każdym elemencie, nigdy zasłonięty przez dolną nawigację; Shift+Tab odwrotnie; brak pułapki.

## 8. Wynik sesji (wypełnia wykonawca i Adam)

| Pole | Wartość |
|---|---|
| Data, godzina, miejsce | |
| Telefon (model), Android, TalkBack, Chrome | |
| SHA prototypu | |
| Rękawiczki (model) | |
| Wykonawca / Adam | |

Dla każdego ID z sekcji 2–7: **PASS**, **FAIL**, **NIE WYKONANO** lub **OBSERWACJA**, krótka notatka, nazwa zrzutu. Każdy FAIL zakłada nowe zadanie (nie naprawiać w czasie sesji).

| ID | Wynik | Notatka / dosłowny odczyt TalkBack | Zrzut |
|---|---|---|---|
| TB-01…TB-09 | | | |
| ZM-01…ZM-05 | | | |
| RK-01…RK-05 | | | |
| RU-01…RU-04 | | | |
| HP-01…HP-05 | | | |
| Klawiatura (sekcja 7) | | | |

Wniosek sesji (wypełnić po zakończeniu): liczba PASS / FAIL / NIE WYKONANO; które części L13 są zamknięte (TalkBack, zoom, rękawiczki, ruch, haptyka) i które zostają (słońce i noc: DS-09).

Podpis Adama: ______________________  Data: ____________

## 9. Zasady zamknięcia

- L13 zamyka się tylko po wypełnieniu sekcji 8 dla danej części i podpisie Adama. Niewykonane części zostają otwarte i jawnie wymienione.
- Wynik wpisuje Archiwista do raportu DS-08-ZAM i rejestru ograniczeń; ten dokument zachowuje oryginalny protokół z wypełnionymi polami.
- Wynik pomiaru w przeglądarce ([DS08-T01](../DS08-T01/README.md), [DS08-P01](../DS08-P0x/P01/README.md)) nie zastępuje tej sesji.
