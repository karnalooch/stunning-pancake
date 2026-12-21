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
python scripts/home_lab.py up --routing
python scripts/home_lab.py up --simulation
python scripts/home_lab.py up --tracking
python scripts/home_lab.py up --all-admin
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

Jeśli timer `4velo-restart-failed` jest zainstalowany, przed kopią i odtwarzaniem bazy **najpierw zatrzymaj timer**: `sudo systemctl stop 4velo-restart-failed.timer`; po pracy `sudo systemctl start 4velo-restart-failed.timer`. Inaczej może uruchomić kontener w środku operacji.

Pojedyncze prymitywy backup/restore nadal są dostępne:

```powershell
python scripts/home_lab.py backup
python scripts/home_lab.py verify-restore backups/home-lab/4velo-home-YYYYMMDD-HHMMSS.dump.enc
```

Artefakt jest uwierzytelnioną, zaszyfrowaną AES-256-GCM osłoną danych custom `pg_dump` bez właścicieli i ACL. Plaintext jest strumieniowany bezpośrednio do szyfrowania i nie jest zapisywany na dysku. `backup` pisze pod nazwą tymczasową, czyta cały artefakt z powrotem (uwierzytelnienie i wszystkie bloki archiwum) i dopiero potem nadaje mu nazwę oraz zapisuje obok `<artefakt>.manifest.enc`: zaszyfrowany skrót pliku i spis danych z tej samej migawki bazy (jazdy, punkty, potwierdzenia, sekwencje, pozostałe tabele, polityki RLS). Kopię przenoś razem z tym plikiem.

