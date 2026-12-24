# Domowe środowisko testowe 4VELO
| | |
|--|--|
| **Status** | Active |
| **Owner role** | Platform maintainer |
| **Last reviewed** | 2026-12-21 |
| **Audience** | Developers and operators |
| **lang** | pl |
| **translation** | [English](../../en/operations/HOME_LAB.md) |
| **translation_status** | reviewed |
| **translation_reviewed** | 2026-09-29 |
| **canonical_path** | docs/pl/operations/HOME_LAB.md |

---

Domowy lab odtwarza granice usług używane przez pilota, ale korzysta wyłącznie z lokalnego projektu Compose `4velo-home`, prywatnego pliku `.env.home` i wolumenów Dockera. Nie kopiuj do niego sekretów ani danych produkcyjnych.

Używaj `python scripts/home_lab.py ...` jako jedynej kanonicznej ścieżki sterowania. Gołe `docker compose ...` nie jest równoważne, ponieważ Compose automatycznie dołącza `docker-compose.override.yml`; ścieżka pilota świadomie i jawnie warstwuje wyłącznie `docker-compose.yml`, a po nim `docker-compose.home.yml`.

## Wymagania

- Git;
- Node.js 24.21.0 i pnpm 12.4.2 przez Corepack;
- Python 3.12;
- Docker Desktop albo Docker Engine z Docker Compose v2.

Kanoniczne wymagania hosta sprawdza read-only `python scripts/dev_doctor.py`; runbook nie utrzymuje osobnych, arbitralnych progów RAM/dysku.

## Pierwsze uruchomienie

```powershell
python scripts/home_lab.py init
python scripts/home_lab.py cold-start-smoke
```

`init` tworzy ignorowany plik `.env.home` i odmawia nadpisania istniejącego pliku. Generuje niezależne lokalne wartości dla hasła bazy, dedykowanego `ADMIN_PASSWORD` GLOBAL_OWNER-a, Django `SECRET_KEY`, sekretu podpisującego JWT telemetrii oraz klucza AES-256 do backupów. Wartości sekretów nigdy nie trafiają do evidence T87.

`up` waliduje warstwowy model Compose, uruchamia profilowane jednorazowe bootstrapy `backend_migrate` i `telemetry_migrate` z uprzywilejowanym właścicielem bazy, a dopiero potem startuje usługi runtime przez `up -d --build --wait` i sprawdza HTTP backendu, telemetrii i panelu GLOBAL_OWNER. Kontenery runtime backendu, workerów i telemetrii nigdy nie dostają credentiala właściciela migracji.

Dla home-labu utworzonego przed T87 **nie** usuwaj i nie generuj ponownie `.env.home` tylko po to, aby dodać to pole — obróciłoby to również hasło bazy i klucze podpisujące. Przed kolejnym `up` dopisz silny lokalny `ADMIN_PASSWORD` do istniejącego prywatnego pliku. Jeżeli konto GLOBAL_OWNER już istnieje, nie zmienia to jego dotychczasowego hasła; akceptacja logowania roli nadal należy do osobnego runtime smoke T86.

Domyślny rdzeń obejmuje PostGIS/TimescaleDB, Redis, Django, telemetry, global admin, podstawowy worker Celery i beat. Dodatki włączaj świadomie:

```powershell
$null | python scripts/home_lab.py up --routing
$null | python scripts/home_lab.py up --simulation
$null | python scripts/home_lab.py up --tracking
$null | python scripts/home_lab.py up --all-admin
```

Profile można łączyć. `simulation` uruchamia również BRouter i OSRM. Pierwsze przygotowanie danych routingu może pobrać duże pliki i potrwać znacznie dłużej niż start rdzenia.

## T90 — cold-start smoke i `DEV ENV READY`

Po zielonym doctorze i jednorazowym `init` kanoniczny dowód gotowości środowiska uruchamiaj jedną komendą:

```powershell
python scripts/home_lab.py cold-start-smoke
```

Ten sam prymityw migracyjny można też uruchomić jawnie do obsługi operatorskiej/debugowania:

```powershell
python scripts/home_lab.py migrate
```

Komenda działa fail-closed i z czystego stanu procesów wykonuje `down --remove-orphans` **bez `-v`**, więc zachowuje wolumeny i lokalne dane. Następnie waliduje dokładnie `docker-compose.yml` + `docker-compose.home.yml`, najpierw wykonuje jednorazowe bootstrapy `backend_migrate` i `telemetry_migrate`, a dopiero po sukcesie obu uruchamia `up -d --build --wait`. Sprawdza usługi rdzenia i HTTP backendu/telemetrii/GLOBAL_OWNER, brak oczekujących migracji Django oraz aktywne ścieżki PostgreSQL, Redis i głównego workera Celery.

Po pełnym PASS zapisuje pozbawione sekretów evidence powiązane z dokładnym SHA do `backups/home-lab/evidence/t90-dev-env-ready-*.json`. Tylko ten pełny kontrakt wypisuje `DEV ENV READY`. Nie używaj samego `docker compose up`, statusu kontenera ani pojedynczego health endpointu jako równoważnego dowodu.

Ponowne uruchomienie jest bezpieczne: smoke najpierw usuwa stare kontenery/orphans, ale nie usuwa nazwanych wolumenów. Po awarii częściowo uruchomiony stos może pozostać do diagnostyki; kolejny smoke zaczyna ponownie od kontrolowanego restartu.

## Codzienna obsługa

```powershell
python scripts/home_lab.py status
python scripts/home_lab.py check
python scripts/home_lab.py down
```

