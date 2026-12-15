# 4VELO · E5.08 · PERSONAL · do oceny

Otwórz index.html po rozpakowaniu. Na telefonie ustawienia są pod planszą. Testuj na postoju. Wybierz stronę, rozmiar i opcjonalnie wibracje. Prawa dłoń jest ustawieniem początkowym tej próbki. Skrót Mapa przechodzi na stronę dłoni, pięć miejsc zachowuje kolejność. Dwie ostatnie strony FIG zawierają 30 pasków i 15 plansz dla lewej dłoni. Wariant prawy pozostaje na stronach E5.07. Stany przeciągania i ślad kciuka działają w HTML.

## Próby

1. Zacznij na Konto prawą dłonią lub na Dzisiaj lewą. Przesuń po belce w stronę środka. Pozycja startowa jest punktem odniesienia, 30 px to jeden krok, 120 px wystarcza do pokonania czterech kroków. Wskaźnik nad belką pokazuje wybór. Przy zmianie kierunku obowiązuje mały margines 3 px. W trybie Obie wybór śledzi pozycję palca. Możesz również stukać, używać klawiatury i przesuwać treść jak w E5.07.
2. Puść, aby zatwierdzić. Wyjazd nad pasek lub na osobny przycisk anuluje przesuwanie. Mapa wymaga stuknięcia. Przeciąganie na mapie nie zmienia zakładek. Powrót odtwarza źródło wejścia.
3. Uruchom próbę zasięgu. Zakreśl łuk bez zmiany chwytu. Punkty wyznaczają pozycje demonstracyjne od skrajnej zakładki, a zielony ślad pokazuje faktyczny ruch w obszarze planszy. To wizualizacja bez pomiaru anatomicznego. Zakończenie usuwa ślad. Brak zapisu i wysyłki.
4. Sprawdź haptykę. Osobny przycisk próbny wysyła 25 ms nawet przy wyłączonej opcji. Wibracje nawigacji domyślnie wyłączone. Po włączeniu zmiana podglądu wywołuje 8 ms, najwyżej raz na 55 ms. Zmiana zakładki, wejście na mapę i powrót wywołują 16 ms. Anulowanie nie wywołuje potwierdzenia. Czas oznacza prośbę do Vibration API. System może ją zignorować, zastąpić poprzedni impuls lub nie udostępniać API. Safari na iOS nie obsługuje tego mechanizmu. W wersji natywnej proponowane systemowe sygnały wyboru i potwierdzenia z poszanowaniem ustawień urządzenia. Bez wymagania wibracji do obsługi.

## Kontrola i stan

Chromium na komputerze. Sprawdzono lewą i prawą stronę przy 320, 360, 390, 430 i 454 px, rozłączne pola min. 48 × 48, anulowanie, mapę i powrót. Symulacja Vibration API potwierdziła parametry i wyłączenie. Emulacja dotyku 390 px obejmowała też tryb Obie, ślad i przesunięcie treści. Brak testów sprzętowych, fizycznego potwierdzenia wibracji, pełnych testów dostępności i odbioru ergonomii. Na 320 px szczególnie sprawdzić małe podpisy.

Próbka izoluje nawigację. Aktywności, Organizacje i Konto pozostają zastępcze, mapa statyczna. R10 i RIDE bez zmian. Bez zapisu, śledzenia, zmian aplikacji, audytu, migracji i PR. Właściciel zlecił próbę ergonomii z haptyką. Nie odnotowano odrębnego odbioru E5.03 i E5.05–07. Obowiązuje Stan_E5_04.md i wcześniejsza dokumentacja. E5 i PRODUCT-07E IN PROGRESS, 0/20. E6 wstrzymane. SOURCE VERIFICATION INCOMPLETE. GAP-05F-12 i BL-06 OPEN.
