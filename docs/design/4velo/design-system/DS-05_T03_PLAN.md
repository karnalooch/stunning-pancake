# DS-05 · T03 · Plan: wzorce zrzutów w jednym środowisku CI (zamknięcie L05) · PRZYGOTOWANE, NIEROZPOCZĘTE

> Status: **WYKONANE (18 grudnia 2026, zgoda Adama na start; warunki wejścia 1–5 spełnione: DS05-T02-FIX i DS04-D06 na bazie, CI zielone).** Wynik: [DS05-T03](DS05-T03/README.md).
> Data: 2026-12-18 · Podstawa: [DS-05_KARTA.md](DS-05_KARTA.md) (wiersz DS05-T03, sekcje 4–7), [DS-05_DECYZJE.md](DS-05_DECYZJE.md), [DS05-T02](DS05-T02/README.md) (rejestr odstępstw), [DS04-PNG](DS04-PNG/README.md). Zakres: tylko dokumentacja, bez zmian w prototypach, CSS i CI.

## 1. Cel i zakres

**Cel:** zamknąć **L05** (`previews/*.png` pochodziły z innego środowiska): wzorce zrzutów dla szerokości z T01 (320, 360, 390, 454, 768, 1280 px, zoom 100/200 %) generowane i porównywane w jednym, powtarzalnym środowisku CI, z manifestem SHA-256.

**Zakres:** generator zrzutów (jedno polecenie), manifest (ścieżka, rozmiar, szerokość, zoom, motyw, SHA-256), porównanie w CI, tryb odtwarzania wzorców jednym poleceniem po rebase, instrukcja w `DS05-T03/README.md`. Zrzuty z `prefers-reduced-motion` (intro jest niedeterministyczne bez tego, DS05-T02, pkt 3 rejestru).

**Poza zakresem (non-scope):** zmiany wyglądu i układu (P0x), poprawki RIDE/mostu (osobna transza przed T03, sekcja 2), kolumna 480 px i klasyfikacja L11 (DS05-D02, T02 nie objął), orientacja pozioma poza kontrolą 568×320 (DS05-D05), Android APK/prebuild, rozszerzanie triggerów workflow, osłabianie bramek.

## 2. Warunki wejścia (kolejność, nie omijać)

1. **Poprawki odłożone z T02 wdrożone i zatwierdzone przez Adama** (decyzja osobna od T03, DS05-T02, „Do odbioru i do decyzji”): (a) RIDE noc przy 200 % (poziome przewijanie 22–140 px, ucięte „Rozpocznij”; wpis KNOWN w `layout_check.py`); (b) etykiety mostu COMPETE/COOPERATE przy 200 % (słowa łamane w środku). RIDE zmieniać tylko ze świadomością ryzyka GPS i zapisu; kontrola ride-flow w CI obowiązkowa.
2. **Zielona regresja** po tych poprawkach: `layout_check.py` bez wpisów KNOWN dla (a) i (b), `nav-edge`, `layout-inventory`, fokus i Tab, kontrole DS-01. Wzorce nie powstają na czerwonym lub tymczasowo wyjątkowym stanie.
3. **Wzorce układu utrwalamy dopiero po 1 i 2.** Inaczej manifest zamroziłby stan z naruszeniami i zakodował wyjątki jako wzorzec.
4. **Stan ikon:** belka nawigacji ma już nowe ikony PNG (DS04-PNG, wariant B). Należy ustalić, czy migracja ikon w prototypach (osobny wykonawca, DS04-D06) jest wdrożona. Jeśli nie, T03 czeka albo wzorce ikon są jawnie oznaczone jako tymczasowe. Zmiana ikon zmienia piksele zrzutów, więc kolejność merge: najpierw ikony i poprawki układu, potem T03 (karta, sekcja 4).
5. Aktualny `main` / baza `design/423-first-run` odświeżone (`git fetch`), rebase bez force.

## 3. Kroki (jedna transza, jeden właściciel: Wykonawca DS-05)

