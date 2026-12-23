# Po MVP — szkic propozycji (2026-12-22)

| | |
|--|--|
| **Status** | PROPOZYCJA — nic tu nie jest decyzją ani planem |
| **Document class** | SNAPSHOT |
| **Owner role** | Product (do przejrzenia przez właściciela) |
| **Data** | 2026-12-22, zaktualizowany 2026-12-23 |
| **Baza** | `main` = `071e04c7`, Issues otwarte 2026-12-23 |

**MVP** to tu Milestone `v0.4.0 — Android Pilot RC`, zamykany próbami z #157. Ten szkic zbiera to, co już zapisano na później w Issues i docs. Nie tworzy zadań i nie zmienia kolejności MVP. Rozmiary są zgrubne i względne (S, M, L, XL), bez terminów.

## Proponowana kolejność

1. **A** przed zaproszeniem kogokolwiek poza właścicielem.
2. **B** równolegle z pierwszymi testerami, bo poprawia zaufanie do liczb.
3. **C** przed publicznym wydaniem.
4. **D–G** dopiero po informacji zwrotnej od testerów.

## A. Warunki dla pierwszych testerów (v0.5.0)

| Pomysł | Źródło | Rozmiar | Zależności |
|---|---|---|---|
| Droga nowej osoby: rejestracja i pierwsza jazda | #713 | L | #578, #474 |
| Serwer domowy wystawia potrzebne adresy | #578, #474 | M | kontrola bezpieczeństwa każdego prefiksu |
| Usunięte konta nie wracają z kopii | #732 | M | kopia z #726 |
| Fail-closed dla podpisu i uwierzytelnienia telemetrii | #395, PR #420, #343 | M | działanie właściciela na sekretach |
| Dane na telefonie powiązane z kontem, limit ponowień | #471, #791 | M | — |
| Wiarygodne zaliczanie jazd | #484 | M | BRouter na serwerze domowym |
| Zestaw telefonów do prób | #509 | S | urządzenia |
| Wydarzenia: pusty ranking i 404 | #613, #614, Draft #822 | S–M | decyzja o udziale organizacji-przeciwnika |
| Walidacja `distance`, pusta jazda z drugiego telefonu | #804 (Draft #826, #841), #806 | S–M | — |
| Zawodnicy bez omyłkowych powiadomień push | #829, Draft #830 | S | — |

**Ryzyka:** to pierwsze dane obcych osób (lokalizacja); publiczny lub współdzielony dostęp do serwera domowego zmienia model zagrożeń.
**Otwarte pytania:** Jak testerzy łączą się z serwerem (prywatna sieć czy publiczny adres)? Ilu ich jest? Czy ranking i nagrody mają działać w pilotażu, czy być ukryte?

## B. Wiarygodność pomiaru

| Pomysł | Źródło | Rozmiar | Zależności |
|---|---|---|---|
| Jeden zegar liczący sen urządzenia | #799 (oraz #774–#776 w MVP) | M | #772 i #773 są już zamknięte |
| Błądzenie GPS przy staniu i chodzeniu | #500 | M–L | jazdy o znanym dystansie |
| Przewyższenie: strome podjazdy z pauzami, progi | #805 | M | jazdy o znanym przewyższeniu |
| Średnia po przerwie, powiadomienie | #565 | S | — |
| GPX: wysokość nad poziomem morza | #643 | M | patrz rozpoznanie |

**Ryzyko:** filtr błądzenia może gubić metry z prawdziwej wolnej jazdy. Zmiany pomiaru bez nagranych jazd wzorcowych mogą pogorszyć wynik niezauważalnie.

