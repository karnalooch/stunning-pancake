# 4VELO · ALPINE IVORY

**E5.10 R1 A · powitanie czeka na odbiór właściciela.** B–F i E5.11 czekają. [Issue #423](https://github.com/karnalooch/stunning-pancake/issues/423) · gałąź `design/423-first-run`.

![Powitanie, przewodnik i granice rejestracji oraz logowania](../prototypes/e5-10/r1/previews/A.png)

## Od czego zacząć

| Zadanie | Pliki |
|---|---|
| Sprawdź bieżący punkt i decyzje | [Plan i dziennik](Kontrola_E5/Plan.md) · [Kontrola](Kontrola_E5/Kontrola.md) |
| Odszukaj wymaganie | [Inwentarz E2 v0.2](Kontrola_E5/4VELO_PRODUCT-07E_E2_INVENTORY_v0.2.md) · [REQ](Kontrola_E5/REQ.csv) · [DS](Kontrola_E5/DS.csv) |
| Sprawdź przebieg | [Rodziny](Kontrola_E5/Rodziny.csv) · [NAV](Kontrola_E5/NAV.csv) · [FLOW](Kontrola_E5/FLOW.csv) · [Stany](Kontrola_E5/Stany.csv) |
| Zmień projekt | [Bieżący prototyp R1](../prototypes/e5-10/r1/) · [PNG](../prototypes/e5-10/r1/previews/) · [Test](../prototypes/e5-10/r1/tests/check.py) |
| Porównaj z bazą | [E5.10](../prototypes/e5-10/index.html) · [Plansza](../prototypes/e5-10/E5_10.png) |

## Podgląd i test

W katalogu głównym repo uruchom lokalny serwer. Wspólne fonty i grafiki znajdują się w assets obok r1.

```sh
python -m http.server 3000 --bind 127.0.0.1 --directory docs/design/prototypes/e5-10
```

Otwórz `http://127.0.0.1:3000/r1/`. Ścieżka `/` pokazuje poprzednią próbkę. W drugim terminalu uruchom test z Playwright dla Pythona i Chromium w /usr/bin/chromium. Test odświeża zrzuty 320 i 390 px w previews.

```sh
cd docs/design/prototypes/e5-10/r1
python tests/check.py http://127.0.0.1:3000/r1/
```

## Zasady pracy

1. Przeczytaj kartę bieżącego punktu, decyzje i powiązane wymagania. Zapisz i pokaż plan przed edycją ekranów.
2. Pracuj w R1. Porównaj wynik z planem, popraw usterki i powtórz testy na pięciu szerokościach. Zapisz dowody i luki w dzienniku i odpowiednich wierszach CSV.
3. Pokaż PNG i działającą próbkę. Uwagi dotyczą bieżącego punktu. Zapisz zakres wyraźnej akceptacji przed przejściem dalej. Zmiany wersjonuj w Git wraz z dokumentacją.

A nie przyznaje dostępu i nie wywołuje API. Weryfikacja sprzętowa, pełny MASTER STATE v2.19 i załącznik A pozostają otwarte. E5 i PRODUCT-07E w toku, formalnie 0/20. E6–E8, PRODUCT-07F i 08 wstrzymane. GAP-05F-12 i BL-06 otwarte.

ALPINE IVORY jest kierunkiem projektowym następnego interfejsu. Obecny kontrakt aplikacji opisują [Product UX v2](../PRODUCT_UX_V2.md) i [Mobile Visual Composition Architecture](../MOBILE_VISUAL_COMPOSITION_ARCHITECTURE_V1.md). Przeniesienie materiałów nie zmienia działającej aplikacji.