1. Sprawdzić bieżący kod: `e5-10/shared/layout_check.py`, istniejące skrypty zrzutów (`DS05-T02/scripts`, `DS04-PNG/scripts`), workflow `4VELO DS-01`, wersje przeglądarki w CI.
2. Zdefiniować macierz: ekran × szerokość × zoom × motyw (dzień/noc tam, gdzie istnieje, RIDE noc). Liczba stanów wynika z T01 (`layout-inventory.json`), nie z założenia.
3. Ustabilizować renderowanie: stała przeglądarka i wersja z CI, ograniczony ruch, stałe fonty (Instrument Sans lokalnie), `deviceScaleFactor` jawnie, ustalone dane syntetyczne i czas. Bez metadanych użytkownika.
4. Napisać generator + manifest SHA-256 (`DS05-T03/`), tryb `--update` (odtworzenie wzorców jednym poleceniem) i `--check` (porównanie).
5. Dodać krok do istniejącego workflow prototypów. Test kontraktowy routingu: przypadek **RUN** (zmiana ścieżek prototypów) i **DEFER/SKIP** (zmiana poza nimi); brak wymaganego dowodu = fail-closed. Bez APK/prebuild (Gumball CI Cost Governor).
6. Wygenerować wzorce w CI (nie lokalnie), zatwierdzić manifest z artefaktu CI; porównać drugi bieg (determinizm: dwa kolejne przebiegi dają ten sam SHA).
7. Dokument `DS05-T03/README.md`: macierz, komendy, wynik, ograniczenia. Zamknięcie L05 wpisać dopiero po zielonym CI na dokładnym SHA.

## 4. Kryteria ukończenia

1. Wzorce generowane w CI jednym obrazem środowiska; ponowny bieg daje identyczne SHA-256 (determinizm).
2. Porównanie w CI fail-closed: brak lub różnica wzorca daje czerwony wynik; `--update` tylko świadomie.
3. Macierz pokrywa szerokości z T01 i zoom 100/200 %; brak wpisów KNOWN dla RIDE noc i mostu.
4. Test kontraktowy routingu obejmuje RUN i DEFER/SKIP; workflow bez nowych triggerów.
5. Guardy `check_docs_links/i18n/structure/freshness` PASS dla dokumentacji; dotychczasowe kontrole CI zielone.
6. Raport rozdziela: PASS/FAIL CI na dokładnym SHA oraz **brak pomiaru na urządzeniu** (patrz niżej).

## 5. Ograniczenia i ryzyka

| Ryzyko | Skutek | Mitygacja |
|---|---|---|
| **Brak pomiaru na fizycznym urządzeniu** (wycięcie, pasek gestów, zaokrąglone rogi; L13) | zrzuty z emulacji `--av-safe-*` nie dowodzą zgodności na telefonie | status w raporcie: „brak pomiaru na urządzeniu”; nie deklarować zgodności; jedna sesja z telefonem w DS-08/DS-09 |
| Wzorce przed zakończeniem poprawek lub migracji ikon | fałszywe różnice, ponowne generowanie | warunki wejścia 1–4; odtwarzanie jednym poleceniem |
| Niedeterminizm (animacje, fonty, antyaliasing) | niestabilny CI | stała przeglądarka, reduced-motion, lokalne fonty, test dwóch biegów |
| Ikony PNG wymagają ostrości przy 1x/2x/3x | rozmycie nie wychodzi w zrzucie 1x | w macierzy dodać `deviceScaleFactor` 1/2/3 dla belki |
| Koszt CI | zbędne biegi | tylko changed-path RUN, bez ponawiania superseded SHA |
| Poprawka RIDE psuje zapis/GPS | utrata danych jazdy | kontrola ride-flow obowiązkowa, test na urządzeniu poza zakresem |

## 6. Dokumentacja (SSOT)

Aktualizować tylko ten łańcuch: `DS-05_KARTA.md` (status T03, sekcja 10), `DS-05_DECYZJE.md` (bez nowych decyzji, jeśli brak P0x), `DS05-T03/README.md`, wpis L05 w MASTER STATE (robi Archiwista przy DS05-ZAM). Guardy docs uruchomić po zmianie.

## 7. Właściciel, zgoda, następny krok

Właściciel: Wykonawca DS-05 (ten sam co T01/T02). Jedna runda weryfikacji po T03+P0x (Milord), Cerber przy zamknięciu. **Następny krok:** zgoda Adama na (1) poprawki RIDE noc i mostu, (2) start T03 po ich zielonej regresji. Do tego czasu T03 pozostaje NIEROZPOCZĘTE.