Na serwerze z timerem codziennej kopii przed ręcznym `up` [zatrzymaj codzienną kopię](#codzienna-kopia), a po pracy włącz ją z powrotem.

`check` wymaga uruchomienia wszystkich usług rdzenia oraz sprawdza HTTP backendu, telemetrii i panelu GLOBAL_OWNER. `down` zatrzymuje kontenery, lecz zachowuje wolumen bazy (`pgdata_ha`). Nie używaj `docker compose down -v`, jeżeli nie chcesz usunąć lokalnych danych.

## Panel GLOBAL_OWNER na tym komputerze

Panel działa tylko na tym komputerze, pod `http://localhost:3001`. Ani Tailscale Serve, ani sieć lokalna go nie widzą. Gdy lab działa w WSL, przeglądarka w Windows na tym samym komputerze otwiera ten adres bezpośrednio: WSL przekazuje porty `localhost` do Windows. Tunel SSH nie jest potrzebny.

Panel pyta o API pod własnym adresem (`/api/`), a jego nginx (`infrastructure/home/admin-nginx.conf.template`) przekazuje te zapytania do backendu. Inne adresy backendu, na przykład `/admin/`, przez panel nie są dostępne. Dokumentacja API (`/api/docs/`, `/api/schema/`) też nie, więc link do niej w ustawieniach panelu odpowiada tu 404. Panel odpowiada tylko pod nazwami `localhost` i `127.0.0.1`. `check` sprawdza to wszystko oraz to, czy panel dostaje odpowiedź API. Zmiana działa po `up`, które przebudowuje panel.

Dziennik nginx panelu zapisuje samą ścieżkę, bez parametrów zapytania. `check` tego nie sprawdza; formatu dziennika pilnuje test pliku szablonu w `scripts/test_home_lab.py`.

Po zmianie samego szablonu nginx `up` nie odtwarza kontenera panelu. Zrób to osobno; usuwa to też dotychczasowy dziennik kontenera:

```bash
docker compose -p 4velo-home --env-file .env.home -f docker-compose.yml -f docker-compose.home.yml up -d --force-recreate global_admin
```

Pierwsze logowanie: konto `global_owner` i `ADMIN_PASSWORD` z `.env.home`. Konta administracyjne zaraz po zalogowaniu ustawiają kod MFA.

Nie publikuj portu 3001 w sieci ani przez Serve. Proxy panelu podaje backendowi, że zapytanie przyszło przez HTTPS, co jest bezpieczne tylko na tym komputerze.

## T87 — brama operatora pilota

Kanoniczną bramę uruchamiaj z dokładnie tego czystego checkoutu Git, który ma trafić do pilota, po uruchomieniu usług rdzenia:

```powershell
git status --short
python scripts/home_lab.py operator-gate
```

Komenda działa fail-closed: wymaga zainicjalizowanej konfiguracji pilota i zachowania wymaganych invariantów runtime. Następnie:

1. wiąże wykonanie z dokładnym, czystym commitem Git;
2. waliduje warstwową konfigurację Compose;
3. sprawdza HTTP backendu, telemetrii i panelu GLOBAL_OWNER;
4. dowodzi braku oczekujących migracji Django przez `migrate --check`;
5. tworzy uwierzytelniony backup AES-256-GCM bez zapisywania plaintextu na dysku;
6. odtwarza backup wyłącznie do izolowanej bazy `4velo_restore_check`, a potem usuwa bazę weryfikacyjną;
7. zapisuje pozbawiony sekretów artefakt JSON PASS w `backups/home-lab/evidence/t87-operator-*.json`.

Evidence zawiera SHA commita, znaczniki czasu, zsanityzowane wyniki invariantów, endpointy, wynik migracji, nazwę/hash zaszyfrowanego backupu oraz wynik izolowanego restore. Nie zawiera haseł, kluczy podpisujących, Django secret ani klucza szyfrowania backupu.

T87 ma status **DONE**: operator gate wykonano na docelowym home-labie pilota dla czystego commita `5085b5215e6ff82a7397685252a42525f86113b8`. Health HTTP i migracje przeszły, utworzono zaszyfrowany backup `4velo-home-20260927-235157.dump.enc`, izolowany restore przeszedł, a evidence powiązane z commitem zapisano w `backups/home-lab/evidence/t87-operator-20260927-235202.json`.

## Backup i próba odtworzenia

Jeśli timer `4velo-restart-failed` jest zainstalowany, przed kopią i odtwarzaniem bazy **najpierw zatrzymaj timer**: `sudo systemctl stop 4velo-restart-failed.timer`; po pracy `sudo systemctl start 4velo-restart-failed.timer`. Inaczej może uruchomić kontener w środku operacji. Gdy zainstalowany jest timer codziennej kopii, przed odtwarzaniem wykonaj też [zatrzymanie codziennej kopii](#codzienna-kopia).

Pojedyncze prymitywy backup/restore nadal są dostępne:

```powershell
$null | python scripts/home_lab.py backup
$null | python scripts/home_lab.py verify-restore backups/home-lab/4velo-home-YYYYMMDD-HHMMSS.dump.enc
```

Artefakt jest uwierzytelnioną, zaszyfrowaną AES-256-GCM osłoną danych custom `pg_dump` bez właścicieli i ACL. Plaintext jest strumieniowany bezpośrednio do szyfrowania i nie jest zapisywany na dysku. `backup` pisze pod nazwą tymczasową, czyta cały artefakt z powrotem (uwierzytelnienie i wszystkie bloki archiwum) i dopiero potem nadaje mu nazwę oraz zapisuje obok `<artefakt>.manifest.enc`: zaszyfrowany skrót pliku i spis danych z tej samej migawki bazy (jazdy, punkty, potwierdzenia, sekwencje, pozostałe tabele, polityki RLS). Kopię przenoś razem z tym plikiem.

**Usuwanie starych kopii.** `backup` niczego nie usuwa. `python scripts/home_lab.py prune-backups` wypisuje kandydatów z liczbą jazd, a usuwa dopiero po potwierdzeniu: `prune-backups --yes`. Kandydatem jest tylko sprawdzona kopia (ze spisem tego pliku czytelnym dla bieżącego klucza) starsza niż 30 dni (`--days`), poza 3 najnowszymi; lista jest pusta, gdy najnowsza kopia ma 0 jazd albo mniej niż poprzednia. Kopii, których nie da się sprawdzić, narzędzie nie usuwa: przegląda się je ręcznie. Kopię z jazdą, której najnowsza nie ma albo ma zapisaną inaczej, narzędzie też zostawia, z ostrzeżeniem, do ręcznej decyzji. Przy `--days` mniejszym niż 30 porównywane są też punkty tych jazd. Pliki bez daty w nazwie narzędzie pomija: nie usuwa ich i nie liczy jako najnowszych. Jak długo wolno trzymać kopie i kto to sprawdza: [T75, Retention and disposal](../../security/T75_TRANSPORT_BACKUP_CONFIDENTIALITY.md#retention-and-disposal).

Po zaniku prądu w `backups/home-lab` mogą zostać niepełne pliki `*.partial` i `.4velo-backup-*.enc`. Gdy żadna kopia ani odtwarzanie nie trwa, usuń je ręcznie.

`verify-restore` odtwarza artefakt do oddzielnej bazy `4velo_restore_check` (z wyłączonymi zadaniami TimescaleDB), porównuje dane ze spisem, usuwa bazę weryfikacyjną i kończy się błędem przy każdej różnicy, gdy spis należy do innego pliku albo gdy kopia ma 0 jazd. Kopia bez spisu kończy się komunikatem `NOT VERIFIED`: odtwarza się, ale nie ma z czym jej porównać. Żadne polecenie nie modyfikuje aktywnej bazy home-labu. `operator-gate` potrzebuje więc co najmniej jednej jazdy.

Kopię otwiera się do własnej, **nowej** bazy. Skrypt najpierw sprawdza cały plik, odmawia, gdy baza o tej nazwie już istnieje lub jest aktywną, a po błędzie usuwa tylko bazę, którą sam utworzył:

```sh
python scripts/home_lab.py restore backups/home-lab/4velo-home-YYYYMMDD-HHMMSS.dump.enc --database 4velo_otwarta </dev/null
```

Potrzebne są: działająca baza, `.env.home` z tym samym `BACKUP_ENCRYPTION_KEY` i ta wersja skryptu. Starsze wersje nie włączały trybu odtwarzania TimescaleDB i zwykle kończyły się błędem `duplicate key ... metadata_pkey`; kopie zrobione przez nie są dobre. Odtwarzanie tworzy też rolę aplikacji, jeśli jej brak (bez superusera i BYPASSRLS). W zachowanej bazie działają zadania TimescaleDB (retencja i kompresja), więc po sprawdzeniu ją usuń: `docker exec 4velo_db sh -c 'dropdb -U "$POSTGRES_USER" 4velo_otwarta'`. Próbę na zmyślonych danych wykonuje w CI `DB restore drill`.

Skrypt celowo nie ma komendy odtwarzania nad aktywną bazą.

## Codzienna kopia

`python3 scripts/home_lab.py daily-backup` robi jedną zaszyfrowaną kopię ze spisem (tę samą co `backup`, z odczytem sprawdzającym całego pliku) i zapisuje wynik. **Timer jest domyślnie wyłączony** i instaluje się go ręcznie. Niczego nie usuwa: stare kopie usuwa człowiek (`prune-backups`, zasady T75).

- **Kiedy:** codziennie o 03:00 czasu dystrybucji. Noc, w której komputer był wyłączony, jest nadrabiana po następnym starcie (`Persistent=true`). Dystrybucja musi działać: gdy WSL nie jest uruchomiony, timer nie ruszy.
- **Jedna naraz:** druga kopia (także ręczny `backup`) dostaje `Another backup is running` i nic nie robi.
- **Trwająca jazda:** kopia czeka, gdy otwarta jazda zaczęła się lub serwer przyjął dla niej punkty w ostatnich 15 minutach. Sprawdza co najwyżej co 5 minut, najdłużej 3 godziny, potem zapisuje błąd i próbuje dopiero następnej nocy. Kwadrans ciszy to koniec czekania, więc porzucona otwarta jazda nie blokuje kopii. Jazdy telefonu bez zasięgu serwer nie widzi.
- **Baza po starcie:** czeka na nią do 45 minut, liczonych od pierwszego z kolejnych błędów, i zapisuje przyczynę bez sekretów.
- **Miejsce:** odmawia, gdy w katalogu kopii (i na dysku Windows, jeśli ustawiony) jest mniej niż 10 GB plus rozmiar bazy.
- **Otwarte jazdy:** `check` wypisuje `WARNING` z liczbą i wiekiem w dniach jazd niezakończonych od ponad 20 dni (surowe punkty GPS są usuwane po 30). Tylko czyta, niczego nie zamyka i nie kasuje.
- **Widok:** `check` pokazuje datę ostatniej udanej kopii, liczbę jazd i ostatni błąd, a gdy udana kopia ma ponad 48 godzin, wypisuje `WARNING`. Sam `check` nie kończy się przez to błędem. `WARNING` pojawia się też przy 0 jazd i gdy jazd jest mniej niż kiedyś (zostaje, aż liczba wróci; po wyjaśnionym spadku usuń `backups/home-lab/daily-backup-status.json` i uruchom kopię), po przerwaniu przez SIGTERM oraz gdy zostały niepełne pliki. Szczegóły przebiegu: `journalctl -u 4velo-backup.service`. Kopie, spisy i status czyta tylko ich właściciel (600, katalogi 700).

Ustawienia w `.env.home` (opis w `.env.home.example`; obowiązkowe jest tylko `BACKUP_HOST_DISK`): `BACKUP_MIN_FREE_GB`, `BACKUP_HOST_DISK`, `BACKUP_SECOND_DIR`, `BACKUP_RIDE_WAIT_MINUTES`, `BACKUP_DATABASE_WAIT_MINUTES`.

**Dysk Windows (obowiązkowe).** `df` w dystrybucji pokazuje dysk wirtualny. `BACKUP_HOST_DISK` to punkt montowania (`/mnt/<litera>`) dysku Windows, czyli dysku, na którym leży `ext4.vhdx` tej dystrybucji. Literę pokazuje w PowerShellu `(Get-Item $base).PSDrive.Name` po dwóch pierwszych poleceniach z kroku 3 wdrożenia. Kopia tylko czyta z niego ilość wolnego miejsca. Puste ustawienie albo dysk niezamontowany oznacza odmowę. Świadome pominięcie kontroli wymaga wpisania `none`; `check` o tym mówi.

**Druga kopia.** `BACKUP_SECOND_DIR` to katalog, najlepiej na innym dysku, w którym utworzysz pusty plik `.4velo-backup-target`. Plik i spis są tam kopiowane i porównywane sumami. Brak katalogu lub znacznika (np. odłączony dysk) nie zatrzymuje kopii, ale `check` pokazuje `WARNING`. `prune-backups` nie sięga do tego katalogu, a terminy T75 dotyczą też tych plików: z tego katalogu człowiek usuwa ręcznie, parami (kopia i spis), według daty z nazwy, nigdy najnowszej sprawdzonej. Spis, którego brakuje przy wcześniejszej drugiej kopii, jest uzupełniany przy następnej. Nie wskazuj katalogu synchronizowanego z chmurą bez decyzji właściciela.

**Przegląd kopii** według wiersza Review w [T75](../../security/T75_TRANSPORT_BACKUP_CONFIDENTIALITY.md#retention-and-disposal); gdy w bazie są dane testerów: `python3 scripts/home_lab.py prune-backups --days 28`.

**Gdy `ext4.vhdx` nie maleje po usunięciu kopii.** Tak działa dysk wirtualny WSL: zwolnione miejsce wykorzystają następne kopie, ale Windows go nie odzyskuje, więc kontrola dysku Windows może dalej odmawiać. Odzyskanie wymaga zatrzymania dystrybucji, więc tylko w zaplanowanym oknie, za zgodą właściciela i po skopiowaniu sprawdzonej kopii poza komputer. Tej drogi nie próbowaliśmy. Zatrzymaj codzienną kopię (niżej) i timer strażnika, potem bazę (`docker stop -s SIGINT -t 300 4velo_db`), w dystrybucji `sudo fstrim -v /`, a na Windows `wsl --terminate <dystrybucja>` i w PowerShellu administratora `diskpart`: `select vdisk file="<pełna ścieżka>\ext4.vhdx"`, `attach vdisk readonly`, `compact vdisk`, `detach vdisk`. Gdy Windows mówi, że plik jest w użyciu: STOP, niczego nie wymuszaj. Na koniec uruchom dystrybucję, usługi i timery.

**Przed włączeniem timera** ustaw w `.env.home` `BACKUP_HOST_DISK` (wyżej).

Instalacja, z katalogu serwera (użytkownik musi mieć dostęp do Dockera; ścieżka katalogu bez spacji):

```sh
sed -e "s|@REPO@|$PWD|g" -e "s|@USER@|$USER|g" -e "s|@PYTHON@|$(command -v python3)|g" \
  infrastructure/home/4velo-backup.service | sudo tee /etc/systemd/system/4velo-backup.service >/dev/null
sudo install -m 644 infrastructure/home/4velo-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now 4velo-backup.timer
sudo systemctl start 4velo-backup.service
python3 scripts/home_lab.py check </dev/null
systemctl list-timers 4velo-backup.timer
```

`check` ma pokazać `Daily backup: last success`. Po zmianie katalogu repo zainstaluj jeszcze raz.

**Zatrzymanie codziennej kopii** (gdy timer jest zainstalowany) przed wdrożeniem, powrotem na starszy kod, odtwarzaniem bazy i ręcznym `up`. Samo zatrzymanie timera nie przerywa kopii, która już trwa, a `stop` bez `disable` nie przeżywa restartu:

```sh
sudo systemctl disable --now 4velo-backup.timer
sudo systemctl stop 4velo-backup.service
processes=$(docker top 4velo_db -eo pid,args) && ! echo "$processes" | grep -q pg_dump && echo "NO PG_DUMP" || echo "STOP"
```

`STOP` oznacza, że `pg_dump` jeszcze działa w bazie: poczekaj i powtórz ostatnie polecenie, niczego dalej nie rób. Gdy kontener bazy nie działa (`docker ps` go nie pokazuje), `docker top` kończy się błędem, a `pg_dump` w nim nie ma. Na koniec pracy włącz timer (zaległa noc ruszy od razu):

```sh
sudo systemctl enable --now 4velo-backup.timer
```

Starszy kod nie ma polecenia `daily-backup`: **po powrocie na niego nie włączaj timera**, tylko usuń jego pliki:

```sh
sudo rm -f /etc/systemd/system/4velo-backup.service /etc/systemd/system/4velo-backup.timer
sudo systemctl daemon-reload
```

## Awaria bazy: usługi czekają i wracają same

Po twardym zatrzymaniu PostgreSQL najpierw synchronizuje pliki i odtwarza dziennik. Na tym serwerze trwało to 18 minut.

- `WAIT_FOR_DB=1` (tylko `docker-compose.home.yml`): backend, telemetria i Celery po starcie czekają, aż baza odpowie, bez limitu czasu. Próby co najwyżej co 15 s, w logu jedna linia na minutę.
- Backend ładuje aplikację raz (`gunicorn --preload`). Nowy proces roboczy nie pyta wtedy bazy, więc w czasie odzyskiwania nie kończy całego serwera (kod 3, „Worker failed to boot”).
- Po 45 minutach czekania w logu jest jedna linia `ERROR` z hostem i portem bazy, bez hasła. Czekanie trwa dalej.
- Hasło nie jest częścią adresu w Compose: idzie osobno w `DB_PASSWORD`, a kod koduje je w adresie.
- Baza ma `stop_grace_period: 5m`. Krócej zatrzymywana jest zabijana i potem długo się odzyskuje.
- Baza ma `stop_signal: SIGINT` (szybkie zamknięcie): zrywa otwarte połączenia zamiast czekać, aż klienci się rozłączą. Przed wyłączeniem Windows najpierw zatrzymaj usługi (`docker stop -t 60 4velo_backend 4velo_telemetry 4velo_celery_worker 4velo_celery_beat`), potem bazę (`docker stop -t 300 4velo_db`).
- `healthcheck` bazy ma `start_period: 45m`, więc `up` nie uznaje odzyskiwania za awarię.
- `restart: always` nie wystarcza: gdy sam restart się nie uda (na przeciążonym komputerze: `AlreadyExists: task ... already exists`), Docker nie próbuje ponownie. Raz na minutę skrypt `infrastructure/home/4velo-restart-failed.sh` uruchamia kontenery projektu `4velo-home` z `restart: always`, które mają błąd w `.State.Error`. Zatrzymanych ręcznie nie rusza. Jeśli kontener ma pozostać wyłączony mimo błędu, najpierw `sudo systemctl stop 4velo-restart-failed.timer`.

Próba na osobnym stosie ze zmyślonymi danymi: `bash scripts/db_outage_check.sh` (workflow `db-outage.yml` trzyma bazę w odzyskiwaniu 22 minuty). Uruchamiaj ją w CI, nie obok działającego serwera. Odzyskiwanie udaje tryb standby, więc próba nie obejmuje braku pamięci na komputerze ani zawieszenia samego Dockera.

### Wdrożenie

Nie wykonuj bez dwóch czystych jazd i osobnej zgody właściciela serwera. **Każdy niespełniony warunek oznacza STOP.** `S` to commit działający na serwerze, `T` to jeden zapisany SHA z `main`. Wszystko w dystrybucji serwera, w katalogu repo. Przerwa nie została zmierzona.

1. Dwie czyste jazdy z `python3 scripts/home_lab.py verify-ride <konto>` PASS i zgoda właściciela.
2. CI na `T` zielone, razem z `DB outage recovery`, `DB restore drill`, `DB rollback drill` i home-lab. Próby mają filtry ścieżek i mogą nie istnieć na `T`: uruchom je ręcznie (`gh workflow run db-outage.yml --ref main`, tak samo `db-restore.yml` i `db-rollback.yml`), a przebieg ma mieć SHA równy `T`. Brak przebiegu to STOP. `home-lab` i `db-persistence` nie dają się uruchomić ręcznie: wystarczy ostatni zielony przebieg, od którego ich pliki się nie zmieniły.
3. `git rev-parse HEAD` daje znany `S`, `git status --porcelain` jest puste, `ps -p 1 -o comm=` pokazuje `systemd`, `systemctl is-active docker.service` pokazuje `active`, na dysku jest wolne miejsce, a `python3 scripts/home_lab.py serve-check </dev/null` na obecnym kodzie daje `Serve check PASS`.

   Miejsce mierz na dysku Windows, na którym leży `ext4.vhdx` dystrybucji: `df` w dystrybucji pokazuje dysk wirtualny i może obiecywać dużo przy pełnym dysku Windows. W PowerShellu na Windows:

   ```powershell
   $base = (Get-ChildItem HKCU:\Software\Microsoft\Windows\CurrentVersion\Lxss | Get-ItemProperty |
     Where-Object DistributionName -eq '<dystrybucja>').BasePath -replace '^\\\\\?\\', ''
   (Get-Item (Join-Path $base 'ext4.vhdx')).Length / 1GB
   (Get-Item $base).PSDrive.Free / 1GB
   ```

   Rozmiar bazy daje `docker exec 4velo_db du -sh /home/postgres/pgdata/data`. **STOP, gdy wolne na tym dysku jest mniej niż 4 × rozmiar bazy + 20 GB** (dwie kopie wolumenu, baza weryfikacyjna, kopie i obrazy) albo gdy pierwsze polecenie nie znalazło dystrybucji.
4. Przejrzyj `git fetch origin` i `git log --oneline S..T`. `git diff --stat S..T -- "*/migrations/*" telemetry/schema.py` jest puste albo pokazuje tylko `users/0024_user_tokens_revoked_at` i `activities/0043_city_rankings_without_strava` przy `S` = `419e85c6` (to sprawdza `DB rollback drill`); cokolwiek innego oznacza STOP. Osobno sprawdź requirements, `.env.home.example` i Compose: czy nie ma nowych wymaganych zmiennych ani migracji z bibliotek. **Pierwsze wdrożenie wylogowuje wszystkich (#618):** właściciel musi przed nim znać swoje hasło.
5. Skopiuj obecne `backups/home-lab` poza komputer, zanim uruchomisz `backup`. Klucz kopii (`BACKUP_ENCRYPTION_KEY`) zapisz w menedżerze haseł. Porównaj sumy po obu stronach: `(cd backups/home-lab && find . -type f -exec sha256sum {} + | sort -k2)` i to samo na kopii; w PowerShellu w katalogu kopii: `Get-ChildItem -Recurse -File | Get-FileHash -Algorithm SHA256 | ForEach-Object { "$($_.Hash.ToLower())  $($_.Path)" }`. Brak pliku lub inna suma to STOP.
6. Przed startem w telefonie nie ma niewysłanej jazdy, a po wdrożeniu trzeba się raz zalogować ponownie. Nie trwa jazda: na każdym telefonie „Sprawdź GPS” nie pokazuje niewysłanych punktów, a otwartych jazd jest 0:

   ```sh
   docker exec 4velo_db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT count(*) FROM activities_activity WHERE end_time IS NULL"'
   ```

   O porzuconych otwartych jazdach decyduje właściciel przed wdrożeniem; ta procedura ich nie zamyka ani nie usuwa. Zatrzymaj timer strażnika, jeśli jest zainstalowany: `sudo systemctl stop 4velo-restart-failed.timer`. Wykonaj [zatrzymanie codziennej kopii](#codzienna-kopia) (wymagane `NO PG_DUMP`).
**W dniu wdrożenia i powrotu** nie uruchamiaj symulatora Garmin ani `prune-backups --yes`. **Po STOP w krokach 7–10** uruchom bazę, poczekaj na gotowość, potem zatrzymane usługi (`docker start 4velo_backend 4velo_telemetry 4velo_celery_worker 4velo_celery_beat`, kontenery profili, timer strażnika i timer codziennej kopii) i dopiero wtedy wyjaśniaj przyczynę. Po STOP w krokach 11–13 idź drogą opisaną przy danym kroku.

7. Zatrzymaj usługi: `docker stop -t 60 4velo_backend 4velo_telemetry 4velo_celery_worker 4velo_celery_beat`, a także kontenery profili `simulation` i `tracking`, jeśli działają.
8. Kopia i dowód odtworzenia, tylko w tym oknie. **`verify-restore` z kodu działającego na serwerze jest zawodny (odtwarzanie zwykle kończy się błędem i porównuje tylko migracje) i nie może być dowodem, dopóki serwer nie ma #716.** Dowodem jest narzędzie z #716 uruchomione na osobnej bazie, z osobnego klonu repo na `T` z kopią `.env.home` (`T` musi zawierać #716, inaczej STOP):

   <!-- drill:step8 -->
   ```sh
   server=$PWD
   T=<T>
   git clone -q --no-checkout . ../4velo-deploy &&
     git -C ../4velo-deploy checkout -q --detach "$T" &&
     cp .env.home ../4velo-deploy/ &&
     cd ../4velo-deploy &&
     [ "$(git rev-parse HEAD)" = "$T" ] &&
     python3 scripts/home_lab.py backup </dev/null || echo "STOP"
   ```

   W miejsce `<T>` wpisz pełny, 40-znakowy SHA. Łańcuch `&&` wypisuje `STOP` i nie dochodzi do `backup`, gdy klon nie stoi dokładnie na `T`. **Nigdy nie uruchamiaj `backup` w katalogu serwera:** stary kod kasuje bez pytania kopie starsze niż 30 dni. Przed powtórzeniem bloku wróć do katalogu serwera (`cd "$server"`); gdy klon już istnieje, użyj bloku „Istniejący klon” niżej. Kopia leży w klonie, w `../4velo-deploy/backups/home-lab`. `</dev/null` przy poleceniach narzędzia zostaw: bez tego połyka ono linie wklejone po sobie. Potem, nadal w klonie:

   <!-- drill:step8-verify -->
   ```sh
   [ "$(git rev-parse HEAD)" = "$T" ] && python3 scripts/home_lab.py verify-restore <plik> </dev/null || echo "STOP"
   ```

   `verify-restore` odtwarza do bazy `4velo_restore_check`, a nie do aktywnej. Skopiuj plik i `<plik>.manifest.enc` poza komputer i porównaj SHA-256. Potem usuń kopię `.env.home` z klonu i wróć do katalogu serwera:

   <!-- drill:step8-back -->
   ```sh
   cd "$server" && rm ../4velo-deploy/.env.home
   ```
9. Zatrzymaj bazę i zapisz czas. Wymagane: koniec wyraźnie przed 300 s i `DB STOP OK`:

   <!-- drill:step9 -->
   ```sh
   since=$(date -u +%Y-%m-%dT%H:%M:%SZ)
   time docker stop -s SIGINT -t 300 4velo_db
   [ "$(docker inspect -f '{{.State.Status}} {{.State.ExitCode}}' 4velo_db)" = "exited 0" ] &&
     docker logs --since "$since" 4velo_db 2>&1 | grep -q "database system is shut down" &&
     echo "DB STOP OK" || echo "STOP"
   ```

   Inaczej nie odtwarzaj kontenera: `docker start 4velo_db`, poczekaj na gotowość, uruchom zatrzymane usługi i dopiero wtedy wyjaśniaj przyczynę.
10. Kopia wolumenu przy zatrzymanej bazie, źródło tylko do odczytu, do nowego pustego wolumenu. Polecenie odmawia, gdy baza nie stoi (np. po restarcie Dockera) albo kontener nie używa `4velo-home_pgdata_ha`, a po kopii porównuje sumy, prawa i właścicieli. Wymagane `COPY OK`, inaczej STOP:

    <!-- drill:step10 -->
    ```sh
    image=$(docker inspect -f '{{.Config.Image}}' 4velo_db)
    [ "$(docker inspect -f '{{.State.Status}} {{.State.ExitCode}}' 4velo_db)" = "exited 0" ] &&
      docker inspect -f '{{range .Mounts}}{{.Name}}{{"\n"}}{{end}}' 4velo_db | grep -qx 4velo-home_pgdata_ha &&
      docker volume create 4velo_pgdata_before_deploy &&
      docker run --rm --user root --entrypoint sh -v 4velo-home_pgdata_ha:/from:ro -v 4velo_pgdata_before_deploy:/to "$image" -c '
      [ -z "$(ls -A /to)" ] || { echo "target volume is not empty - refusing" >&2; exit 1; }
      list() { cd "$1" && find . -type f -exec sha256sum {} + | sort -k2 && find . -exec ls -ldn {} + | awk "{print \$1, \$3, \$4, \$NF}" | sort -k4; }
      cp -a /from/. /to/ && test -f /to/PG_VERSION && list /from > /tmp/from && list /to > /tmp/to && cmp /tmp/from /tmp/to && echo "COPY OK"' || echo "STOP"
    ```

    Gdy blok odmawia, bo `4velo_pgdata_before_deploy` został po przerwanym wdrożeniu: usuń ten wolumen (`docker volume rm 4velo_pgdata_before_deploy`) tylko wtedy, gdy baza działa na starym kodzie, dane są całe i kod nie był przełączony na `T`. Inaczej STOP.

    Ten wolumen zawiera **bazę bez szyfrowania**. Zostaje na tym komputerze. `4velo_pgdata_before_deploy` usuń dopiero po potwierdzonym wdrożeniu i kolejnej sprawdzonej kopii. `4velo_pgdata_after_deploy` może być jedyną kopią jazd zapisanych po wdrożeniu, a późniejsze kopie bazy ich nie zawierają: nie usuwaj go bez osobnej decyzji właściciela serwera.

11. Przełącz kod na `T` (ten sam terminal; inaczej ustaw `T` jeszcze raz):

    <!-- drill:step11 -->
    ```sh
    git checkout "$T" && [ "$(git rev-parse HEAD)" = "$T" ] &&
      python3 scripts/home_lab.py up </dev/null && python3 scripts/home_lab.py check </dev/null &&
      python3 scripts/home_lab.py serve-check </dev/null || echo "STOP"
    ```

    **STOP**, gdy blok wypisał `STOP` albo nie ma `Serve check PASS`: nie zaczynaj jazdy. Nie przeszło `up` lub `check`: powrót samym kodem. Nie przeszło tylko `serve-check`: `python3 scripts/home_lab.py serve-off </dev/null`, popraw `ALLOWED_HOSTS` lub Tailscale i uruchom `serve-on`, potem `serve-check`; bez poprawki powrót samym kodem.

12. `docker inspect -f '{{.Config.StopTimeout}} {{.Config.StopSignal}}' 4velo_db` daje `300 SIGINT`, usługi się nie restartują, w logach nie ma błędów bazy. Inaczej STOP: powrót samym kodem.
13. Zainstaluj i sprawdź strażnika:

    ```sh
    sudo -v
    sudo install -D -m 755 infrastructure/home/4velo-restart-failed.sh /usr/local/lib/4velo/restart-failed.sh
    sudo install -m 644 infrastructure/home/4velo-restart-failed.service infrastructure/home/4velo-restart-failed.timer /etc/systemd/system/
    sudo systemctl daemon-reload
    sudo systemctl enable --now 4velo-restart-failed.timer
    sudo systemctl start 4velo-restart-failed.service
    systemctl status 4velo-restart-failed.service --no-pager
    systemctl list-timers 4velo-restart-failed.timer
    ```

    Usługa jest jednorazowa: po udanym przebiegu `status` pokazuje `inactive (dead)` i `status=0/SUCCESS`. Timer musi mieć termin w kolumnie `NEXT`. Inaczej STOP: `sudo systemctl disable --now 4velo-restart-failed.timer`, usuń pliki strażnika (krok 2 powrotu samym kodem); wdrożenie zostaje, przyczynę trzeba poprawić przed ponowną instalacją.
14. Krótka jazda telefonem, `verify-ride <konto>` PASS i `python3 scripts/home_lab.py ride-delivery --last 3` pokazuje komplet. Przed jazdą zaloguj się na telefonie ponownie.
15. Gdy timer codziennej kopii był zainstalowany, włącz go: `sudo systemctl enable --now 4velo-backup.timer`.

**Powrót samym kodem** (różnica z kroku 4 pusta albo tylko te dwie migracje; bazy się nie odtwarza i jazdy zapisane po wdrożeniu zostają):

1. `sudo systemctl disable --now 4velo-restart-failed.timer`; wykonaj też [zatrzymanie codziennej kopii](#codzienna-kopia) i po powrocie jej nie włączaj.
2. Usuń pliki i odśwież systemd:

   ```sh
   sudo rm -f /etc/systemd/system/4velo-restart-failed.service /etc/systemd/system/4velo-restart-failed.timer /usr/local/lib/4velo/restart-failed.sh
   sudo systemctl daemon-reload
   ```

3. Zatrzymaj usługi i bazę jak w krokach 7 i 9 wdrożenia.
4. `git checkout <zapisany-commit>`, `python3 scripts/home_lab.py up </dev/null`, potem `check`.
5. Zaloguj się na telefonie, przejedź krótką jazdę i sprawdź `python3 scripts/home_lab.py verify-ride <konto>` PASS.

Po `git checkout` starego kodu ta instrukcja w katalogu serwera wraca do starej wersji: czytaj ją z klonu (`../4velo-deploy/docs/pl/operations/HOME_LAB.md`).

Po powrocie na starszy kod:

- **Nie uruchamiaj z niego `backup`, `operator-gate` ani `p3-recovery-drill`:** w `419e85c6` każde z nich robi kopię i usuwa bez pytania wszystkie starsze niż 30 dni. Kopie rób tylko z klonu, blokiem „Istniejący klon”.
- Stary Compose odtwarza kontener bazy bez `stop_signal` i `stop_grace_period`. Bazę zatrzymuj zawsze `docker stop -s SIGINT -t 300 4velo_db` i nie używaj `down`; tak samo przed wyłączeniem Windows. Nie ma też czekania na bazę ani strażnika.
- Wracają funkcje, które nowy kod usunął (Strava, logowanie do Garmin i Mail.tm hasłem): nie używaj ich.
- Po ponownym wdrożeniu kto zalogował się w czasie powrotu, loguje się jeszcze raz.
- Nie włączaj ponownie wyłączonych kont. Przed powrotem usuń z Tailscale każde zgubione urządzenie i wróć na nowy kod jak najszybciej.
- Nie zmieniaj `SECRET_KEY`.

`DB rollback drill` dowodzi tej drogi na zmyślonych danych: `419e85c6` na bazie po obu migracjach startuje, czyta jazdy, przyjmuje nowe punkty, kończy jazdę rozpoczętą na nowym kodzie, a liczby jazd i punktów się zgadzają. Potem wraca na nowy kod i wysyła drugi raz tę samą paczkę punktów: jest przyjęta bez duplikatów. Ta sama próba wykonuje bloki kroków 8, 9 i 10, „Istniejący klon” i powrót z kopii wolumenu, wyjęte z tej strony, razem z przypadkami, które muszą dać `STOP`.

**Istniejący klon** (kopie po powrocie, powtórzenie kroku 8, `restore`). Z katalogu serwera:

<!-- drill:existing-clone -->
```sh
server=$PWD
T=<T>
[ -f .env.home ] &&
  git -C ../4velo-deploy fetch -q "$server" '+refs/remotes/origin/*:refs/remotes/server/*' &&
  git -C ../4velo-deploy checkout -q --detach "$T" &&
  cp .env.home ../4velo-deploy/ &&
  cd ../4velo-deploy &&
  [ "$(git rev-parse HEAD)" = "$T" ] &&
  echo "CLONE READY" || echo "STOP"
```

Po `CLONE READY` kopia:

<!-- drill:existing-clone-backup -->
```sh
[ "$(git rev-parse HEAD)" = "$T" ] && python3 scripts/home_lab.py backup </dev/null || echo "STOP"
```

Potem `verify-restore` i powrót do katalogu serwera jak w kroku 8.

**Druga droga: powrót z kopią wolumenu** (powrót samym kodem nie działa albo są inne migracje). Wraca baza dokładnie sprzed wdrożenia: **dane zapisane po nim (także jazdy) znikają z bazy** i zostają tylko w `4velo_pgdata_after_deploy`.

1. Wykonaj kroki 1–2 powrotu powyżej, zatrzymaj usługi jak w kroku 7 i bazę jak w kroku 9.
2. Zapisz obecny stan do kolejnego nowego wolumenu; wymagane `COPY OK`. Po udanym porównaniu kopia dostaje znacznik `.copy_ok` z sumą `global/pg_control`:

   <!-- drill:volume-save -->
   ```sh
   image=$(docker inspect -f '{{.Config.Image}}' 4velo_db)
   [ "$(docker inspect -f '{{.State.Status}} {{.State.ExitCode}}' 4velo_db)" = "exited 0" ] &&
     docker volume create 4velo_pgdata_after_deploy &&
     docker run --rm --user root --entrypoint sh -v 4velo-home_pgdata_ha:/from:ro -v 4velo_pgdata_after_deploy:/to "$image" -c '
     [ -z "$(ls -A /to)" ] || { echo "target volume is not empty - refusing" >&2; exit 1; }
     list() { cd "$1" && find . -type f -exec sha256sum {} + | sort -k2 && find . -exec ls -ldn {} + | awk "{print \$1, \$3, \$4, \$NF}" | sort -k4; }
     cp -a /from/. /to/ && test -f /to/PG_VERSION && list /from > /tmp/from && list /to > /tmp/to && cmp /tmp/from /tmp/to && (cd /from && sha256sum global/pg_control) > /to/.copy_ok && echo "COPY OK"' || echo "STOP"
   ```

   Gdy blok odmawia, bo `4velo_pgdata_after_deploy` już istnieje, obowiązuje ta sama zasada co po odmowie w kroku 3. Kopia z wcześniejszego powrotu może być jedyną kopią nowszych jazd: nie usuwaj jej bez decyzji właściciela.

3. Tylko po `COPY OK`: przywróć kopię sprzed wdrożenia. Blok kasuje zawartość `4velo-home_pgdata_ha`, a odmawia, gdy baza nie stoi, gdy brakuje którejś z kopii albo znacznika i gdy kopia jest starsza niż baza (po kopii baza była uruchamiana). Wymagane `RESTORE OK`; po błędzie w trakcie przywracania powtórz tylko ten blok. Po odmowie z powodu starszej kopii niczego nie usuwaj: `4velo_pgdata_after_deploy` może być jedyną kopią nowszych jazd. Wolno ją usunąć i zapisać od nowa tylko wtedy, gdy od jej utworzenia blok przywracania ani razu nie zaczął kasować (nie było `RESTORE OK` ani przerwanego przywracania). W każdym innym przypadku STOP i wezwij koordynatora.

   <!-- drill:volume-restore -->
   ```sh
   image=$(docker inspect -f '{{.Config.Image}}' 4velo_db)
   [ "$(docker inspect -f '{{.State.Status}} {{.State.ExitCode}}' 4velo_db)" = "exited 0" ] &&
     docker run --rm --user root --entrypoint sh -v 4velo_pgdata_before_deploy:/from:ro -v 4velo-home_pgdata_ha:/to -v 4velo_pgdata_after_deploy:/saved:ro "$image" -c '
     test -f /from/PG_VERSION && test -f /saved/PG_VERSION && test -f /saved/.copy_ok || { echo "a copy is missing or incomplete - refusing" >&2; exit 1; }
     # Delete only what is in the saved copy, or what an interrupted restore left.
     if [ -f /to/global/pg_control ]; then
       now=$(cd /to && sha256sum global/pg_control)
       [ "$now" = "$(cat /saved/.copy_ok)" ] || [ "$now" = "$(cd /from && sha256sum global/pg_control)" ] ||
         { echo "the saved copy is older than the database - refusing" >&2; exit 1; }
     fi
     list() { cd "$1" && find . -type f -exec sha256sum {} + | sort -k2 && find . -exec ls -ldn {} + | awk "{print \$1, \$3, \$4, \$NF}" | sort -k4; }
     find /to -mindepth 1 -delete && cp -a /from/. /to/ && list /from > /tmp/from && list /to > /tmp/to && cmp /tmp/from /tmp/to && echo "RESTORE OK"' || echo "STOP"
   ```

4. `git checkout <zapisany-commit>`, `python3 scripts/home_lab.py up </dev/null`, `check`, jazda próbna.

**Trzecia droga: powrót z kopią z kroku 8** (nie ma kopii wolumenu). Sam starszy kod nie cofa bazy. Trzeba odtworzyć kopię z kroku 8, a **dane zapisane po niej (także jazdy) nie trafią do przywróconej bazy**. Ta ścieżka nie była próbowana; przed wdrożeniem z migracjami innymi niż `users/0024` i `activities/0043` przećwicz ją na osobnym stosie.

1. Wykonaj kroki 1–2 powrotu powyżej (codzienna kopia zatrzymana, jej timera nie włączaj), potem zatrzymaj tylko usługi: `docker stop -t 60 4velo_backend 4velo_telemetry 4velo_celery_worker 4velo_celery_beat`.
2. Odtwórz kopię do nowej bazy obok bieżącej (skryptem z klonu, po bloku „Istniejący klon”; starsze wersje odtwarzają zawodnie):

   ```sh
   python3 scripts/home_lab.py restore <plik-kopii> --database 4velo_rollback </dev/null || echo "STOP"
   cd "$server" && rm ../4velo-deploy/.env.home
   ```

**STOP**, gdy `restore` wypisał `STOP` albo zamiana nazw poniżej pokazała `ERROR`: nie uruchamiaj usług i niczego nie usuwaj; sprawdź stan i przywróć nazwy jak w „Przerwana zamiana nazw”, potem `up` z `T` i wyjaśnij przyczynę.

3. Zamień bazy nazwami. Obecna zostaje jako `<nazwa>_after_deploy`, więc niczego nie usuwasz:

   ```sh
   docker exec -i 4velo_db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -v db="$POSTGRES_DB" -v kept="${POSTGRES_DB}_after_deploy"' <<'SQL'
   ALTER DATABASE :"db" WITH ALLOW_CONNECTIONS false;
   SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = :'db';
   ALTER DATABASE :"db" RENAME TO :"kept";
   ALTER DATABASE "4velo_rollback" RENAME TO :"db";
   SQL
   ```

   **Przerwana zamiana nazw** (błąd lub zerwana sesja w środku): najpierw sprawdź stan, niczego nie usuwaj:

   ```sh
   docker exec 4velo_db sh -c 'psql -U "$POSTGRES_USER" -d postgres -c "SELECT datname, datallowconn FROM pg_database ORDER BY 1"'
   # <name> exists, datallowconn = f
   docker exec 4velo_db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -c "ALTER DATABASE \"$POSTGRES_DB\" WITH ALLOW_CONNECTIONS true"'
   # <name> missing, <name>_after_deploy exists
   docker exec 4velo_db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -c "ALTER DATABASE \"${POSTGRES_DB}_after_deploy\" RENAME TO \"$POSTGRES_DB\"" -c "ALTER DATABASE \"$POSTGRES_DB\" WITH ALLOW_CONNECTIONS true"'
   ```

   Jeśli `<nazwa>` istnieje, ale ma `datallowconn = f` (zmiana nazw się nie zaczęła), włącz połączenia. Jeśli `<nazwa>` nie istnieje, a `<nazwa>_after_deploy` istnieje, przywróć jej nazwę i połączenia. Potem powtórz krok 3. Te polecenia nie były próbowane.

4. `docker stop -s SIGINT -t 300 4velo_db`, `git checkout <zapisany-commit>`, `python3 scripts/home_lab.py up </dev/null`, `check`, jazda próbna.

## Migracja bazy sprzed poprawki

Przed Issue #448 wolumen `db` był montowany w `/var/lib/postgresql/data`, a obraz `timescaledb-ha` trzyma PostgreSQL w `/home/postgres/pgdata/data`. Baza utworzona starszym checkoutem żyje więc tylko w warstwie zapisu kontenera `4velo_db` i **ginie po usunięciu lub odtworzeniu tego kontenera** (`down`, `up` po zmianie konfiguracji, `--force-recreate`; zwykły `restart` jest bezpieczny). Wolumen nazywa się teraz `pgdata_ha`, jest montowany dokładnie w PGDATA, a obraz jest przypięty tagiem i digestem.

**Bramka bezpieczeństwa.** `docker-compose.yml` wymaga teraz `DB_PGDATA_MIGRATED` (`${DB_PGDATA_MIGRATED:?...}`). Bez niej każde polecenie Compose na tym pliku (`up`, `down`, `ps`, `logs`, ...) kończy się kodem niezerowym i komunikatem z odnośnikiem tutaj, **zanim cokolwiek zostanie odtworzone**; `home_lab.py up/down/cold-start-smoke` też odmawiają. Świeże instalacje dostają `DB_PGDATA_MIGRATED=1` z `.env.example` / szablonu `home_lab.py init`. **Sama zmienna niczego nie dowodzi**, więc `home_lab.py` dodatkowo sprawdza `4velo_db` przy każdym `up`/`down`/`migrate`/`cold-start-smoke` (i restarcie T76): kontener sprzed poprawki przechodzi tylko, gdy zmienna jest ustawiona **i** wolumen `pgdata_ha` projektu zawiera już klaster PostgreSQL (`PG_VERSION`), czyli po kroku 4. Nowy checkout z `init` na maszynie, na której nadal jest stary `4velo_db`, zostanie więc odrzucony. Przy istniejącym `4velo_db` nigdy nie kopiuj `DB_PGDATA_MIGRATED` z `.env.example`/`.env.home.example`; ustaw ją dopiero w kroku 5 (albo gdy dane są jednorazowe). Nigdy nie uruchamiaj `docker compose -p 4velo-home down` **bez** plików `-f`: bez pliku Compose nie ma bramki i polecenie usuwa stary kontener. W trakcie migracji używaj wyłącznie zwykłych poleceń `docker` (oraz `compose exec`); nie uruchamiaj `compose up`/`down` w nowym checkoucie przed krokiem 5.

Polecenia używają nazwy projektu home-labu `4velo-home` i warstwowych plików; ręczny stos używa własnego `-p` i wolumenu `<projekt>_pgdata_ha`. Niczego nie usuwaj przed powodzeniem kroku 6. Poza zakresem CI: Docker Desktop, Podman i prawdziwe dane 4VELO (hypertables, PostGIS, role).

1. **Najpierw zatrzymaj timer** (`sudo systemctl stop 4velo-restart-failed.timer`, jeśli jest zainstalowany; dotyczy też wycofania), **potem kopia** (logiczna, szyfrowana). Bash: `DB_PGDATA_MIGRATED=1 python scripts/home_lab.py backup`; PowerShell: `$env:DB_PGDATA_MIGRATED = "1"; python scripts/home_lab.py backup; Remove-Item Env:DB_PGDATA_MIGRATED`. Potem `python scripts/home_lab.py verify-restore <artefakt>` (`exec`/`pg_dump` nie odtwarzają kontenera).
2. **Zatrzymaj starą bazę czysto:** `docker stop -t 60 4velo_db`.
3. **Zrób migawkę w kontenerze odwrotu niewidocznym dla Compose.** `docker commit` kopiuje etykiety kontenera do obrazu, więc nadpisz etykiety projektu/usługi Compose; inaczej Compose uzna kontener odwrotu za usługę `db` i go usunie:

   ```sh
   docker commit --change 'LABEL com.docker.compose.project=legacy-retreat' --change 'LABEL com.docker.compose.service=legacy-retreat' 4velo_db 4velo-db-legacy-snapshot
   docker create --name 4velo_db_legacy 4velo-db-legacy-snapshot
   ```

   **Obraz migawki zawiera całą bazę bez szyfrowania** (kopia z kroku 1 jest szyfrowana, ta nie). Trzymaj go tylko na tym komputerze, nigdy nie wypychaj i usuń w kroku 6.
4. **Utwórz nowy wolumen i skopiuj do niego klaster, nadal bez żadnego `compose up`.** Polecenie odmawia, gdy wolumen nie jest pusty (dwa klastry nigdy się nie zmieszają):

   ```sh
   docker volume create --label com.docker.compose.project=4velo-home --label com.docker.compose.volume=pgdata_ha 4velo-home_pgdata_ha
   docker run --rm --user root --entrypoint sh -v 4velo-home_pgdata_ha:/dst 4velo-db-legacy-snapshot -c '[ -z "$(ls -A /dst)" ] || { echo "target volume is not empty - refusing" >&2; exit 1; }; cp -a /home/postgres/pgdata/data/. /dst/'
   ```

   **Jeśli krok 4 się nie powiedzie lub zostanie przerwany:** nowy wolumen jest niepełny. Usuń **wyłącznie ten wolumen**, `docker volume rm 4velo-home_pgdata_ha`, i powtórz krok 4 od `docker volume create`. Nigdy nie usuwaj `4velo_db_legacy`, obrazu `4velo-db-legacy-snapshot` ani zatrzymanego kontenera `4velo_db`: to jedyna kopia danych.

5. **Potwierdź i uruchom nowy stos:** dodaj `DB_PGDATA_MIGRATED=1` do `.env.home` (lub `.env`) i uruchom `python scripts/home_lab.py up` (ręczny stos: `docker compose up -d`). Compose zastępuje zatrzymany stary `4velo_db` nowym kontenerem na wypełnionym wolumenie; stary kontener ma zniknąć, kontener odwrotu i migawka zostają.
6. **Zweryfikuj, potem posprzątaj.** Sprawdź dane i `python scripts/home_lab.py check`. Dopiero wtedy usuń odwrót: `docker rm 4velo_db_legacy` i `docker rmi 4velo-db-legacy-snapshot`.

### Wycofanie do stosu sprzed poprawki (do ukończenia kroku 6)

Dane zapisane **po** kroku 5 zostają tylko w nowym wolumenie. Jeśli mają znaczenie, najpierw wykonaj `home_lab.py backup`; wycofanie wraca do stanu z kroku 2.

1. W nowym checkoucie: `python scripts/home_lab.py down` (bez `-v`). **Zachowaj `4velo-home_pgdata_ha`**; jest nieszkodliwy, a ponowna próba kroku 4 odmówi, dopóki nie jest pusty. Usuń go (`docker volume rm 4velo-home_pgdata_ha`) tylko, gdy chcesz zacząć od zera.
2. Przełącz się na commit sprzed poprawki i **usuń `DB_PGDATA_MIGRATED` z `.env.home` (obowiązkowo)**: pozostawiona pozwoliłaby nowemu checkoutowi uznać wycofaną bazę w starym układzie za potwierdzoną. Powrót do nowego stosu oznacza zawsze **pełną migrację od nowa (kroki 2-5) na czysty, pusty `4velo-home_pgdata_ha`**; nigdy samo ponowne ustawienie zmiennej.
3. Utwórz kontener w starym układzie bez uruchamiania, potem skopiuj klaster z kontenera odwrotu:

   ```sh
   docker compose -p 4velo-home --env-file .env.home -f docker-compose.yml -f docker-compose.home.yml up --no-start db
   docker cp 4velo_db_legacy:/home/postgres/pgdata/data - | docker cp - 4velo_db:/home/postgres/pgdata/
   ```

4. Uruchom stary stos (`python scripts/home_lab.py up` ze starego checkoutu) i zweryfikuj. Kontener odwrotu i migawkę trzymaj, aż będziesz pewien; potem usuń jak w kroku 6.

CI wykonuje tę sekwencję na runnerze Linux z Docker Engine (jeden projekt Compose z nakładką home, odmowa niepustego wolumenu docelowego, ocalały kontener odwrotu, wycofanie, odmowa strażnika przy starym kontenerze z brakującym lub pustym wolumenem oraz zwykły Compose bez zmiennej zostawiający starą bazę nietkniętą) w `.github/workflows/db-persistence.yml` (`scripts/db_persistence_check.sh`). Pin obrazu zmienia się tylko świadomie: tag i digest razem, a workflow musi przejść.

## Prywatne HTTPS przez Tailscale Serve (utwardzone)

Telefon łączy się z labem przez **Tailscale Serve** (prywatne HTTPS wewnątrz tailnetu). **Funnel (publiczny internet) nie jest nigdy używany.** Repo nie zawiera nazwy hosta tailnetu; polecenia odczytują ją w czasie działania z `tailscale status`.

1. **Utwardzone środowisko w `.env.home`** (sam lab zostaje `DEBUG=1`, dopóki tego nie zrobisz):
   - `DEBUG=0`.
   - `ALLOWED_HOSTS=localhost,127.0.0.1,backend,<dokładna nazwa DNS węzła z tailscale status>`: tylko dokładne nazwy, **bez `*` i bez wildcardów z kropką na początku**; `127.0.0.1` jest wymagany dla sond zdrowia. Backend dostaje tę wartość, a Compose i `home_lab.py` odmawiają startu przy pustej lub z gwiazdką, a sam backend odmawia startu z `*` lub wildcardem z kropką nawet po ręcznym `docker compose up` (sprawdza to, gdy `SECURE_REDIRECT_EXEMPT_HEALTH=1`, czyli tylko w home labie).
   - Potem `python scripts/home_lab.py up` (lub `cold-start-smoke`).
2. **Za Serve** TLS kończy Tailscale i przekazuje `X-Forwarded-Proto: https` oraz oryginalny `Host`. Django (`SECURE_PROXY_SSL_HEADER`) widzi więc HTTPS: brak pętli przekierowań, ciasteczka secure działają. Sondy HTTP po loopbacku (healthcheck kontenera, `home_lab.py check`) trafiają w `/health/`, wyjęte z przekierowania na https przez `SECURE_REDIRECT_EXEMPT_HEALTH=1` ustawione **wyłącznie w `docker-compose.home.yml`**; produkcja i zwykły compose deweloperski bez zmian.
3. **Włączanie / kontrola / wyłączanie.** `serve-on` odmawia, dopóki nie ma `DEBUG=0` i dokładnej nazwy DNS tego węzła w `ALLOWED_HOSTS`, oraz odmawia istniejącej konfiguracji Serve innej niż allowlista (najpierw `serve-off`):

   ```sh
   python scripts/home_lab.py serve-on
   python scripts/home_lab.py serve-check
   python scripts/home_lab.py serve-off
   ```

   Jeśli CLI `tailscale` w dystrybucji wymaga uprawnień, ustaw `HOME_LAB_TAILSCALE="sudo tailscale"` (albo jednorazowo `tailscale set --operator=$USER`).
4. **Publikowane są tylko ścieżki.** Każdy mount Serve jest mountem **prefiksowym**, z ukośnikiem na końcu lub bez: każda poniższa ścieżka wystawia też wszystko pod nią, więc lista zawiera tylko prefiksy, których całe poddrzewo to ruch aplikacji (test pilnuje, że żadna inna trasa telemetrii nie dzieli opublikowanego prefiksu). Port **443** do backendu `127.0.0.1:8000`, port **8443** do telemetrii `127.0.0.1:8001`; żadnych innych portów). Wszystko inne nie ma handlera Serve i zwraca 404:

   | Port | Ścieżka | Do czego |
   |---|---|---|
   | 443 | `/api/auth/token/` | logowanie, odświeżanie tokenu, weryfikacja |
   | 443 | `/api/users/profile/`, `/api/users/tenants/public/`, `/api/users/branding/`, `/api/users/preferences/`, `/api/core/notices/active/` | start aplikacji |
   | 443 | `/api/users/departments/tree/` | pierwszy start: lista ekip (tylko drzewo; dołączanie nie jest wystawione) |
   | 443 | `/api/activities/sessions/` | trasa (tworzenie/sync), domknięcie, token telemetrii, szczegóły |
   | 443 | `/api/activities/privacy-zones/` | strefy prywatności |
   | 443 | `/api/activities/beta-feedback/` | „Zgłoś uwagę”; wystawia też `list/` i `<id>/resolve/` (wyjątek poniżej) |
   | 443 | `/api/mobile-updates/` | podpisane poprawki aplikacji (#560), tylko odczyt; 404, dopóki są wyłączone |
   | 8443 | `/api/telemetry/ingest/batch`, `/ws/telemetry/ingest`, `/api/telemetry/health` | telemetria |

   **Nigdy nie publikowane:** `/admin/`, `/api/docs/`, `/api/schema/`, dokumentacja/OpenAPI/endpointy kolejki telemetrii, `/health/`, baza, Redis i panel (zostają na `127.0.0.1`). Media nie są publikowane (aplikacja nie potrzebuje ich do jazdy). Aby dodać ścieżkę, dopisz ją w `SERVE_ROUTES` w `scripts/home_lab.py` wraz z testem i trzymaj allowlistę minimalną. Adres, którego aplikacja używa, a którego tu nie ma, odpowie w telefonie 404. Pilnuje tego test: każdy taki adres musi być w `SERVE_ROUTES` albo z powodem w `NOT_PUBLISHED` w `scripts/app_server_paths.py`. Po dopisaniu ścieżki uruchom na serwerze `serve-on` i `serve-check` (po usunięciu najpierw `serve-off`); samo pobranie kodu nie zmienia działającej konfiguracji.

   **Świadomy wyjątek:** `/api/activities/beta-feedback/list/` i `/api/activities/beta-feedback/<id>/resolve/` są dla operatorów, nie dla aplikacji. Wymagają zalogowania i roli administratora lub moderatora. Wyjątek obowiązuje tylko w prywatnej sieci: przed publicznym adresem lub Funnel trzeba oba odciąć. `serve-check` sprawdza, że bez logowania odmawiają, a test zatrzyma każdy kolejny adres pod tym prefiksem.
5. `serve-check` najpierw ponownie waliduje `DEBUG=0` i dokładne `ALLOWED_HOSTS` (jak `serve-on`), potem sprawdza: tylko porty 443/8443, tylko ścieżki z allowlisty z celami na loopbacku, Funnel wyłączony, każdy opublikowany port kontenera związany z loopbackiem oraz to, że ścieżki zakazane odpowiadają odmową na obu portach: `/`, `/admin/`, `/api/docs/`, `/api/schema/`, dokumentacja/kolejka telemetrii, `/health/` **oraz próby obejścia** `/api/auth/token/../../admin/`, `/api/auth/token/%2e%2e/%2e%2e/admin/`, `//admin/` (wysyłane ze ścieżką dokładnie jak zapisano; przekierowanie jest śledzone, a końcowy status nadal musi być odmową).

5b. **WSL: serwer nie rozpoznaje własnej nazwy MagicDNS.** Jeśli `serve-check` kończy się `socket.gaierror` dla nazwy tego węzła, resolver dystrybucji jej nie zna. Obejście, wewnątrz dystrybucji (użyj wartości z `tailscale ip -4` i `tailscale status`; nigdy ich nie commituj):

   ```sh
   # 1. WSL nie może nadpisywać /etc/hosts
   printf '[network]\ngenerateHosts=false\n' | sudo tee -a /etc/wsl.conf
   # 2. przypisz własny adres Tailscale do własnej nazwy węzła
   echo "<adres-tailscale> <nazwa-dns-wezla>" | sudo tee -a /etc/hosts
   ```

   Następnie zrestartuj dystrybucję z Windows przez `wsl --terminate <dystrybucja>` (**nigdy** `wsl --shutdown`; mogą działać inne dystrybucje i agenci) i uruchom `serve-check` ponownie. Jeśli `/etc/wsl.conf` ma już sekcję `[network]`, dopisz do niej linię `generateHosts=false` zamiast drugiej sekcji. Przy `generateHosts=false` plik `/etc/hosts` nie jest już odtwarzany, więc zostaw linię `127.0.0.1 localhost` i sprawdź wpis po zmianie adresu Tailscale.

## Poprawki aplikacji (OTA)

Serwer umie wydawać telefonom podpisane poprawki (#560, zasady w [MOBILE.md](MOBILE.md#serwer-poprawek-560)). **Domyślnie jest to wyłączone** i adres poprawek odpowiada 404. Włączenie wymaga osobnej zgody właściciela serwera.

W `.env.home` są dwa ustawienia:

- `MOBILE_UPDATES_ENABLED`: tylko `true` włącza wydawanie.
- `MOBILE_UPDATES_HOST_DIR`: osobny katalog w `/srv` na dysku linuksowym, np. `/srv/4velo-updates`. Bez tego ustawienia nic nie jest montowane.

`up` odmawia, zanim ruszy kontenery, gdy:

- katalog leży poza `/srv` (system, katalogi domowe, dysk Windows, także przez dowiązanie), jest samym `/srv`, repo albo katalogiem nad lub pod repo;
- ścieżka ma inne znaki niż litery, cyfry, `.`, `_`, `-` i `/`;
- któreś z tych dwóch ustawień stoi w pliku więcej niż raz albo inaczej niż `NAZWA=wartość` (np. z `export`). Compose i skrypt mogłyby je wtedy odczytać różnie.

Liczy się tylko `.env.home`. Te same zmienne ustawione w powłoce miałyby w Compose pierwszeństwo, dlatego `home_lab.py` usuwa je ze środowiska swojego polecenia i pisze o tym. Gołe `docker compose` tego nie robi.

Kontener backendu widzi ten katalog jako `/srv/mobile-updates`, tylko do odczytu:

```text
<katalog>/certificate.pem   publiczny certyfikat, ten sam co w APK
<katalog>/releases/         wydania; to jest --updates w mobile_update_release.py
```

Nie kładź tu niczego więcej, zwłaszcza klucza prywatnego i rejestru podpisów: backend widzi cały katalog. Załóż go przed wpisaniem ustawienia, bo brakujący katalog Docker utworzy jako root i narzędzie wydające nie będzie mogło w nim pisać:

```sh
sudo install -d -m 755 -o "$USER" <katalog> <katalog>/releases
install -m 644 <certyfikat.pem> <katalog>/certificate.pem
```

Brak katalogu lub certyfikatu nie przeszkadza w starcie serwera. Gdy wydawanie jest włączone, adres poprawek odpowiada wtedy 503, a powód jest w logu backendu. Zmiana ustawień w `.env.home` działa dopiero po `up`.

### Wyłączenie

W katalogu repo serwera, na wdrożonym commicie:

```sh
python3 scripts/home_lab.py updates-off </dev/null
```

Polecenie zapisuje `MOBILE_UPDATES_ENABLED=false` w `.env.home`, odtwarza sam kontener backendu i sprawdza, że adres poprawek odpowiada 404. **Sama zmiana w `.env.home` ani `docker restart` nie wystarcza:** kontener trzyma ustawienia z chwili utworzenia. Podczas odtwarzania backend przez chwilę nie odpowiada; telemetria i baza działają dalej. Powtórzony wpis albo wpis z `export` nie zatrzymuje wyłączenia: polecenie zostawia jeden, `false`.

Wyłączone jest dopiero wtedy, gdy polecenie wypisze `answers 404` i skończy się kodem 0. Przy błędzie komunikat mówi, co się stało:

- **`NOT saved`:** nie udał się zapis `.env.home`, np. dysk jest pełny. Nic się nie zmieniło i **włączone poprawki dalej wychodzą.** Od razu zatrzymaj backend, potem usuń przyczynę i powtórz `updates-off`.
- **`is saved, but the backend did not come back` albo `NOT confirmed off`:** ustawienie jest zapisane, ale wyłączenie niepotwierdzone. Zobacz `docker logs --tail 50 4velo_backend`, a gdy przyczyny nie da się szybko usunąć, zatrzymaj backend.

Zatrzymanie backendu: `docker stop -t 60 4velo_backend`. Jazdy zostają wtedy w telefonach i wyślą się później. Po restarcie Dockera lub komputera kontener ruszy sam, być może ze starymi ustawieniami, więc `updates-off` trzeba powtórzyć aż do potwierdzenia.

Kontrola ręczna, na serwerze, ma pokazać `404`:

```sh
curl -sS -o /dev/null -w '%{http_code}\n' -H 'X-Forwarded-Proto: https' http://127.0.0.1:8000/api/mobile-updates/proby/manifest/
```

Pytaj backend bezpośrednio, jak wyżej: 404 pod adresem Tailscale może też znaczyć, że Serve nie publikuje tej ścieżki.

Wyłączenie zatrzymuje tylko nowe pobrania. Poprawka, którą telefon już pobrał, zostaje; wycofuje się ją [nowym wydaniem](MOBILE.md#wydanie-i-wycofanie-poprawki).

W CI job Home Lab sprawdza to na prawdziwych kontenerach i danych testowych (`scripts/home_lab_serve_probe.py`): bez ustawień i z brakującym katalogiem 404, po włączeniu manifest i plik, brak zapisu z kontenera, po `updates-off` znów 404.

## Tenant testowy, konto testowe i sprawdzenie jazdy w bazie (hasło nie jest zapisywane)

Świeży serwer **nie ma żadnego tenanta**. Bez niego backend odrzuca każdą jazdę (`tenant_context_required`), a lista miast w onboardingu aplikacji jest pusta, więc konto musi należeć do aktywnego tenanta:

```sh
python scripts/home_lab.py create-tenant "Test City" </dev/null             # idempotentne, bez danych demo
python scripts/home_lab.py create-test-account rider.one --tenant "Test City"   # dwukrotne pytanie o hasło
python scripts/home_lab.py verify-ride rider.one                              # po jeździe z telefonu
python scripts/home_lab.py ride-delivery --skip-user rider.one               # ile minęło od STOP do ostatniej paczki
```

`ride-delivery` tylko czyta. Dla ostatnich 20 jazd (`--last N`) z 30 dni pokazuje numer jazdy, STOP, czas od STOP do przyjęcia ostatniej paczki punktów i to, czy serwer ma domknięcie, a na końcu medianę i najdłuższy czas. `--user NAZWA` pokazuje jedno konto, a `--skip-user NAZWA` (można powtórzyć) pomija konta testowe; nazwy kont i położenia nie ma w wyniku. Czas obejmuje też brak zasięgu, bo serwer nie odróżni go od wolnej wysyłki. Domknięcie nie ma własnego czasu przyjęcia. STOP jest według zegara telefonu, a przyjęcie według zegara serwera.

`create-tenant` tworzy tylko jeden aktywny wiersz tenanta (powtórne uruchomienie zgłasza istniejący; nie dodaje danych demo ani uprawnień). `create-test-account` **wymaga `--tenant`**, odmawia nieznanego lub nieaktywnego tenanta z czytelnym komunikatem i ustawia `tenant_id` nowego konta `ATHLETE`. Hasło jest wczytywane ukrytym promptem i przekazywane do Django wyłącznie przez stdin: nie pojawia się w wierszu poleceń, pliku środowiska, repo ani logu; trzymaj je w menedżerze haseł. Sprawdzają je walidatory haseł Django. `verify-ride` wykonuje jedno zapytanie SQL **tylko do odczytu** (`default_transaction_read_only = on`), wypisuje ostatnie aktywności konta i ocenia **wyłącznie najnowszą**: musi mieć `end_time` (domknięta), `gps_points > 0` oraz `gps_points` równe liczbie potwierdzonych punktów. Starsze jazdy są tylko wypisywane i nigdy nie zastępują najnowszej; każdy błąd kończy się kodem niezerowym.

W CI na prawdziwym stosie działa cały łańcuch (`scripts/home_lab_ride_e2e.py`): tenant, konto z `tenant_id`, logowanie, jazda, paczka telemetrii, durable finalize, `verify-ride` PASS oraz nowsza pusta jazda powodująca błąd `verify-ride`.

Rzeczy, które potwierdzi tylko próba na żywo (CI ich nie obejmuje): zainstalowane CLI `tailscale` przyjmuje `serve --set-path` w tej wersji; próby obejścia ścieżek zawodzą też ręcznie (`curl --path-as-is -k -o /dev/null -w '%{http_code}\n' https://<węzeł>/api/auth/token/../../admin/`, to samo z `/api/auth/token/%2e%2e/%2e%2e/admin/` i `//admin/`, na obu portach: oczekiwane 404/403, nigdy 200); Serve przekazuje oryginalny `Host` i `X-Forwarded-Proto: https`; aplikacja loguje się i kończy trasę wyłącznie przez ścieżki z allowlisty (jeśli ekran potrzebuje innej, rozszerz ją świadomie); ścieżka WebSocket telemetrii działa przez Serve; wybór tenanta nowego konta w aplikacji.

## Krytyczna ścieżka testowa

Po pozytywnym T87 operator gate osobno pozostają role/runtime acceptance T84/T85/T86: fizyczny Android, smoke TENANT_ADMIN oraz smoke roli GLOBAL_OWNER mają własne granice evidence.

Domowy lab nie potwierdza domen produkcyjnych, TLS, backupów zarządzanych przez dostawcę, wydajności produkcyjnej ani zmiennych Railway. Potwierdza kontrolowaną przez repo konfigurację pilota, migracje, komunikację usług rdzenia, zaszyfrowany backup i izolowany restore przed sign-off pilota.
