# Domowe środowisko testowe 4VELO
| | |
|--|--|
| **Status** | Active |
| **Owner role** | Platform maintainer |
| **Last reviewed** | 2026-09-29 |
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

Pojedyncze prymitywy backup/restore nadal są dostępne:

```powershell
python scripts/home_lab.py backup
python scripts/home_lab.py verify-restore backups/home-lab/4velo-home-YYYYMMDD-HHMMSS.dump.enc
```

Artefakt jest uwierzytelnioną, zaszyfrowaną AES-256-GCM osłoną danych custom `pg_dump` bez właścicieli i ACL. Plaintext jest strumieniowany bezpośrednio do szyfrowania i nie jest zapisywany na dysku. `verify-restore` uwierzytelnia i odszyfrowuje artefakt do oddzielnej bazy `4velo_restore_check`, sprawdza tabelę migracji, a następnie usuwa bazę weryfikacyjną. Nigdy nie modyfikuje aktywnej bazy home-labu.

Skrypt celowo nie ma komendy odtwarzania nad aktywną bazą.

## Migracja bazy sprzed poprawki

Przed Issue #448 wolumen `db` był montowany w `/var/lib/postgresql/data`, a obraz `timescaledb-ha` trzyma PostgreSQL w `/home/postgres/pgdata/data`. Baza utworzona starszym checkoutem żyje więc tylko w warstwie zapisu kontenera `4velo_db` i **ginie po usunięciu lub odtworzeniu tego kontenera** (`down`, `up` po zmianie konfiguracji, `--force-recreate`; zwykły `restart` jest bezpieczny). Wolumen nazywa się teraz `pgdata_ha`, jest montowany dokładnie w PGDATA, a obraz jest przypięty tagiem i digestem.

**Bramka bezpieczeństwa.** `docker-compose.yml` wymaga teraz `DB_PGDATA_MIGRATED` (`${DB_PGDATA_MIGRATED:?...}`). Bez niej każde polecenie Compose na tym pliku (`up`, `down`, `ps`, `logs`, ...) kończy się kodem niezerowym i komunikatem z odnośnikiem tutaj, **zanim cokolwiek zostanie odtworzone**; `home_lab.py up/down/cold-start-smoke` też odmawiają. Świeże instalacje dostają `DB_PGDATA_MIGRATED=1` z `.env.example` / szablonu `home_lab.py init`. **Sama zmienna niczego nie dowodzi**, więc `home_lab.py` dodatkowo sprawdza `4velo_db` przy każdym `up`/`down`/`migrate`/`cold-start-smoke` (i restarcie T76): kontener sprzed poprawki przechodzi tylko, gdy zmienna jest ustawiona **i** wolumen `pgdata_ha` projektu zawiera już klaster PostgreSQL (`PG_VERSION`), czyli po kroku 4. Nowy checkout z `init` na maszynie, na której nadal jest stary `4velo_db`, zostanie więc odrzucony. Przy istniejącym `4velo_db` nigdy nie kopiuj `DB_PGDATA_MIGRATED` z `.env.example`/`.env.home.example`; ustaw ją dopiero w kroku 5 (albo gdy dane są jednorazowe). Nigdy nie uruchamiaj `docker compose -p 4velo-home down` **bez** plików `-f`: bez pliku Compose nie ma bramki i polecenie usuwa stary kontener. W trakcie migracji używaj wyłącznie zwykłych poleceń `docker` (oraz `compose exec`); nie uruchamiaj `compose up`/`down` w nowym checkoucie przed krokiem 5.

Polecenia używają nazwy projektu home-labu `4velo-home` i warstwowych plików; ręczny stos używa własnego `-p` i wolumenu `<projekt>_pgdata_ha`. Niczego nie usuwaj przed powodzeniem kroku 6. Poza zakresem CI: Docker Desktop, Podman i prawdziwe dane 4VELO (hypertables, PostGIS, role).

