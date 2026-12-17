# 4VELO · ALPINE IVORY

**E5.10 R1 · A–D przyjęte; E i F sprawdzone technicznie.** [Zintegrowana próbka A–F](../prototypes/e5-10/r1-f/). Próba na urządzeniu i formalne bramki nadal otwarte. [Issue #423](https://github.com/karnalooch/stunning-pancake/issues/423) · gałąź `design/423-first-run`.

![Powitanie, przewodnik i granice rejestracji oraz logowania](../prototypes/e5-10/r1/previews/A.png)

**Po pierwszym uruchomieniu, tylko projekt UI:** [licznik i zapis do historii](../prototypes/e5-10/ride-flow/) · [historia i źródła aktywności](../prototypes/e5-10/activity-flow/) · [desktopowy przebieg programu](../prototypes/e5-operations/) · [program od publikacji do wyniku zawodnika](../prototypes/e5-program-bridge/). To częściowe próbki do sprawdzenia względem dokumentacji. STOP APK i wdrożeń do odrębnej decyzji.

## Od czego zacząć

[DS-00 v0.1 · zasady i PERSONAL Web](design-system/DS-00_v0.1.md) · **zatwierdzone i zamrożone 17.12.2026** · [MASTER STATE DS-00](design-system/4VELO_MASTER_STATE_2026-12-17_DS-00_CLOSED.md) · [suma SHA-256](design-system/DS-00_v0.1.sha256)

| Zadanie | Pliki |
|---|---|
| Przeczytaj zatwierdzoną definicję produktu | [Oryginał MASTER STATE v2.19 i pełna specyfikacja 07D](sources/product-definition/) |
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

A nie przyznaje dostępu i nie wywołuje API. [Pełny MASTER STATE v2.19 i załącznik A](sources/product-definition/) są dostępne i zweryfikowane bajtowo. Weryfikacja sprzętowa i kompletność wcześniejszych źródeł nadal pozostają otwarte. R1 B–D odebrane jako próbki; E i F bez odbioru właściciela. E5 i PRODUCT-07E w toku, formalnie 0/20. E6–E8, PRODUCT-07F i 08 wstrzymane. GAP-05F-12 i BL-06 otwarte.

ALPINE IVORY jest kierunkiem projektowym następnego interfejsu. Obecny kontrakt aplikacji opisują [Product UX v2](../PRODUCT_UX_V2.md) i [Mobile Visual Composition Architecture](../MOBILE_VISUAL_COMPOSITION_ARCHITECTURE_V1.md). Przeniesienie materiałów nie zmienia działającej aplikacji.

## Historia projektu

W katalogu history znajdują się materiały wcześniejszych etapów. Zachowujemy historyczne instrukcje, oceny i ścieżki w pierwotnej postaci. Aktualne decyzje zapisujemy wyłącznie w [dzienniku](Kontrola_E5/Plan.md) i rejestrach powyżej.

| Etap | Materiały |
|---|---|
| E5.01–02 | [Fundamenty i tokeny](history/E5_01/) · [Odbiór E5.02 R1](history/E5_02_APPROVED/) |
| E5.03–04 | [Przegląd ekranów](history/E5_03/) · [Układ filarów](history/E5_04/) |
| E5.05–07 | [Stany](history/E5_05/) · [Proporcje](history/E5_06/) · [Mapa](history/E5_07/) |
| E5.08–09 | [Obsługa obiema dłońmi](history/E5_08/) · [Kierunek XL](history/E5_09/) |
| E5.10 | [Pierwsza próbka i historyczne rejestry](history/4VELO/) |
| Edytowalne FIG | [E5.10](history/4VELO/design/4VELO_E5_10.fig) · [E5.08](history/E5_08/4VELO_E5_08.fig) |
| Wzorce i decyzje | [ALPINE IVORY](history/source/Zrodla/4VELO_ALPINE_IVORY_FROZEN_REFERENCE.png) · [ASSEMBLY 03.6](history/source/assembly/4VELO_E3_03_6.png) · [Odbiór E3](history/source/4VELO_E3_CHECKPOINT_APPROVED_2026-12-14.md) |

FIG E5.10 jest bazą sprzed R1. Aktualny ekran A znajduje się w HTML. Całe history pochodzi z pakietu 4f70831. Aby sprawdzić jego zgodność, wykonaj w tym katalogu projektu `(cd history && sha256sum -c SHA256.txt)`. Zmiany wprowadzaj poza history, żeby zachować oryginalne sumy kontrolne.
