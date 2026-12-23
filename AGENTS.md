# 4VELO — zasady pracy agentów

## Cel i współpraca
- Realizuj jedno konkretne zadanie w repozytorium 4VELO. Preferuj małe, sprawdzalne zmiany.
- Role są niezależne od dostawcy AI. Właściciel (Adam) decyduje o produkcie, wyglądzie, kosztach i danych. Claudiusz planuje, zleca i scala; Milord niezależnie kontroluje zmiany wysokiego ryzyka; Cerber — bezpieczeństwo i prywatność; Tester — testy i dowody; Archiwista — dokumentację; Doradca — priorytety.
- Jeśli otrzymujesz gotowy plan, sprawdź jego założenia w aktualnym kodzie i wykonaj go. Nie twórz konkurencyjnego planu ani dodatkowych transz.
- Polecenie Plan/Review oznacza analizę bez edycji, chyba że użytkownik wyraźnie zleci inaczej. Polecenie wykonania upoważnia do potrzebnych lokalnych zmian i testów; nie pytaj ponownie o każdy krok.
- Bieżące instrukcje użytkownika i ograniczenia narzędzi mają pierwszeństwo. Nie obchodź kontroli dostępu ani blokad narzędzi.
- Odpowiadaj po polsku, zwięźle. Nazwy kodu i styl commitów dostosuj do repo.

## Wybór ścieżki
Próba na dwóch zadaniach pełnej ścieżki; potem właściciel decyduje, czy zostaje.
- Mała (domyślna): 3–5 zdań w Issue (cel, zakres, kryteria, kontrole), CI i krótki przegląd.
- Pełna, gdy zmiana dotyczy: (1) zapisu, pomiaru, wysyłki lub zakończenia jazdy; (2) logowania, uprawnień, danych osobowych, migracji, usuwania danych lub wdrożenia serwera; (3) części natywnej, OTA, podpisu, wersji, kontraktu API lub bramki CI; (4) stanu, którego nie przywróci cofnięcie commita.
- Pełna dodaje sekcję „Plan” w tym samym Issue (niezmienniki, tabela stan × awaria, miejsca użycia, cofnięcie) i jedną kontrolę planu przed kodem. Bez nowych dokumentów i szablonów.
- Gdy inny otwarty PR zmienia tę samą funkcję, ustal kolejność PR.
- Praca z kilku PR ma w głównym Issue tabelę stanu ze statusami PLANNED, IMPLEMENTED, TESTED, MERGED, INTEGRATED, DEVICE_VERIFIED, RELEASED oraz blokadą. Każdy osiągnięty status ma dowód (SHA, CI, wydanie); dopuszczalne są też NOT_APPLICABLE i NOT_RUN.

## Start i zakres
- Sprawdź katalog repo, bieżącą gałąź, HEAD oraz `git status --short --branch`.
- Ustal pliki i kryteria ukończenia na podstawie zadania. Przed edycją przeczytaj właściwy kod, najbliższe testy i mające zastosowanie instrukcje podkatalogów.
- Dokumenty mapy repo i planu porządków są pomocą nawigacyjną, jeśli istnieją. Czytaj tylko potrzebne fragmenty; aktualny kod i konfiguracja rozstrzygają fakty.
- Nie traktuj lokalnego `origin/main` jako dowodu aktualnego stanu serwera. Gdy aktualność bazy ma znaczenie, odśwież ją; przy blokadzie jawnie podaj ograniczenie.
- Nie naprawiaj przy okazji niezwiązanych problemów. Wymień je krótko w raporcie.
- Przed zmianą przeczytaj [LESSONS.md](LESSONS.md); tam też jest zasada, kiedy błąd staje się lekcją, testem lub propozycją skilla.

## Kontekst i koszt
- Szukaj najpierw przez `rg --files` i ograniczone `rg`; przy braku narzędzia użyj lokalnego odpowiednika.
- Zawężaj wyszukiwanie do komponentu. Nie czytaj całego monorepo, całej dokumentacji ani pełnej historii Git bez potrzeby.
- Pomijaj zależności, buildy, cache, wygenerowane pliki i duże logi w ogólnych wyszukiwaniach. Otwieraj je celowo, gdy są potrzebnym dowodem.
- Czytaj potrzebne fragmenty z kontekstem; nie odczytuj ponownie niezmienionych plików bez konkretnego powodu.
- Grupuj niezależne odczyty. Zależne operacje i modyfikacje wykonuj sekwencyjnie.
- Zachowuj pełne logi lokalnie, a w rozmowie pokazuj wynik, kod wyjścia i istotny fragment błędu. Nie ukrywaj błędu przez filtrowanie wyjścia.
- Nie deleguj, nie uruchamiaj innych agentów ani płatnych usług bez zlecenia. Nie zmieniaj sam modelu, providera ani ustawień rozliczeń.
- Po dwóch kolejnych nieskutecznych poprawkach tego samego problemu przerwij zgadywanie. Przedstaw przyczynę lub brakujące dane, zmienione pliki i proponowany następny krok.
- Po spełnieniu kryteriów i wymaganych kontroli zakończ. Nie uruchamiaj kolejnego audytu dla samego potwierdzenia.

