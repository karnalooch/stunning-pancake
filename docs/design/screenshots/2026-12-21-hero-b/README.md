# Zrzuty ekranów: grafika powitalna, przed i po (wariant B), 2026-12-21

Pary: `przed/<plik>.png` (stary `hero.png`, SHA-256 `55259711…ff05`) i `po/<plik>.png` (nowy, `e5d8fdcb…2628`), ta sama metoda, te same ekrany. Pliki: `01-powitanie`, `02-gotowe`, `03-dzisiaj`, szerokość 360 i 384 px, z sufiksem `-duzy-tekst` przy skali czcionki 1,5.

## Czym to jest, a czym nie
To NIE jest zrzut z emulatora ani z telefonu. Prawdziwej aplikacji nie da się uruchomić w przeglądarce (moduły natywne), a na tym komputerze nie ma emulatora Androida (w SDK jest tylko `platform-tools`), więc zrzut prawdziwego ekranu: BLOCKED.

Zrzuty pokazują prawdziwe, niezmienione komponenty z `mobile/src` (`AuthAlpine`, `OnboardingAlpine` krok 3, `TodayAlpine` z `AlpineTabBar`), renderowane w przeglądarce (Chrome, react-native-web) z prawdziwymi czcionkami Instrument Sans. Kod `mobile/src` jest identyczny jak na `origin/main`.

## Co różni to od aplikacji
- Dane przykładowe: Gotowe pokazuje „Anna / Siedlce / Pominięto”; Dzisiaj to stan bez przejazdów, bez sieci i GPS; Powitanie bez baneru.
- Zakładki na Dzisiaj to prawdziwy pasek, ale pozostałe ekrany są puste.
- Bez paska stanu Androida i bez gestów; rendering tekstu przeglądarki, nie Androida.
- Duży tekst: przeglądarka nie ma systemowej skali, więc w podglądzie mnożone są rozmiary czcionek i `fontScale` (układ reaguje jak w aplikacji). To przybliżenie, nie dowód z Androida.

## Przyczyna poprzedniej rozbieżności (pierwsza wersja zrzutów w PR)
Podgląd nie ładował czcionek Instrument Sans (zastępcza szeryfowa) i nie miał paska zakładek, więc ekrany i przyciski wyglądały inaczej niż w aplikacji. Kod ekranów nie był zmieniany.
