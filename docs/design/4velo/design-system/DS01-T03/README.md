# DS-01 · próba na telefonie

Pobierz 4VELO_DS01.html z Biblioteki 4VELO i otwórz lokalnie w Chrome. QR prowadzi do pliku na koncie właściciela. Wybór scenariusza stanowi dodatkowy ekran testowy. Plik zawiera osadzone skrypty, obrazy, style i fonty. Bez publikacji, prawdziwego logowania i zapisu jazdy.

1. W pionie otwórz Dzisiaj, COMPETE i COOPERATE. Przejdź do Mapy i wróć przyciskiem prototypu. Oczekiwane cele to Dzisiaj, Klasyfikacja OPEN i Wspólny cel.
2. W poziomie przewiń do końca. Sprawdź dostęp do ostatniego przycisku i czytelność etykiet. Gest Wstecz prowadzi do wyboru próby, nie odtwarza stosu natywnej aplikacji.
3. Oceń wyróżnienie aktywnego pola, oddzielną Mapę, zasięg kciuka i długą stronę. Powtórz z dużym tekstem, TalkBack, w słońcu i rękawiczkach, na postoju. Zapisz ekran, czynność i wynik.

## Dowody

CI w ci.json. Chromium używa chrome.tabs.setZoom w jednorazowym profilu. Sprawdza skalę, zmianę szerokości, sześć pól i overflow w trzech kontekstach. Artefakt 17117882910 do 24.12.2026. Lokalnie 18/18 prób dotykowych offline, 10 z przewijaniem. Dwa silniki, trzy trasy, 390×844, 844×390 i 320×640. Sprawdzono geometrię, sąsiedztwo poprzedniego elementu, powroty i zasoby. Bez fizycznego Androida. Axe 4.14.1 na belce w 6 próbach przy 390 px, bez wykrytych naruszeń. Kontrast wymaga oceny gradientów. Dla #28221c względem ciemniejszych końców gradientów aktywnego pola, Mapy i belki obliczono odpowiednio 5,94, 6,60 i 11,49 do 1. Nie jest to pełna certyfikacja dostępności. Na planszy widać podział angielskich nazw kart w treści Filarów poza belką. Zachowano oryginał do oceny właściciela.

W tym katalogu uruchom python mobile.py, następnie python audit.py ze zmienną AXE wskazującą axe.min.js i opcjonalnie CHROMIUM wskazującą binarium. Bash board.sh składa trzy zrzuty ImageMagick. QR zdekodowany i zgodny z adresem Biblioteki. Kopie w /4VELO.
