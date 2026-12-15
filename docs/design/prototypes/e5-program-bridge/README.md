# 4VELO · Program od publikacji do wyniku

Dwie perspektywy w jednej próbce, przełączane narzędziem testowym, nie rolą produktu. Testowy wariant TPL-01 z klasyfikacją COMPETE w metryce dystansu i jawnej kategorii OPEN. Wyniki są przykładami, a nie skutkiem dodania aktywności czy zapisu na program. Bez API, autoryzacji i publikacji.

Z checkoutu repo: `python -m http.server 8240 --directory docs/design/prototypes`, następnie `http://localhost:8240/e5-program-bridge/`. U organizatora otwórz kontrolę publikacji i potwierdź w próbce. Przejdź do zawodnika przez COMPETE albo Organizację, otwórz program i zdecyduj o udziale. Parametry `przyklad=wersja`, `przyklad=utrata`, `przyklad=brak-prawa` lub `przyklad=nieznany` pokazują wyjątki; `wynik=tymczasowy`, opcjonalnie z `wartosc=zero`, albo `wynik=finalny` włączają dopuszczony podgląd fikcyjnego wyniku.

[Udział](previews/390-joined.png) · [Nowe zasady](previews/390-new-version.png) · [Wynik historyczny](previews/390-history.png) · [Plan i zakres próbki](../../4velo/Kontrola_E5/Plan.md).

Sprawdzenie: `python docs/design/prototypes/e5-program-bridge/tests/check.py` (Playwright i Chromium; `CHROMIUM` pozwala wskazać binarkę).
