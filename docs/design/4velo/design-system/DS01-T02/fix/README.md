# DS-01 · poprawka etykiet · #423

Baza 50c8c93, zmiana 210df13f540a0a13e82dc57283a8176c41e2e173, dowody 9f87afd. Wspólny CSS prototypu rezerwuje szerokość dłuższych nazw w drugiej kolumnie poniżej 12 rem szerokości belki. Zachowano rozmiar tekstu, kolory, osobną Mapę i kolejność. Test sprawdza liczbę fragmentów tekstu każdej etykiety przez Range.

- 72 naturalne zrzuty porównane bajtowo z poprzednią wersją. Zmieniło się 12 przy 320 i 360 px z tekstem 200%. Wszystkie pozostałe są identyczne.
- Chromium i Firefox łącznie 432 etykiety w jednym wierszu, 96 aktywacji i 12 powrotów klawiaturą. Niezależny odczyt obrazów i JSON przez verify.py zaliczony.
- sweep.py bada dodatkowo COOPERATE przy dziesięciu szerokościach i 21 skalach tekstu, 100–200% co 5 punktów procentowych. W 420 układach obu silników brak podziału słów i szerokości poniżej 48 px.
- pointer.py uruchamia Firefox na tymczasowym profilu. Przy rzeczywistym zoomie 200% ruch myszy na 100,100 trafiał w 50,50 CSS px. Skrypt mierzy przelicznik i weryfikuje cel ruchu oraz zdarzenie isTrusted. Sześć przejść na Mapę i z powrotem zaliczonych przy 100% i 200%. Zwykłe locator.click nadal ma ograniczenie przy 200%. Test korzysta z myszy Playwright. Brak prób fizycznego urządzenia i rzeczywistego zoomu Chromium.
- Uruchamiać skrypty z docs/design/prototypes z zależnościami jak w raporcie nadrzędnym. Wyniki w tym katalogu zastępują wcześniejsze dla poprawionej wersji. CI w ci.json. Odbiór wizualny należy do właściciela.
