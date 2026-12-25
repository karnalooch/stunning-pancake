# Rejestr decyzji właściciela 4VELO

| | |
|--|--|
| **Status** | ✅ Active |
| **Document class** | CURRENT |
| **Owner role** | Product |
| **Last reviewed** | 2026-12-24 |
| **Audience** | autorzy zadań, developerzy, reviewerzy |

Tu zapisujemy decyzje produktowe właściciela. **Wpis to decyzja lub plan, nie dowód wdrożenia.** Stan działania opisują dokumenty domenowe i [CHANGELOG](../../CHANGELOG.md). Zmienioną decyzję zastępujemy nowym wpisem, a przy starym dopisujemy, co go zastąpiło. Decyzje architektoniczne z uzasadnieniem technicznym trafiają do [ADR](../adr/README.md).

## Decyzje z 22–23.12.2026

### D-001. Grafika powitalna: „Południe v3”

- Grafika „Południe v3” Artystki trafia na ekran Powitanie w pierwszej paczce OTA po ósmym APK.
- Na ekranie Dzisiaj zostaje grafika w wariancie B.
- Pochodzenie nowej grafiki trafi do rejestru dopiero przy wdrożeniu.
- Zastępuje po wdrożeniu: wariant B na ekranie Powitanie (CHANGELOG, `v0.3.19-dev`).

### D-002. Wspólna jazda: wzór na po MVP

Szkice v3 Artystki, zatwierdzone przez Doradcę 23.12.2026, są wzorem na po MVP z pięcioma poprawkami:

1. Po „Zgłoś gotowość” można nacisnąć „Rozpocznij jazdę” bez czekania na wszystkich; gotowość można cofnąć.
2. Nazwa „Czekamy na siebie” zamiast „Punkt zbiórki”.
3. Na ekranie jazdy dochodzi tylko nowe pole w układzie użytkownika.
4. Podsumowanie ma „Udostępnij”, stan zapisu i „Zapisani na jazdę”.
5. Przy tekście 150% ekrany się przewijają.

### D-003. Po MVP: pływający przycisk

- Po MVP powstaje pływający przycisk nad innymi aplikacjami zamiast obrazu w obrazie (PiP), nawet kosztem części starszych telefonów.

### D-004. Wpłaty dobrowolne

- Przycisk wpłat dobrowolnych („Postaw kawę”) dochodzi po teście w grupie właściciela, a przed udostępnieniem aplikacji innym grupom.
- Płatne funkcje później.

### D-005. Wersja 0.3.20 z OTA (zastąpiona przez D-010)

**Zastąpiona 24.12.2026 przez [D-010](#d-010-wersja-0320-bez-ota-ota-w-następnym-apk).** Poniżej poprzednia treść.

- Wersja 0.3.20 (dziewiąty APK) ma włączone OTA ([#560](https://github.com/karnalooch/stunning-pancake/issues/560)). W 0.3.19 OTA jest wyłączone.
- Zastępuje: plan z 22.12.2026 zapisany w [#719](https://github.com/karnalooch/stunning-pancake/issues/719), według którego OTA miało być w ósmym APK. Poprawki przez OTA, w tym grafika z D-001, mogą dotrzeć dopiero na APK z włączonym OTA.
- Warunki włączenia z #560 i [runbook mobile](../pl/operations/MOBILE.md) pozostają w mocy.

### D-006. Nawigacja

Na podstawie rozpoznania z 22.12.2026 i opinii licencyjnej:

- Kierunek: BRouter na własnym serwerze i własna logika prowadzenia.
- Bez Mapbox i Google.
- Z OsmAnd przejmujemy tylko zasady działania, bez kodu.
- Przed APK dla testerów: widoczne źródło mapy i ekran licencji ([#800](https://github.com/karnalooch/stunning-pancake/issues/800)).
- Doprecyzowuje: zapisy „BRouter/OSRM” w [ADR 014](../adr/014-mobile-immersive-pixel-art-and-bike-computer.md) i [starym design systemie mobile](../design/DESIGN_SYSTEM_MOBILE.md) w części dotyczącej prowadzenia po trasie. Nie zmienia routingu po stronie serwera dla weryfikacji i symulatora ani dostawcy mapy ([#725](https://github.com/karnalooch/stunning-pancake/issues/725)).

### D-007. ADR 006 i ADR 014: zastąpiony tylko wygląd

- W [ADR 006](../adr/006-design-system-stitch.md) i [ADR 014](../adr/014-mobile-immersive-pixel-art-and-bike-computer.md) zastąpiona jest wyłącznie część o wyglądzie; aktualnym źródłem wyglądu jest [Product UX v2](../design/PRODUCT_UX_V2.md).
- Pozostałe ustalenia, w tym decyzje produktowe z ADR 014 (np. edytowalne pola danych), zostają w mocy.

### D-008. Plansze wejścia i zakładek zostają otwarte

- Plansze [#469](https://github.com/karnalooch/stunning-pancake/pull/469) (ikona i ekrany wejścia) i [#480](https://github.com/karnalooch/stunning-pancake/pull/480) (zakładki) na razie zostają otwarte.
- #469 czeka na ocenę drogi od ikony do Startu.

### D-009. Punkty niezakończonej jazdy: 90 dni

- Punkty GPS i potwierdzenia niezakończonej jazdy serwer trzyma 90 dni od ostatniej przyjętej paczki, zamiast 30 dni ([#879](https://github.com/karnalooch/stunning-pancake/issues/879)).
- Zakończone jazdy i jazdy bez potwierdzeń zostają przy 30 dniach. Kontrakt: [T72](../security/T72_DATA_LIFECYCLE_CONTRACT.md).

## Decyzje z 24.12.2026

### D-010. Wersja 0.3.20 bez OTA, OTA w następnym APK

- Wersja 0.3.20 (dziewiąty APK) wychodzi bez aktualizacji przez internet (OTA).
- OTA zostanie włączone w następnym APK, razem z nowym ekranem jazdy, po próbie klucza i pełnych próbach tej wersji ([#560](https://github.com/karnalooch/stunning-pancake/issues/560)).
- Zastępuje: D-005. Poprawki przez OTA, w tym grafika z D-001, mogą dotrzeć dopiero na APK z włączonym OTA.
- Warunki włączenia z #560 i [runbook mobile](../pl/operations/MOBILE.md) pozostają w mocy.