**Usuwanie starych kopii.** `backup` niczego nie usuwa. `python scripts/home_lab.py prune-backups` wypisuje kandydatów z liczbą jazd, a usuwa dopiero po potwierdzeniu: `prune-backups --yes`. Kandydatem jest tylko sprawdzona kopia (ze spisem tego pliku czytelnym dla bieżącego klucza) starsza niż 30 dni (`--days`), poza 3 najnowszymi; lista jest pusta, gdy najnowsza kopia ma 0 jazd albo mniej niż poprzednia. Kopii, których nie da się sprawdzić, narzędzie nie usuwa: przegląda się je ręcznie. Kopię z jazdą, której najnowsza nie ma albo ma zapisaną inaczej, narzędzie też zostawia, z ostrzeżeniem, do ręcznej decyzji. Jak długo wolno trzymać kopie i kto to sprawdza: [T75, Retention and disposal](../../security/T75_TRANSPORT_BACKUP_CONFIDENTIALITY.md#retention-and-disposal).

Po zaniku prądu w `backups/home-lab` mogą zostać niepełne pliki `*.partial` i `.4velo-backup-*.enc`. Gdy żadna kopia ani odtwarzanie nie trwa, usuń je ręcznie.

`verify-restore` odtwarza artefakt do oddzielnej bazy `4velo_restore_check` (z wyłączonymi zadaniami TimescaleDB), porównuje dane ze spisem, usuwa bazę weryfikacyjną i kończy się błędem przy każdej różnicy, gdy spis należy do innego pliku albo gdy kopia ma 0 jazd. Kopia bez spisu kończy się komunikatem `NOT VERIFIED`: odtwarza się, ale nie ma z czym jej porównać. Żadne polecenie nie modyfikuje aktywnej bazy home-labu. `operator-gate` potrzebuje więc co najmniej jednej jazdy.

Kopię otwiera się do własnej, **nowej** bazy. Skrypt najpierw sprawdza cały plik, odmawia, gdy baza o tej nazwie już istnieje lub jest aktywną, a po błędzie usuwa tylko bazę, którą sam utworzył:

```sh
python scripts/home_lab.py restore backups/home-lab/4velo-home-YYYYMMDD-HHMMSS.dump.enc --database 4velo_otwarta
```

Potrzebne są: działająca baza, `.env.home` z tym samym `BACKUP_ENCRYPTION_KEY` i ta wersja skryptu. Starsze wersje nie włączały trybu odtwarzania TimescaleDB i zwykle kończyły się błędem `duplicate key ... metadata_pkey`; kopie zrobione przez nie są dobre. Odtwarzanie tworzy też rolę aplikacji, jeśli jej brak (bez superusera i BYPASSRLS). W zachowanej bazie działają zadania TimescaleDB (retencja i kompresja), więc po sprawdzeniu ją usuń: `docker exec 4velo_db sh -c 'dropdb -U "$POSTGRES_USER" 4velo_otwarta'`. Próbę na zmyślonych danych wykonuje w CI `DB restore drill`.

Skrypt celowo nie ma komendy odtwarzania nad aktywną bazą.

## Awaria bazy: usługi czekają i wracają same

Po twardym zatrzymaniu PostgreSQL najpierw synchronizuje pliki i odtwarza dziennik. Na tym serwerze trwało to 18 minut.

- `WAIT_FOR_DB=1` (tylko `docker-compose.home.yml`): backend, telemetria i Celery po starcie czekają, aż baza odpowie, bez limitu czasu. Próby co najwyżej co 15 s, w logu jedna linia na minutę.
- Backend ładuje aplikację raz (`gunicorn --preload`). Nowy proces roboczy nie pyta wtedy bazy, więc w czasie odzyskiwania nie kończy całego serwera (kod 3, „Worker failed to boot”).
- Po 45 minutach czekania w logu jest jedna linia `ERROR` z hostem i portem bazy, bez hasła. Czekanie trwa dalej.
- Hasło nie jest częścią adresu w Compose: idzie osobno w `DB_PASSWORD`, a kod koduje je w adresie.
- Baza ma `stop_grace_period: 5m`. Krócej zatrzymywana jest zabijana i potem długo się odzyskuje.
- `healthcheck` bazy ma `start_period: 45m`, więc `up` nie uznaje odzyskiwania za awarię.
- `restart: always` nie wystarcza: gdy sam restart się nie uda (na przeciążonym komputerze: `AlreadyExists: task ... already exists`), Docker nie próbuje ponownie. Raz na minutę skrypt `infrastructure/home/4velo-restart-failed.sh` uruchamia kontenery projektu `4velo-home` z `restart: always`, które mają błąd w `.State.Error`. Zatrzymanych ręcznie nie rusza. Jeśli kontener ma pozostać wyłączony mimo błędu, najpierw `sudo systemctl stop 4velo-restart-failed.timer`.

Próba na osobnym stosie ze zmyślonymi danymi: `bash scripts/db_outage_check.sh` (workflow `db-outage.yml` trzyma bazę w odzyskiwaniu 22 minuty). Uruchamiaj ją w CI, nie obok działającego serwera. Odzyskiwanie udaje tryb standby, więc próba nie obejmuje braku pamięci na komputerze ani zawieszenia samego Dockera.

### Wdrożenie

Przerwa: szacunkowo 2–5 minut, niezmierzona (backend, telemetria, Celery i baza tworzone od nowa). Wolumen `pgdata_ha` zostaje. Wszystko w dystrybucji serwera, w katalogu repo.

**Przed przerwą** — każdy punkt musi przejść, inaczej nie wdrażaj:

1. Nie trwa jazda. Zapytanie tylko do odczytu ma dać `0`:

   ```sh
   docker exec 4velo_db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT count(*) FROM activities_activity WHERE end_time IS NULL AND start_time > now() - interval '"'"'12 hours'"'"'"'
   ```

2. Na każdym telefonie testowym nie trwa jazda, a „Sprawdź GPS” pokazuje, że nic nie czeka na wysłanie. Serwer nie widzi jazdy zaczętej bez zasięgu.
3. `python3 scripts/home_lab.py verify-ride <konto>` przechodzi.
4. `ps -p 1 -o comm=` pokazuje `systemd`, a `systemctl is-active docker.service` pokazuje `active`.
5. Zapisz bieżący commit: `git rev-parse HEAD`. Pobierz nowy bez przełączania: `git fetch origin`.
6. Sprawdź migracje między nimi:

   ```sh
   git diff --stat <commit-serwera>..<nowy-commit> -- "*/migrations/*" telemetry/schema.py
   ```

   Pusty wynik: powrót to sam kod. Niepusty: obowiązuje „Powrót, gdy zmienił się schemat”; przeczytaj go przed dalszymi krokami.

**Wdrożenie:**

1. Jeśli timer jest już zainstalowany, najpierw go zatrzymaj: `sudo systemctl stop 4velo-restart-failed.timer`.
2. Zrób i sprawdź kopię: `python3 scripts/home_lab.py backup`, potem `python3 scripts/home_lab.py verify-restore <plik>`.
3. Zatrzymaj usługi korzystające z bazy, dopiero potem bazę. Obecny kontener bazy ma na to tylko 10 s, a z podłączonymi klientami nie zdąży:

   ```sh
   docker stop -t 60 4velo_backend 4velo_telemetry 4velo_celery_worker 4velo_celery_beat
   docker stop -t 300 4velo_db
   ```

   Jeśli działają też profile `simulation` lub `tracking`, zatrzymaj ich kontenery razem z pierwszą grupą.
4. `git checkout <nowy-commit>`, potem `python3 scripts/home_lab.py up`.
5. Sprawdź: `python3 scripts/home_lab.py check`.
6. Zainstaluj i sprawdź strażnika:

   ```sh
   sudo install -D -m 755 infrastructure/home/4velo-restart-failed.sh /usr/local/lib/4velo/restart-failed.sh
   sudo install -m 644 infrastructure/home/4velo-restart-failed.service infrastructure/home/4velo-restart-failed.timer /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now 4velo-restart-failed.timer
   sudo systemctl start 4velo-restart-failed.service
   systemctl status 4velo-restart-failed.service --no-pager
   systemctl list-timers 4velo-restart-failed.timer
   ```

   Usługa jest jednorazowa: po udanym przebiegu `status` pokazuje `inactive (dead)` i `status=0/SUCCESS`. Timer musi mieć termin w kolumnie `NEXT`.
7. Zrób krótką jazdę próbną telefonem i ponownie `verify-ride <konto>`.

**Powrót, gdy schemat się nie zmienił:**

1. `sudo systemctl disable --now 4velo-restart-failed.timer`
2. Usuń pliki i odśwież systemd:

   ```sh
   sudo rm -f /etc/systemd/system/4velo-restart-failed.service /etc/systemd/system/4velo-restart-failed.timer /usr/local/lib/4velo/restart-failed.sh
   sudo systemctl daemon-reload
   ```

3. Zatrzymaj usługi i bazę jak w kroku 3 wdrożenia.
4. `git checkout <zapisany-commit>`, `python3 scripts/home_lab.py up`, potem `check`.

Kopii wtedy się nie odtwarza: schemat jest ten sam, a dane zapisane po wdrożeniu zostają.

**Powrót, gdy schemat się zmienił:** sam starszy kod nie cofa bazy. Trzeba odtworzyć kopię z kroku 2, a **dane zapisane po niej (także jazdy) nie trafią do przywróconej bazy**. Ta ścieżka nie była próbowana; przed wdrożeniem z niepustym wynikiem przećwicz ją na osobnym stosie.

1. Wykonaj kroki 1–2 powrotu powyżej (timer wyłączony i usunięty), potem zatrzymaj tylko usługi: `docker stop -t 60 4velo_backend 4velo_telemetry 4velo_celery_worker 4velo_celery_beat`.
2. Odtwórz kopię do nowej bazy obok bieżącej (skryptem z obecnej wersji, np. z osobnego klonu; starsze wersje odtwarzają zawodnie):

   ```sh
   python3 scripts/home_lab.py restore <plik-kopii> --database 4velo_rollback
   ```

3. Zamień bazy nazwami. Obecna zostaje jako `<nazwa>_after_deploy`, więc niczego nie usuwasz:

   ```sh
   docker exec -i 4velo_db sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -v db="$POSTGRES_DB" -v kept="${POSTGRES_DB}_after_deploy"' <<'SQL'
   ALTER DATABASE :"db" WITH ALLOW_CONNECTIONS false;
   SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = :'db';
   ALTER DATABASE :"db" RENAME TO :"kept";
   ALTER DATABASE "4velo_rollback" RENAME TO :"db";
   SQL
   ```

4. `docker stop -t 300 4velo_db`, `git checkout <zapisany-commit>`, `python3 scripts/home_lab.py up`, `check`, jazda próbna.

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
## Tenant testowy, konto testowe i sprawdzenie jazdy w bazie (hasło nie jest zapisywane)

Świeży serwer **nie ma żadnego tenanta**. Bez niego backend odrzuca każdą jazdę (`tenant_context_required`), a lista miast w onboardingu aplikacji jest pusta, więc konto musi należeć do aktywnego tenanta:

```sh
python scripts/home_lab.py create-tenant "Test City"                        # idempotentne, bez danych demo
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
