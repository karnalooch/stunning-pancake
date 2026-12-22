# Zrzuty ekranów: grafika powitalna, przed i po (wariant B), 2026-12-21

Pary: `przed/<plik>.png` (stary `hero.png`, SHA-256 `55259711…ff05`) i `po/<plik>.png` (nowy, `158a9791…6fcc`), ta sama metoda, te same ekrany. Pliki: `01-powitanie`, `02-gotowe`, `03-dzisiaj`, szerokość 360 i 384 px, z sufiksem `-duzy-tekst` przy skali czcionki 1,5.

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

## Druga rozbieżność: gradienty (poprawione w podglądzie)
Aplikacja rysuje cienie i przejścia przez `experimental_backgroundImage` (React Native 0.83), którego react-native-web nie zna. W podglądzie znikały więc: zaciemnienie grafiki pod tekstem na Dzisiaj, przejście pod grafiką i tło przycisków (przez „Rozpocznij jazdę” prześwitywała droga). To błąd podglądu, nie aplikacji; podgląd zamienia ten styl na CSS `linear-gradient`. Kod `mobile/src` bez zmian.

## Kontrast podpisu „Trenuj, odkrywaj i jedź razem z innymi.” (Dzisiaj, normalny tekst)
Tekst #171d21; tło mierzone na zrzucie z ukrytym tekstem, każdy piksel pola obu linii (WCAG 2.x). Cel 4,5:1.

| szerokość | grafika | min | 5. percentyl | mediana |
|---|---|---|---|---|
| 360 | stara | 6,38 | 8,83 | 15,5 |
| 360 | nowa | 7,41 | 10,81 | 15,82 |
| 384 | stara | 6,96 | 9,25 | 15,59 |
| 384 | nowa | 8,86 | 11,49 | 15,96 |

(druga linia podpisu: min nowa 11,65 / 12,17, stara 10,66 / 11,18). Nowa grafika spełnia cel, więc wersji z jaśniejszym obszarem nie przygotowano. Przy dużym tekście grafika na Dzisiaj ustępuje tekstowi (brak obrazu pod podpisem).