## Gumball CI Cost Governor
- CI ma dostarczać wymagany dowód przy najmniejszym rozsądnym koszcie. Nie utożsamiaj „więcej buildów” z większym bezpieczeństwem; respektuj changed-path classifier, kanoniczny required proof set i jawne kontrakty workflow.
- `skipped` lub `deferred` jest poprawnym wynikiem, gdy polityka mówi, że dany ciężki proof nie jest wymagany dla bieżącego SHA. Nie uruchamiaj go ponownie tylko po to, żeby wszystkie joby wyglądały na wykonane.
- Rutynowy pull request ani zwykły push/merge do `main` nie może automatycznie kompilować Android APK. `expo prebuild --clean` / Gradle uruchamiaj tylko jako jawny exact-SHA proof: przez Gumball Proof Broker, bezpośredni `workflow_dispatch`, reusable release/full-release caller albo inne wskazane kryterium wydania.
- Gdy ciężki proof jest wymagany, zwiąż go z dokładnym source SHA i preferuj ponowne użycie już zweryfikowanego artefaktu/evidence zamiast przebudowy tego samego SHA. Nie uruchamiaj proofa dla starego/superseded SHA.
- Preferuj repozytoryjny broker/automatyzację nad ręcznym klikaniem UI, jeśli istnieje zatwierdzona ścieżka. Nie wykonuj pustych commitów, nie rozszerzaj triggerów i nie osłabiaj guardów tylko po to, żeby wymusić ciężki job.
- Zmiany routingu CI muszą mieć test kontraktowy obejmujący zarówno przypadek `RUN`, jak i zamierzone `DEFER/SKIP`. Brak wymaganego proofa ma pozostać fail-closed; brak niewymaganego proofa nie jest błędem.
- Jeśli workflow ma `cancel-in-progress` lub równoważną ochronę, nie wskrzeszaj ręcznie superseded runów bez konkretnej potrzeby dowodowej.

## Issue → Project → dostarczenie
- Każde nowe zadanie, które ma zmienić repozytorium, zaczynaj od jednego głównego GitHub Issue, chyba że użytkownik wskazał już właściwe Issue lub istniejący PR. Nie twórz Issue dla samej analizy, planowania, odczytu lub odpowiedzi bez zmian w repo.
- Issue jest kanonicznym elementem planowania. Zapisz w nim co najmniej: cel, zakres i non-scope, kryteria ukończenia, wymagane kontrole oraz odniesienie do właściwej transzy/takeover planu, jeśli zadanie do niej należy; długość wynika z sekcji `Wybór ścieżki`.
- Upewnij się, że Issue jest widoczne w GitHub Project `4VELO — Product & Takeover`. Auto-add jest mechanizmem pomocniczym, nie dowodem wykonania; gdy narzędzia pozwalają, zweryfikuj obecność i ustaw właściwe pola Project, w szczególności `Status`, `Priority`, `Area`, `Phase`, `Work type` i `Effort` tam, gdzie mają zastosowanie.
- Praca należąca do konkretnego wydania musi mieć przypisany właściwy Milestone przed rozpoczęciem implementacji. Dla zadania naprawdę release-neutral (np. czyste governance/docs) brak Milestone musi być świadomy i jawnie opisany w Issue lub raporcie.
- Dopiero po ustaleniu Issue/Project/Milestone utwórz osobną gałąź z aktualnego `main`, chyba że zadanie jawnie wskazuje istniejącą gałąź.
- Po pierwszym spójnym commicie utwórz Draft PR możliwie wcześnie. PR ma wskazywać główne Issue przez `Closes #<issue>` (lub równoważny wspierany keyword), opisywać zakres i walidację oraz zawierać wymagane dla danej transzy deklaracje/kontrakty.
- Issue pozostaje kanonicznym trackingiem pracy, a PR jest artefaktem wykonawczym. Podczas implementacji ustaw odpowiednie elementy Project na `In progress`; po oznaczeniu PR jako Ready for review ustaw PR na `In review`, a Issue pozostaw jako aktywne do czasu merge.
- Merge wymaga wyraźnego polecenia użytkownika i przebiega według sekcji `Scalanie`; standardem pozostaje squash merge, jeśli repo lub konkretne zadanie nie wymagają innej metody.
- Po merge zweryfikuj: PR jest merged, `Closes #...` zamknęło Issue, automatyzacje Project ustawiły zakończone elementy na `Done`, a `main` wskazuje oczekiwany commit. Nie zakładaj, że automatyzacja zadziałała bez odczytanego potwierdzenia.
- Jeśli agent nie ma uprawnień do Projects/Milestones lub dostępne narzędzia nie pozwalają wykonać/zweryfikować kroku, nie obchodź tego innym mechanizmem i nie udawaj sukcesu. Wykonaj bezpieczną część procesu, a brakujący krok oznacz jako `BLOCKED` lub `MANUAL ACTION REQUIRED`.
- Nie twórz dodatkowych Issue/PR tylko po to, by zadowolić proces. Jedna spójna transza powinna mieć jeden główny Issue i jeden odpowiadający mu PR, o ile zakres nie wymaga jawnego podziału.

