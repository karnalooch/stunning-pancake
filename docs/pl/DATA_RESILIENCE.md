# Odporność danych — 4VELO

| | |
|--|--|
| **Status** | ✅ Active |
| **Document class** | REFERENCE |
| **Owner role** | Mobile Lead / Platform Lead |
| **Last reviewed** | 2026-12-26 |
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

## Start bez serwera

Gdy serwera nie da się zapytać (brak sieci, limit, awaria 5xx albo konto zalogowane tylko offline), START nagrywa jazdę pod lokalnym, ujemnym numerem. Działa to tylko dla zalogowanego, wcześniej potwierdzonego konta; odmowa 4xx nadal zatrzymuje START. Cała pamięć jazdy zostaje pod numerem lokalnym. O numer serwera telefon pyta dopiero, gdy coś ma go opuścić: paczka, `finalize-durable` albo trasa. Żądanie jest zapisane (`ride_server_ids`, `mobile/src/services/rideIds.ts`) i powtarzane z tym samym `start_time`, więc zgubiona odpowiedź, restart ani dwóch nadawców nie tworzą drugiej jazdy. Pełny kontrakt: [runbook mobile](operations/MOBILE.md). Warunki po stronie serwera trzeba wdrożyć przed aplikacją, która tak działa.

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

**Jazda bez punktu.** Serwer kończy ją tylko wtedy, gdy telefon poda `no_points: true`, a serwer nie ma ani punktu, ani potwierdzenia tej jazdy; inaczej `409 points_exist`.

**Jak długo serwer czeka na zakończenie.** Punkty i potwierdzenia niezakończonej jazdy zostają razem do 90 dni od przyjęcia przez serwer jej ostatniej paczki, a nie od nagrania. Potem są usuwane razem i jazdy nie da się już zakończyć: `409`, także gdy później przyjdzie spóźniona paczka. Bez żadnego potwierdzenia oraz po zakończeniu jazdy punkty są trzymane 30 dni. Punkt z datą z przyszłości (zły zegar telefonu) znika 30 dni po swojej dacie, a nie razem z resztą. Kontrakt: [T72](../security/T72_DATA_LIFECYCLE_CONTRACT.md).

**Wysyłka bez otwartej aplikacji (Android).** Zakończoną jazdę, która czeka na serwer, wysyła też WorkManager po powrocie sieci, również po zamknięciu aplikacji i restarcie telefonu.

## Awarie

| Awaria | Zachowanie |
|---|---|
| brak sieci | nagrywaj lokalnie, zachowaj outbox |
| timeout po wysłaniu | retry tego samego batch identity |
| przeciążenie | respektuj Retry-After, niczego nie kasuj |
| kill procesu | odzyskaj trwały local state i Activity identity |
| brak klucza szyfrowania | fail closed |
| jazda niezakończona 90 dni od ostatniej przyjętej paczki | punkty i potwierdzenia usunięte razem; zakończenie daje dalej `409` |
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

SLO świeżości live pozostaje otwartą decyzją, podobnie jak fail-closed autorytet uwierzytelnienia telemetrii i ewentualny trwały journal w Redis.

Czas po zmianie zegara telefonu, stan na `main`:

- Naprawione (#772): start, pauzy, koniec i czas jazdy nie cofają się razem z zegarem (`rideClock.ts`); serwer nie zapisuje ujemnego czasu trwania, gdy starsza aplikacja poda koniec przed startem. Część serwerowa wymaga wdrożenia.
- Naprawione (#773): przerwa po cofnięciu zegara liczy uśpienie telefonu dzięki natywnemu `elapsedRealtimeMs`. Potrzebny jest APK, który go ma; bez niego zegarem jest `performance.now()`, jak dotąd.
- Nadal otwarte: cofnięcie mniejsze niż sen nie jest wykrywane, sprawdzanie pozycji sprzed Startu nadal używa `performance.now()`, a przestawienie zegara do przodu zawyża przerwę (#799); pauza wysyłki po 429/503 wydłuża się po cofnięciu zegara (#776).

Otwarte są też: zakończenie z `distance` spoza skończonych liczb nieujemnych jest nadal przyjmowane (#804), a przy ochronie burst drugi telefon może zamknąć jazdę pierwszego jako pustą (#806).

## Trasa z pliku GPX (#933, włączone w #947)

To nie są dane jazdy i nie należą do łańcucha trwałości: po utracie wystarczy wybrać plik jeszcze raz. Trasa może wskazywać, gdzie ktoś mieszka, więc ma osobny plik MMKV (`guide-route-encrypted-v1`, AES-256) i osobny klucz w SecureStore, inny niż jazdy i zgłoszenia. Trzymane są tylko uproszczona linia, nazwa do pokazania i numer konta; najwyżej jedna trasa, bez kopii pliku, nic na serwerze ani w logach. Wylogowanie i „Usuń trasę” czyszczą magazyn i usuwają jego klucz; inne konto potwierdzone przez serwer robi to samo, co kończy również nieudane wcześniej usunięcie. Pusty plik, bez klucza nie do odczytania, znika po następnym uruchomieniu aplikacji, gdy serwer potwierdzi konto: skasowanie otwartego magazynu zamyka aplikację (#952). Następna trasa dostaje nowy klucz. Wygaśnięcie sesji niczego nie usuwa. Bez SecureStore trasa nie jest zapisywana, a nagrywanie działa jak dotąd. Plik i klucz powstają dopiero po wczytaniu trasy; przy `ROUTE_GUIDE_ENABLED = false` nie powstają. Wydane wersje jej nie usuwają, więc cofając włączoną funkcję zostawiamy usuwanie w kodzie.

## Powiązane

- [Architektura](ARCHITECTURE.md)
- [ADR 011](../adr/011-telemetry-ingest-durability-under-load.md)
- [ADR 015](../adr/015-critical-data-acknowledgement.md)
- [Mobile operations](operations/MOBILE.md)
- [Ride flow](../design/MOBILE_RIDE_FLOW_V1.md)
- [Mobile runtime acceptance](../quality/MOBILE_RUNTIME_ACCEPTANCE_V1.md)
