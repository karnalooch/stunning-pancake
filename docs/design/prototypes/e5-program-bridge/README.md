# 4VELO · Program od publikacji do wyniku

Dwie perspektywy w jednej próbce, przełączane narzędziem testowym, nie rolą produktu. Testowy wariant TPL-01 z klasyfikacją COMPETE w metryce dystansu i jawnej kategorii OPEN. Wyniki są przykładami, a nie skutkiem dodania aktywności czy zapisu na program. Bez API, autoryzacji i publikacji.

Z checkoutu repo: `python -m http.server 8240 --directory docs/design/prototypes`, następnie `http://localhost:8240/e5-program-bridge/`. U organizatora otwórz kontrolę publikacji i potwierdź w próbce. Przejdź do zawodnika przez COMPETE albo Organizację, otwórz program i zdecyduj o udziale. Parametry `przyklad=wersja`, `przyklad=utrata`, `przyklad=brak-prawa` lub `przyklad=nieznany` pokazują wyjątki; `wynik=tymczasowy`, opcjonalnie z `wartosc=zero`, albo `wynik=finalny` włączają dopuszczony podgląd fikcyjnego wyniku.

[Udział](previews/390-joined.png) · [Nowe zasady](previews/390-new-version.png) · [Wynik historyczny](previews/390-history.png) · [Plan i zakres próbki](../../4velo/Kontrola_E5/Plan.md).

Sprawdzenie: `python docs/design/prototypes/e5-program-bridge/tests/check.py` (Playwright i Chromium; `CHROMIUM` pozwala wskazać binarkę).

### COMPETE · ALPINE IVORY
Otwórz `?compete&wynik=tymczasowy` dla samodzielnego widoku zawodnika. Warianty to `?compete` (brak wyniku), `?compete&wynik=tymczasowy&wartosc=zero`, `?compete&wynik=finalny` (historia) i `?compete&wynik=tymczasowy&przyklad=utrata` (utrata prawa przy odwołaniu). Dane są przykładowe. Dolne menu pokazuje granice próbki i powrót. Pozostałe moduły oraz wysyłanie odwołań są poza zakresem. Ilustracja pochodzi z e5-10/assets/guide.png, ikony z R1 F.

### COOPERATE · ALPINE IVORY
Otwórz `?cooperate`. Wybierz Zasady programu → Mój udział → Próbka · pokaż korektę jazdy → Wróć do celu. Wkład 40 → 20 km, grupa 760 → 740 km, etap 750 km znów przed grupą. Powrót zachowuje stan do przeładowania. Warianty parametru `&przyklad=` to `korekta`, `brak`, `zero`, `prywatny` (tylko własny wkład) i `utrata` (utrata dostępu przy wejściu w udział). Filary łączą obie próbki w trybie samodzielnym. Program, daty i wartości są fikcyjne. Bez publikacji, API, rzeczywistej kontroli dostępu ani zmiany danych.