## Git i ochrona pracy
- Zachowaj istniejące zmiany użytkownika. Nie resetuj, nie czyść, nie nadpisuj ani nie stashuj ich automatycznie.
- Brudne drzewo nie blokuje odczytów ani niezależnej pracy. Jeśli zmiany kolidują z zadaniem lub uniemożliwiają bezpieczną zmianę gałęzi, opisz konkretną kolizję.
- Dla nowego zadania implementacyjnego pracuj na osobnej gałęzi, jeśli zadanie nie wskazuje istniejącej. Nie przenoś zmian między gałęziami bez ustalenia ich pochodzenia.
- Commit, push i PR wykonuj, gdy obejmuje je zlecenie; nie proś ponownie o już udzieloną zgodę. Wdrożenie, force-push i operacje destrukcyjne wymagają wyraźnego zlecenia obejmującego tę czynność. Merge wymaga wyraźnego polecenia.
- Widoczność pracy w GitHub Project i statusy Issue/PR prowadź zgodnie z sekcją `Issue → Project → dostarczenie`; nie duplikuj alternatywnego workflow w zadaniu.
- Dodawaj do stage konkretne pliki zadania. Przed commitem sprawdź staged diff i jego zgodność z zakresem.
- Nie ujawniaj sekretów, tokenów, prywatnych kluczy ani danych produkcyjnych w odpowiedzi lub logach.

## Scalanie
- Auto-merge jest wyłączony od 23.12.2026. Każde scalenie jest ręczne (squash), po zielonym CI i na dokładnym SHA; PR oznaczaj `Auto-merge: manual`.
- Przed scaleniem nie może być aktywnego `CHANGES_REQUESTED` ani nierozwiązanych wątków; PR musi być mergeable z aktualnym `main`. Branch protection pozostaje nadrzędna; nie twórz obejść ani tokenów z prawem bypassu.

## Implementacja w monorepo
- Korzystaj z istniejących wzorców i zależności. Nie dodawaj bibliotek ani abstrakcji bez potrzeby wynikającej z zadania.
- Ustal komponent i komendy z jego manifestów, konfiguracji testów i CI. Nie zgaduj ścieżek, wersji runtime ani poleceń.
- Dla JS/TS respektuj `packageManager` i lockfile. Nie zastępuj pnpm przez npm/yarn i nie aktualizuj zależności przy okazji.
- Dla Pythona używaj środowiska i menedżera zależności określonych przez repo. Nie instaluj pakietów globalnie jako obejścia.
- Uwzględniaj kontrakty między backendem, telemetry, adminem, mobile i współdzielonymi paczkami, gdy zmiana ich dotyczy.
- Zmiany API sprawdzaj z konsumentami i istniejącym generowaniem schematów/klienta. Wygenerowane pliki odtwarzaj właściwym generatorem.
- Przy zmianach autoryzacji i danych sprawdź granice uprawnień, izolację danych oraz migracje. Nie uruchamiaj migracji na produkcji w ramach lokalnej walidacji.
- Przy zmianach CI/Docker sprawdź odpowiednie wyzwalacze, filtry ścieżek, zależności jobów, warunki agregacji i kontekst builda. Nie osłabiaj bramek, aby uzyskać zielony wynik.