1. **Najpierw kopia** (logiczna, szyfrowana). Bash: `DB_PGDATA_MIGRATED=1 python scripts/home_lab.py backup`; PowerShell: `$env:DB_PGDATA_MIGRATED = "1"; python scripts/home_lab.py backup; Remove-Item Env:DB_PGDATA_MIGRATED`. Potem `python scripts/home_lab.py verify-restore <artefakt>` (`exec`/`pg_dump` nie odtwarzają kontenera).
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

5. **Potwierdź i uruchom nowy stos:** dodaj `DB_PGDATA_MIGRATED=1` do `.env.home` (lub `.env`) i uruchom `python scripts/home_lab.py up` (ręczny stos: `docker compose up -d`). Compose zastępuje zatrzymany stary `4velo_db` nowym kontenerem na wypełnionym wolumenie; stary kontener ma zniknąć, kontener odwrotu i migawka zostają.
6. **Zweryfikuj, potem posprzątaj.** Sprawdź dane i `python scripts/home_lab.py check`. Dopiero wtedy usuń odwrót: `docker rm 4velo_db_legacy` i `docker rmi 4velo-db-legacy-snapshot`.

### Wycofanie do stosu sprzed poprawki (do ukończenia kroku 6)

Dane zapisane **po** kroku 5 zostają tylko w nowym wolumenie. Jeśli mają znaczenie, najpierw wykonaj `home_lab.py backup`; wycofanie wraca do stanu z kroku 2.

1. W nowym checkoucie: `python scripts/home_lab.py down` (bez `-v`). **Zachowaj `4velo-home_pgdata_ha`**; jest nieszkodliwy, a ponowna próba kroku 4 odmówi, dopóki nie jest pusty. Usuń go (`docker volume rm 4velo-home_pgdata_ha`) tylko, gdy chcesz zacząć od zera.
2. Przełącz się na commit sprzed poprawki (oraz usuń `DB_PGDATA_MIGRATED` z `.env.home`, jeśli chcesz mieć jednoznaczne stare pliki; stary checkout ją ignoruje).
3. Utwórz kontener w starym układzie bez uruchamiania, potem skopiuj klaster z kontenera odwrotu:

   ```sh
   docker compose -p 4velo-home --env-file .env.home -f docker-compose.yml -f docker-compose.home.yml up --no-start db
   docker cp 4velo_db_legacy:/home/postgres/pgdata/data - | docker cp - 4velo_db:/home/postgres/pgdata/
   ```

4. Uruchom stary stos (`python scripts/home_lab.py up` ze starego checkoutu) i zweryfikuj. Kontener odwrotu i migawkę trzymaj, aż będziesz pewien; potem usuń jak w kroku 6.

CI wykonuje tę sekwencję na runnerze Linux z Docker Engine (jeden projekt Compose z nakładką home, odmowa niepustego wolumenu docelowego, ocalały kontener odwrotu, wycofanie, odmowa strażnika przy starym kontenerze z brakującym lub pustym wolumenem oraz zwykły Compose bez zmiennej zostawiający starą bazę nietkniętą) w `.github/workflows/db-persistence.yml` (`scripts/db_persistence_check.sh`). Pin obrazu zmienia się tylko świadomie: tag i digest razem, a workflow musi przejść.

## Krytyczna ścieżka testowa

Po pozytywnym T87 operator gate osobno pozostają role/runtime acceptance T84/T85/T86: fizyczny Android, smoke TENANT_ADMIN oraz smoke roli GLOBAL_OWNER mają własne granice evidence.

Domowy lab nie potwierdza domen produkcyjnych, TLS, backupów zarządzanych przez dostawcę, wydajności produkcyjnej ani zmiennych Railway. Potwierdza kontrolowaną przez repo konfigurację pilota, migracje, komunikację usług rdzenia, zaszyfrowany backup i izolowany restore przed sign-off pilota.
