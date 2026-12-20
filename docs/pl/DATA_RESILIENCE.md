# Odporność danych — 4VELO

| | |
|--|--|
| **Status** | ✅ Active |
| **Document class** | REFERENCE |
| **Owner role** | Mobile Lead / Platform Lead |
| **Last reviewed** | 2026-09-30 |
| **Audience** | Mobile, backend, telemetry, reviewerzy |
| **lang** | pl |
| **translation** | [English](../DATA_RESILIENCE.md) |
| **canonical_path** | docs/pl/DATA_RESILIENCE.md |

To jest polskie podsumowanie kontraktu trwałości danych Ride. Pełna wersja kanoniczna: [DATA_RESILIENCE.md](../DATA_RESILIENCE.md).

## Łańcuch trwałości

```mermaid
flowchart LR
  GPS[Expo Location / TaskManager]
  Local[(Encrypted MMKV\nbuffer + outbox)]
  Tel[FastAPI ingest]
  Points[(gps_points)]
  Receipts[(telemetry_ingest_receipts)]
  Django[Django finalization]
  Activity[(Activity)]
  Route[(route_path\nderived)]

  GPS --> Local
  Local --> Tel
  Tel --> Points
  Tel --> Receipts
  Points --> Django
  Receipts --> Django
  Django --> Activity
  Django --> Route
```

## Prawda danych

- zaszyfrowany mobile buffer/outbox = ostatnia retryable copy przed trwałym ACK;
- `gps_points` = trwałe publiczne punkty GPS;
- `gps_points.altitude_m` = wysokość punktu; dzieli jego los, więc punkt odrzucony w strefie prywatności nie zostawia też wysokości. `NULL` to „nieznana”: punkty sprzed dodania kolumny, punkty bez wysokości oraz wartość `0`, którą telefony do APK 0.3.11 wysyłają, gdy jej nie znają. Odcisk paczki liczy się nadal z tego, co wysłał telefon, więc paczka przyjęta przed dodaniem kolumny jest rozpoznawana przy ponowieniu;
- `telemetry_ingest_receipts` = trwały dowód przyjęcia/pokrycia batcha;
- `Activity` = prawda lifecycle domeny;
- `Activity.route_path` = dane pochodne odbudowane/rekonsyliowane z trwałej telemetrii;
- Redis = broker/cache/bufor operacyjny, nie krytyczny autorytet danych.

## Delete-safe ACK

[ADR 015](../adr/015-critical-data-acknowledgement.md) jest nadrzędny.

```text
mobile durable outbox
 -> FastAPI
 -> PostgreSQL transaction
      gps_points + telemetry_ingest_receipts
 -> COMMIT
 -> ACK
 -> dopiero wtedy kasujemy lokalny batch
```

Timeout, 429/503 lub samo Redis `XADD` nie upoważnia do usunięcia ostatniej kopii retry.

## Finalizacja

Stop recordingu != zakończona aktywność.

Django finalizuje Activity dopiero na podstawie trwałych danych/receiptów i odbudowuje kanoniczny `route_path`. Jeżeli pokrycie telemetrii nie jest jeszcze kompletne, stan pozostaje `pending-finalization` lub `recovery-required`; UI nie może udawać sukcesu.

Po nagłym wyłączeniu telefon może wysłać te same punkty pod nowym `client_batch_id`, także w innym podziale na paczki. Punkty są zapisane raz, a każda paczka ma swój receipt. Receipty mogą się więc powtarzać i zachodzić na siebie, ale razem muszą pokryć sekwencję bez luki, a publiczne punkty każdego z nich muszą być zapisane. Zapisany już punkt z innymi współrzędnymi dostaje `409`, a różna treść tego samego zakresu blokuje finalizację.

`seq` rośnie 1, 2, 3… w blokach po 1 000 000. Po ponownym uruchomieniu aplikacji w trakcie jazdy telefon zaczyna nowy blok, nazwany czasem (sekundy Unix) jego pierwszego punktu, bo po nagłym zaniku zasilania jego pamięć może być starsza niż to, co już wysłał. Dzięki temu żaden numer nie trafia do dwóch punktów, także offline. Jedna paczka zawiera numery tylko z jednego bloku, a receipty muszą pokryć każdy blok od jego pierwszego numeru bez luki.

Jazdy ze starszych aplikacji, w których jeden numer dostały dwa punkty o różnym czasie, są finalizowane tylko wtedy, gdy zapisane punkty w kolejności czasu układają się w ciągi rosnących numerów, a receipty potwierdzają każdy ciąg. W przeciwnym razie odpowiedzią jest `sequence_duplicate`.

Po uszkodzeniu kolejki telefon nadaje pozostałym punktom numery z nowego bloku, także tym, których paczka dotarła bez wiedzy telefonu. Serwer zapisuje taki punkt dwa razy, ale liczy raz: po sprawdzeniu receiptów pomija w `route_path` i w GPX z czasami punkt o tym samym czasie i położeniu co wcześniejszy. Samo sprawdzenie widzi wszystkie zapisane punkty, więc kopia nigdy nie zastępuje brakującego. Serwer wdróż przed aplikacją, która nadaje numery na nowo.

`sync_path`, który dotrze po ustawieniu `end_time`, nie zmienia zapisanej trasy: dostaje `200` i `path unchanged`, więc klient nie ponawia wysyłki.

## Awarie

| Awaria | Zachowanie |
|---|---|
| brak sieci | nagrywaj lokalnie, zachowaj outbox |
| timeout po wysłaniu | retry tego samego batch identity |
| przeciążenie | respektuj Retry-After, niczego nie kasuj |
| kill procesu | odzyskaj trwały local state i Activity identity |
| brak klucza szyfrowania | fail closed |
| brak pełnego receipt coverage | brak durable-success |

## Background recording != live tracking

Proofy mobile potwierdzają trwałość background/locked recording i recovery. Nie dowodzą automatycznie, że zdalny live tracking ma określony freshness przy screen-off.

## PAUSE/RESUME — decyzja trwałości

Od 2026-09-30 semantyka PAUSE nie jest już otwartą decyzją.

- PAUSED zachowuje ten sam Activity identity;
- stan PAUSED jest persystowany w zaszyfrowanym tracking state;
- producer GPS jest fence'owany/zatrzymany, ale zapisany już buffer/outbox może dalej się synchronizować;
- czas pauzy nie wchodzi do ride elapsed;
- relaunch przywraca PAUSED bez automatycznego startu producenta GPS;
- Resume resetuje ciągłość GPS i pierwszy zaakceptowany punkt zaczyna nowy segment;
- Finish z PAUSED używa normalnej trwałej finalizacji.

Pełny kontrakt: [Mobile Ride Flow v1](../design/MOBILE_RIDE_FLOW_V1.md).

Live-delivery freshness SLO i offline start pozostają osobnymi decyzjami architektonicznymi.

## Powiązane

- [Architektura](ARCHITECTURE.md)
- [ADR 011](../adr/011-telemetry-ingest-durability-under-load.md)
- [ADR 015](../adr/015-critical-data-acknowledgement.md)
- [Mobile operations](operations/MOBILE.md)
- [Ride flow](../design/MOBILE_RIDE_FLOW_V1.md)
- [Mobile runtime acceptance](../quality/MOBILE_RUNTIME_ACCEPTANCE_V1.md)