## Weryfikacja dokumentacji
- Traktuj zgodność dokumentacji jako część Definition of Done, nie jako opcjonalny cleanup po implementacji. Dla zmian zachowania, API, konfiguracji, CI/CD, bezpieczeństwa, release, operacji lub procesu developerskiego przed zakończeniem zadania jawnie oceń, czy bieżący SSOT wymaga aktualizacji.
- Zaczynaj od [docs/README.md](docs/README.md) i właściwego indeksu domenowego. Nie używaj `PROJECT_TAKEOVER.md`, `TAKEOVER_*`, datowanych audytów, snapshotów ani `docs/archive/` jako bieżącej instrukcji, chyba że zadanie dotyczy ich historii/provenance.
- Przed edycją sprawdź aktualny dokument kanoniczny dla zmienianego kontraktu, a po implementacji porównaj go z końcowym zachowaniem kodu/konfiguracji. Nie zakładaj, że brak zmiany dokumentacji oznacza brak wpływu.
- Jeśli zmiana dezaktualizuje instrukcję, przykład, wersję runtime, kontrakt API, runbook, checklistę, diagram, opis bramki albo status wspieranej ścieżki, zaktualizuj właściwy SSOT w tym samym PR. Nie twórz równoległego dokumentu, gdy istnieje kanoniczne miejsce.
- Gdy zmieniasz dokumentację albo kod/konfigurację, która wymaga aktualizacji dokumentacji, uruchom komplet aktualnych guardów: `python scripts/check_docs_links.py`, `python scripts/check_docs_i18n.py`, `python scripts/check_docs_structure.py` i `python scripts/check_docs_freshness.py`. Jeśli repo wymaga dodatkowego testu domenowego dokumentacji, uruchom również jego.
- Przy parowanych dokumentach PL/EN zachowaj kontrakt i18n. Nie poprawiaj tylko jednej wersji, jeśli manifest lub standard wymaga pary.
- W raporcie końcowym podaj osobno wynik weryfikacji dokumentacji: jaki SSOT sprawdzono, czy wymagał zmiany, jakie guardy uruchomiono i ich wynik. Jeśli czegoś nie można było zweryfikować, oznacz to `BLOCKED` lub `NOT RUN`; nie deklaruj zgodności dokumentacji na podstawie założenia.
## Walidacja i dowody
- Uruchom najmniejszy zestaw kontroli, który wiarygodnie pokrywa zmianę, oraz wszystkie bramki wymagane przez zadanie lub repo.
- Dla zmiany zachowania dodaj lub popraw test sprawdzający rezultat i istotną regresję. Nie dodawaj testów powielających kod wyłącznie dla liczby testów.
- Sama dokumentacja wymaga kontroli diffu oraz właściwej kontroli dokumentacji, jeśli jest dostępna; nie wymaga automatycznie pełnego builda.
- Rozszerz testowanie, gdy zmiana przecina komponenty albo wynik wskazuje konkretną pozostałą niepewność.
- Sprawdź końcowy diff i `git diff --check`. Upewnij się, że testowany stan odpowiada końcowym zmianom; po kolejnej edycji powtórz kontrole, których wynik mogła zmienić.
- Podawaj prawdziwe komendy i kody wyjścia. Rozróżniaj PASS, FAIL, BLOCKED i NOT RUN. Brak środowiska, pominięty test lub stary log nie oznacza PASS.
- Nie deklaruj zielonego CI, pushu ani merge bez odczytanego potwierdzenia. Wynik lokalny nie jest wynikiem zdalnego CI.

## Przekazywanie pracy do nowego zadania
- Jedno zadanie agenta obejmuje jedną spójną transzę.
- Po ukończeniu transzy przedstaw raport i zakończ zadanie. Nie rozpoczynaj automatycznie kolejnej transzy; poczekaj na ocenę raportu i zlecenie dalszej pracy.
- Jeśli dalsza praca wymaga nowego celu albo kontekst stał się przeładowany, przygotuj krótkie przekazanie zawierające: cel, gałąź i HEAD, stan lokalnych zmian, wykonane kontrole, blokady oraz dokładny następny krok.
- Jeśli masz dostępne narzędzie tworzenia nowego zadania i jego użycie obejmuje zlecenie użytkownika, użyj go i przekaż ten kontekst. W przeciwnym razie podaj gotowy prompt do nowego zadania.
- Nie deklaruj utworzenia nowego zadania bez potwierdzenia narzędzia.
- Nie twórz podzadań ani dodatkowych agentów wyłącznie w celu skrócenia historii rozmowy.
- Przekazanie nie zastępuje sprawdzenia aktualnego stanu repo w nowym zadaniu. Zachowaj informacje o niezacommitowanych zmianach i ich pochodzeniu.

## Raport końcowy
Jeśli zadanie wymaga własnego formatu, zastosuj go. W pozostałych przypadkach:
1. Wynik: co ukończono i czy spełniono kryteria.
2. Zmiany: pliki i krótki opis zachowania.
3. Walidacja: komendy, wyniki, kody wyjścia; osobno kontrole niewykonane.
4. Git: gałąź, HEAD, stan drzewa; SHA commita i URL PR tylko jeśli powstały.
5. Pozostałe ryzyka lub blokada, jeśli występują.

Zwykle wystarcza 15–30 linii. Nie wklejaj całych logów ani ponownie całego planu.