**Rozpoznanie (#643):** Android ma [`AltitudeConverter`](https://developer.android.com/reference/android/location/altitude/AltitudeConverter) (od API 34) i zgodnościowy [`AltitudeConverterCompat`](https://developer.android.com/reference/androidx/core/location/altitude/AltitudeConverterCompat) w AndroidX. Aplikacja wspiera od API 29, a `expo-location` według #643 oddaje wysokość nad elipsoidą. Możliwe drogi: przeliczenie w module natywnym albo na serwerze z modelem geoidy. Zakresu działania wersji Compat na API 29–33 nie zweryfikowano.

## C. Publiczne wydanie (v1.0.0)

| Pomysł | Źródło | Rozmiar | Zależności |
|---|---|---|---|
| Ponowna decyzja o oknie 60 s tokenu odświeżania | #465 (blokuje wydanie) | S | ocena bezpieczeństwa |
| Unikalny e-mail, 401 zamiast 500 | #623, #752 | S | najpierw zapytanie o duplikaty |
| Dopracowanie ról TENANT_ADMIN i GLOBAL_OWNER | #302, #305 | M | — |
| WebSocket: potwierdzenie paczki albo usunięcie drogi | #675 | M | ADR 011 i 015 |
| Stan baterii, sieci, noc, czytnik ekranu | #485 | M | próby na telefonie |
| Porządki serwera | #739, #753, #552 | S | — |
| Usuwanie konta przez użytkownika, zasady sklepu | **brak Issue** | M–L | prawnik, strona WWW |

**Rozpoznanie (Google Play):** aplikacja z zakładaniem kont musi dawać drogę usunięcia konta i danych, także przez adres WWW ([zasady](https://support.google.com/googleplay/android-developer/answer/13327111)). Lokalizacja w tle wymaga deklaracji i akceptacji w Play Console ([pomoc](https://support.google.com/googleplay/android-developer/answer/9799150)). W `mobile/src` i `backend/users` nie znaleziono samodzielnego usuwania konta (wyszukiwanie po nazwach, nie pełny przegląd). Kod pobierany przez OTA trzeba sprawdzić z zasadami sklepu, co zapisano już w #560.

**Otwarte pytania:** Czy v1.0.0 ma iść do Google Play, czy jako APK? Czy iOS jest w planie (repo ma konfigurację, brak dowodów prób)?

## D. Ekran jazdy i czujniki

| Pomysł | Źródło | Rozmiar | Zależności |
|---|---|---|---|
| Czujniki Bluetooth: tętno, kadencja, prędkość, moc | #508 | XL (najpierw samo tętno: L) | nowy APK, zgody, ocena prywatności |
| Noc na ekranach wejścia i Start | README PIERWSZA-JAZDA-01 | S–M | paleta nocna |
| „Dołącz później” do wydarzenia | README PIERWSZA-JAZDA-01 | S | #713 |
| Ekrany drugorzędne: trendy, historia, wydarzenia | [Product UX v2](../design/PRODUCT_UX_V2.md) UI-3 | L | dane z serwera |
| Usunięcie starych ekranów | #727, UI-4 | M | czysta jazda na nowym wyglądzie |

Układ pól, mapa i przesuwane ekrany (#704, #719, #820, #833) oraz OTA (#560) **należą do MVP** i nie są tu liczone.

**Ryzyka:** tętno to dane o zdrowiu (osobna zgoda, inne obowiązki). Utrata połączenia z czujnikiem nie może wpływać na zapis GPS. Większe zużycie baterii.
**Rozpoznanie:** kandydatem jest `react-native-ble-plx` z wtyczką [`@config-plugins/react-native-ble-plx`](https://www.npmjs.com/package/@config-plugins/react-native-ble-plx); wymaga własnej budowy, nie działa w Expo Go. Źródła różnie podają licencję (MIT i Apache-2.0), więc trzeba ją sprawdzić w wybranej wersji. Zgodności z React Native 0.83 i pracy przy zgaszonym ekranie nie sprawdzono.
**Otwarte pytania:** Jakie czujniki właściciel ma do prób? Czy tętno w ogóle ma trafiać na serwer?

## E. Społeczność i sponsorzy

| Pomysł | Źródło | Rozmiar | Zależności |
|---|---|---|---|
| Działający ranking miasta i wydarzenia | #613, #739, karta Klub | M | #484 |
| Nagrody i vouchery w nowym wyglądzie | FAQ, USER_PANEL_VISION | L | wiarygodne punkty, sponsor |
| Edytor wyglądu voucherów, portal ekologiczny, studio trenera AI | [ROADMAP_V3 §7](../admin/ROADMAP_V3.md), [ADR 007](../adr/007-ai-coaching-architecture.md) | L–XL każdy | realny klient |
| Materiały i środowisko pokazowe | [gtm/](../gtm/README.md), [demo](../todo/demo-environment.md) | M–L | decyzja o sprzedaży |

**Ryzyko:** budowa dla sponsorów i miast przed pierwszymi użytkownikami. Nagrody o wartości pieniężnej przyciągają oszustwa.
**Otwarte pytanie:** Kto jest pierwszym klientem: zawodnicy, ekipy czy miasto?

## F. Dane i interoperacyjność

| Pomysł | Źródło | Rozmiar | Zależności |
|---|---|---|---|
| Re-weryfikacja wsadowa, odcisk trasy | [P2_ROADMAP F3](../admin/P2_ROADMAP.md) | L | #484, prawdziwe jazdy |
| Import GPX | P2_ROADMAP F6 (opcjonalne) | M–L | ochrona przed oszustwem |
| Kolejka zdarzeń Kafka/Pulsar | [ADR 011](../adr/011-telemetry-ingest-durability-under-load.md), odłożone | XL | tylko po przekroczeniu SLO Redis |

Integracja ze Stravą jest wyłączona (#702); ten szkic nie proponuje jej przywrócenia.

## G. Utrzymanie (w tle)

| Pomysł | Źródło | Rozmiar |
|---|---|---|
| Kopie bazy: powiadomienie, ponowienie, próby odtworzenia | #748, #746 | M |
| Ostrzeżenie o długo otwartych jazdach, test paczki GPS | #834, #831 (v0.5.0) | S |
| CI: kontrakt workflow, auto-merge `startup_failure` | #765, #764, #766 | S–M |
| Dowód wizualny i narzędzia wyglądu | #416, #401, #423 | M |
| K8s: wolumen Postgresa poza `PGDATA` (utrata danych) | #453 | S |
| Wspólne kontrolki CI | #148 (czeka na inne repo) | M |
| Przegląd architektury i runbook nowego PC | #389, #260 | S (sprawdzić, co zostało) |

## Pytania do właściciela na początek

1. Czy kolejność A → B → C jest dobra, czy pilotaż ma czekać na dokładność pomiaru?
2. Czy grupa E ma być w ogóle rozwijana, dopóki nie ma użytkowników?
3. Czy po MVP powstanie jeden dokument roadmapy w repo (dziś go brak)?
