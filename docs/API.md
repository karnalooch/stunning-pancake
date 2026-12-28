# 🔌 API Reference — Dokumentacja API


| | |
|--|--|
| **Status** | ✅ Active |
| **Owner role** | Documentation maintainer |
| **Last reviewed** | 2026-06-04 |
| **Audience** | See canonical document |
| **lang** | en |
| **translation** | [Polski](pl/API.md) |
| **canonical_path** | docs/API.md |

---

| | |
|--|--|
| **Status** | ✅ Active |
| **Owner role** | Backend Lead |
| **Last reviewed** | 2026-06-03 |
| **Audience** | Integratorzy, deweloperzy frontend/mobile |

Kompletna referencja API platformy 4VELO — autoryzacja, endpointy, webhooks i odpowiedzi błędów.

**Powiązane:** [RBAC.md](./RBAC.md) · [operations/SIMULATOR.md](./operations/SIMULATOR.md) (admin simulator)

---

## 📋 Przegląd

| Parametr | Wartość |
|----------|---------|
| Base URL | `https://<domena>/api/` |
| Format | JSON |
| Autoryzacja | JWT Bearer Token |
| Paginacja | PageNumberPagination (domyślnie 50) |
| Dokumentacja Swagger | `/api/docs/` |
| OpenAPI Schema | `/api/schema/` |

---

## 🔐 Autoryzacja (JWT)

### Uzyskanie tokena

```
POST /api/auth/token/
Content-Type: application/json

{
  "username": "global_owner",
  "password": "<admin_password>"
}
```

**Odpowiedź:**
```json
{
  "access": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...",
  "refresh": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9..."
}
```

### Odświeżenie tokena

```
POST /api/auth/token/refresh/
Content-Type: application/json

{
  "refresh": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9..."
}
```

**Odpowiedź:**
```json
{
  "access": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...",
  "refresh": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9..."
}
```

Tokeny odświeżania są rotowane: odpowiedź zawiera nowy `refresh`, a użyty trafia na czarną listę, więc klient musi zapisać nowy. Jeśli odpowiedź zginie w sieci, ponowienie z bezpośrednio poprzednim tokenem zwraca tę samą parę przez najwyżej 60 s (`JWT_REFRESH_REUSE_GRACE_SECONDS`), o ile nowy token nie został jeszcze użyty ani unieważniony. Kody 400 i 401 oznaczają odrzucenie tokena; błąd sieci, 429 i 5xx nie kończą sesji i pozwalają ponowić próbę później.

Po zmianie, resecie i ustawieniu hasła przez administratora wszystkie wcześniejsze tokeny konta, dostępu i odświeżania, dają 401, także w sesji, w której hasło zmieniono. Tak samo po wyłączeniu konta, również gdy zostanie potem włączone. Trzeba zalogować się ponownie. Wydany wcześniej token telemetrii (`sessions/<id>/telemetry-token/`) działa do końca swoich 5 minut; nowego bez ważnej sesji nie ma. Razem z tokenem serwer zamyka połączenie `/ws/telemetry/ingest` otwarte z tym tokenem (kod 4401). Zmiana hasła albo adresu e-mail unieważnia też wysłany wcześniej link do resetu.

### Użycie tokena w requestach

```bash
curl -H "Authorization: Bearer <access_token>" \
  https://<domena>/api/users/profile/
```

---

## 👤 User Endpoints

### Base URL: `/api/users/`

| Endpoint | Metoda | Opis | Wymagana rola |
|----------|--------|------|---------------|
| `/register/` | POST | Rejestracja nowego użytkownika. E-mail innego konta (bez względu na wielkość liter) i domena `facebook.local`: 400, tak samo w profilu i w `/<id>/update/` | Public |
| `/profile/` | GET | Profil zalogowanego użytkownika | Authenticated |
| `/profile/` | PUT/PATCH | Aktualizacja profilu; nowy adres e-mail razem z `old_password` | Authenticated; administratorzy i moderatorzy dopiero po kodzie MFA |
| `/password/change/` | POST | Zmiana hasła | Authenticated |
| `/password/reset/` | POST | Żądanie resetu hasła; najwyżej 3 wiadomości na godzinę na konto, odpowiedź jest zawsze taka sama | Public |
| `/password/reset/confirm/` | POST | Potwierdzenie resetu hasła | Public |
| `/mfa/setup/` | POST | Nowy sekret MFA. Gdy MFA już działa, wymaga sesji potwierdzonej MFA i pola `current_code` | Authenticated, bez impersonacji |
| `/mfa/enable/` | POST | Włączenie MFA kodem `code` z nowego sekretu; przy wymianie działającego MFA te same warunki co wyżej | Authenticated, bez impersonacji |
| `/all/` | GET | Lista wszystkich użytkowników | GLOBAL_OWNER, TENANT_ADMIN |
| `/create/` | POST | Utworzenie użytkownika | GLOBAL_OWNER, TENANT_ADMIN |
| `/<id>/update/` | PUT/PATCH | Aktualizacja użytkownika (w tym avatar, bio) | GLOBAL_OWNER; TENANT_ADMIN tylko siebie oraz konta ATHLETE, SPONSOR i TENANT_MODERATOR własnej organizacji. To samo dotyczy akcji zbiorczych |
| `/<id>/delete/` | DELETE | Usunięcie użytkownika | GLOBAL_OWNER, TENANT_ADMIN |
| `/impersonate/<id>/` | POST | Impersonacja użytkownika | GLOBAL_OWNER |
| `/tenants/all/` | GET | Lista tenantów | Authenticated (now: IsTenantAdmin+) |
| `/audit-log/` | GET | Logi audytowe | GLOBAL_OWNER |
| `/invitation/` | POST | Wysłanie zaproszenia; e-mail według reguł rejestracji | GLOBAL_OWNER, TENANT_ADMIN |
| `/branding/<tenant_id>/` | GET | Branding tenantu | Public |
| `/branding/<id>/update/` | PUT/PATCH | Aktualizacja brandingu | GLOBAL_OWNER, TENANT_ADMIN |

### Hasła, nazwy i limity

- Rejestracja, utworzenie konta przez administratora, zmiana i reset hasła stosują te same reguły z `AUTH_PASSWORD_VALIDATORS`: co najmniej 8 znaków, nie same cyfry, nie hasło z listy popularnych i niepodobne do nazwy ani e-maila. Słabe hasło daje 400 z powodem w `details`. Hasła ustawione wcześniej działają dalej.
- Nazwa i e-mail są porównywane bez wielkości liter przy logowaniu, rejestracji, zmianie danych i resecie hasła. Istniejące konta, które różnią się tylko wielkością liter, działają dalej.
- Po przekroczeniu limitu odpowiedź to 429 z `Retry-After`, a w `detail` pełne zdanie po polsku albo po angielsku według `Accept-Language` (bez nagłówka: po polsku). Wartości: [Konfiguracja](pl/CONFIGURATION.md).

### Rejestracja

```
POST /api/users/register/
Content-Type: application/json

{
  "username": "new_user",
  "email": "user@example.com",
  "password": "secure_password",
  "tenant_id": "uuid-tenant-id"
}
```

### Profil użytkownika

```
GET /api/users/profile/
Authorization: Bearer <token>
```

**Odpowiedź:**
```json
{
  "id": 1,
  "username": "global_owner",
  "email": "admin@4velo.app",
  "role": "GLOBAL_OWNER",
  "tenant_id": null,
  "is_premium": false,
  "avatar": "https://<domena>/media/avatars/avatar.jpg",
  "bio": "Administrator platformy"
}
```

### Aktualizacja użytkownika przez administratora

Modyfikuje dane konta użytkownika (w tym hasło, avatar i bio). Dostępne dla `GLOBAL_OWNER` oraz `TENANT_ADMIN` (z uwzględnieniem RLS). Hasło przechodzi przez reguły z `AUTH_PASSWORD_VALIDATORS`; gdy ich nie spełnia, odpowiedź to 400 z `details.password` i nic się nie zmienia. Zmiana hasła albo adresu e-mail własnego konta wymaga też pola `old_password` z dotychczasowym hasłem, niezależnie od roli; bez niego albo z błędnym odpowiedź to 400 z `details.old_password`, po polsku albo po angielsku. To samo dotyczy własnego adresu w `/profile/`. Konto bez hasła, na przykład założone przez Google lub Facebook, najpierw ustawia je przez reset hasła. Po zmianie adresu, także przez administratora, na poprzedni adres idzie krótka wiadomość.

```
PATCH /api/users/<id>/update/
Authorization: Bearer <token>
Content-Type: application/json

{
  "username": "new_nickname",
  "email": "user_email@example.com",
  "role": "ATHLETE",
  "tenant_id": "uuid-tenant-id",
  "is_active": true,
  "avatar": "https://host/media/avatars/custom_pic.png",
  "bio": "New athlete bio text...",
  "password": "optional_new_password_8_chars_min"
}
```

**Odpowiedź (200 OK):**
```json
{
  "status": "success",
  "message": "User new_nickname updated successfully.",
  "data": {
    "id": 42,
    "username": "new_nickname",
    "email": "user_email@example.com",
    "role": "ATHLETE",
    "tenant_id": "uuid-tenant-id",
    "tenant_name": "City Name",
    "avatar": "https://host/media/avatars/custom_pic.png",
    "bio": "New athlete bio text...",
    "is_active": true
  }
}
```

### Impersonacja

```
POST /api/users/impersonate/<target_user_id>/
Authorization: Bearer <token>
```

**Odpowiedź:**
```json
{
  "access": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...",
  "impersonated_user": "jan",
  "impersonated_role": "ATHLETE"
}
```

Odpowiedź nie zawiera tokenu `refresh`: podglądu nie można przedłużyć. Kończy się po czasie życia tokenu dostępu albo wcześniej, gdy oglądane konto lub osoba oglądająca zmieni hasło lub zostanie wyłączona, a także gdy osoba oglądająca przestanie być `GLOBAL_OWNER`.

---

## 🏃 Activity Endpoints

### Base URL: `/api/activities/`

| Endpoint | Metoda | Opis | Wymagana rola |
|----------|--------|------|---------------|
| `/sessions/` | GET | Lista aktywności użytkownika | Authenticated |
| `/sessions/` | POST | Utworzenie aktywności | Authenticated |
| `/sessions/<id>/` | GET | Szczegóły aktywności | Authenticated |
| `/sessions/<id>/` | PUT/PATCH | Aktualizacja aktywności | Owner, Admin |
| `/sessions/<id>/` | DELETE | Nie ma: 405 dla każdej roli | — |
| `/sessions/<id>/finalize-durable/` | POST | Zakończenie jazdy po potwierdzeniu wysłanych punktów ([kontrakt](DATA_RESILIENCE.md)) | Owner |
| `/imports/` | POST | Import jazdy z pliku FIT albo GPX; domyślnie wyłączony (404) | Authenticated |
| `/privacy-zones/` | GET | Lista stref prywatności | Authenticated |
| `/privacy-zones/` | POST | Utworzenie strefy prywatności | Authenticated |
| `/pois/` | GET | Lista punktów POI | Authenticated |
| `/pois/` | POST | Utworzenie POI | TENANT_ADMIN, SPONSOR |
| `/vouchers/redeem/<code>/` | POST | Redeem vouchera | Authenticated |
| `/telemetry/live/` | GET | Live telemetry (HTTP) | Global Owner; Tenant Admin / Moderator z tenantem |
| `/telemetry/anomalies/` | GET | Lista anomalii (bez jazd już ocenionych) | GLOBAL_OWNER; TENANT_ADMIN / TENANT_MODERATOR (własna organizacja) |
| `/telemetry/config/` | GET | Konfiguracja anti-cheat; 503, gdy magazyn ustawień jest niedostępny; odpowiedź zawiera `version` | GLOBAL_OWNER, TENANT_ADMIN, TENANT_MODERATOR |
| `/telemetry/config/` | POST | Aktualizacja konfiguracji anti-cheat (jedna dla platformy): `brouterCutoff` 1.0–3.0, `mlSensitivity` 0.5–1.0, `autoBan` (automatyczne odrzucanie jazd) `true`/`false`; wymagane wszystkie trzy i `version` z odczytu, inaczej 400; 409, gdy ktoś zmienił ustawienia w międzyczasie; 503, gdy magazyn jest niedostępny albo (`outcome: "unknown"`) nie wiadomo, czy zmiana się zapisała. Zmiana nie jest operacją atomową: w dzienniku audytu najpierw powstaje wpis o zamiarze (kto, kiedy, z jakiej wartości na jaką), potem o wyniku; brak wpisu o wyniku znaczy, że wynik trzeba sprawdzić odczytem | GLOBAL_OWNER |

`POST /sessions/` przyjmuje `type`, `start_time`, `event_id` i `client_request_id`; wysłane `end_time`, `distance` i `route_path` są pomijane. `POST /sessions/<id>/finalize-durable/` zapisuje `distance` tylko od 0 do 2 000 000 m; inną liczbę pomija i kończy jazdę.

Jazdy nie można usunąć przez API (`DELETE` daje 405); usunięcie na prośbę osoby wykonuje obsługa według [procedury](security/T72_DATA_LIFECYCLE_CONTRACT.md#deleting-one-ride-on-a-persons-request). Po zakończeniu jazdy `PUT`/`PATCH` pomija `type` i `start_time`.

Automat nie zalicza jazdy, której czas przez ponad 60 s pokrywa się z zaliczoną jazdą tej samej osoby. Jazda zostaje zapisana i widoczna w historii i czeka na moderatora; `GET /admin/moderation/queue/` podaje dla niej `reason: "overlaps_own_ride"` i `overlaps_activity_id` (poza tym oba pola są `null`). Czas jazdy to czas od pierwszego do ostatniego zapisanego punktu, a gdy serwer go nie ma, od `start_time` do `end_time`. Zatwierdzenie przez moderatora zalicza jazdę i zdejmuje oznaczenie.

Przy wyłączonym automatycznym odrzucaniu (`autoBan`) jazda uznana za podejrzaną nie jest zaliczana i czeka na moderatora. Kolejka podaje dla niej `hold_reasons` (kody `held_*`, bez miejsc); kody zostają przy jeździe po decyzji.

#### Import jazdy z pliku

Jazdę z pliku widzi tylko jej właściciel, we własnej sesji: szczegóły, GPX, listy i eksporty nie pokazują jej nikomu innemu w żadnej roli (404 albo brak na liście), a zatwierdzenie, odrzucenie i przypisanie po numerze dają 404. Przy podglądzie cudzego konta (impersonacja) nie ma jej także pod kontem właściciela, a import daje 403. Eksport danych konta (`/api/users/me/export/`: lista, zlecenie i pobranie) daje przy podglądzie zawsze 403, także gdy konto nie ma dziś żadnej jazdy z pliku.

`POST /api/activities/imports/` (`multipart/form-data`: `file`, opcjonalnie `type` = `RUN`, `BIKE` albo `WALK`) zapisuje jazdę z pliku FIT albo GPX (źródło `FILE`). Działa tylko przy `RIDE_FILE_IMPORT_ENABLED=true`; inaczej odpowiada 404 i nie czyta treści żądania.

Odpowiedzi: 201 — nowa jazda; 200 — ten sam zapis (te same punkty i czasy) był już zaimportowany; 400 `{"code": "..."}`; 429 — ponad 20 prób na dobę na konto albo trwa inny import (`import_busy`); 503 `import_failed`. Kody 400: `file_missing`, `file_too_large`, `unknown_format`, `file_invalid`, `xml_forbidden`, `chained_fit`, `not_an_activity`, `no_timed_track`, `time_without_zone`, `times_not_increasing`, `in_the_future`, `bad_coordinates`, `too_long`, `too_far`, `too_many_points`, `parse_too_slow`, `sport_unknown`, `unsupported_sport`, `tenant_context_required`.

Limity: 10 MB, 100 000 punktów, 48 godzin, 2000 km; czasy najwyżej 5 minut w przyszłość, ze strefą i ściśle rosnące.

Jazda z pliku jest w historii właściciela i nie liczy się nigdzie wspólnie (rankingi, wydarzenia, punkty nagród, vouchery, statystyki, mapa ciepła, widok OGC, uczenie modelu), także po zatwierdzeniu przez moderatora. Nie trafia do kolejki moderatora, listy anomalii ani oczekujących na pulpicie, a automat jej nie weryfikuje. `PUT`/`PATCH` i `telemetry-token` dają dla niej 409 `imported_ride`. Strefy prywatności są odcinane przed zapisem; gdy strefa przecina ślad w środku, jazda nie ma trasy ani GPX, żeby linia nie przechodziła przez strefę (strefa na początku albo końcu tylko skraca trasę). Trasa i GPX jazdy z pliku trzymają się 2 m dalej od strefy: punkt bliżej niż promień + 2 m nie wchodzi do linii. Jazda nie ma trasy także wtedy, gdy sam odcinek między dwoma punktami spoza strefy przez nią przechodzi; strefa założona później w takim miejscu zabiera jeździe z pliku GPX. Punkty nie są interpolowane. Jazda nakładająca się ponad 60 s na nieodrzuconą jazdę tej osoby dostaje `overlaps_activity_id`. Plik nie jest przechowywany; punkty z czasami zostają 30 dni od importu, a dla jazdy starszej niż 14 dni nie są zapisywane ([retencja](security/T72_DATA_LIFECYCLE_CONTRACT.md#retention-classes)).

### Admin Activities

| Endpoint | Metoda | Opis | Wymagana rola |
|----------|--------|------|---------------|
| `/admin/all/` | GET | Wszystkie aktywności (global) | GLOBAL_OWNER |
| `/admin/tenant/` | GET | Aktywności tenantu | TENANT_ADMIN, TENANT_MODERATOR |
| `/admin/stats/` | GET | Statystyki dashboardu | TENANT_ADMIN+ |
| `/admin/approve/<id>/` | POST | Zatwierdzenie aktywności | TENANT_ADMIN, TENANT_MODERATOR |
| `/admin/reject/<id>/` | POST | Odrzucenie aktywności; cofa kilometry naliczone przy zatwierdzeniu (udział w wydarzeniach i ranking miasta, do 90 dni od naliczenia) | TENANT_ADMIN, TENANT_MODERATOR |

### Leaderboard

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/leaderboard/<city_id>/` | GET | Ranking miasta |
| `/leaderboard/<city_id>/me/` | GET | Moja pozycja w rankingu |

Udział w wydarzeniu powstaje tylko przez `POST /api/events/<id>/join/`; `POST /api/events/<id>/leave/` usuwa własny udział i wynik (204, także powtórzone; ponowne dołączenie od zera). Liczą się jazdy rozpoczęte po dołączeniu. `GET /api/events/city-hub/` podaje w `participating`, czy zalogowana osoba bierze udział w `active_event`; wiersze rankingu wydarzenia mają `activity_count` (liczba policzonych jazd). Bez aktywnego wydarzenia `leaderboard` jest pusty.

Ranking wydarzenia (`?scope=event`), `/api/events/<id>/leaderboard/` i `tenant-standing` są tylko dla uczestników wydarzenia (pozostali: 403); zob. [pl/API.md](pl/API.md).

### Analytics

| Endpoint | Metoda | Opis | Wymagana rola |
|----------|--------|------|---------------|
| `/heatmap/` | GET | Heatmap aktywności: komórki od 200 m z co najmniej 5 różnymi osobami, liczba osób i waga w przedziałach; `refresh=1` tylko GLOBAL_OWNER | Authenticated |
| `/analytics/` | GET | Podsumowanie analityki | Premium users |
| `/ai/insights/` | GET | Spostrzeżenia AI | GLOBAL_OWNER; TENANT_ADMIN / TENANT_MODERATOR (własna organizacja) |
| `/activity-detail/<id>/` | GET | Szczegóły aktywności | Authenticated |

### Export

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/export/activities/` | GET | Eksport aktywności (CSV/JSON) |
| `/export/users/` | GET | Eksport użytkowników (JSON) |
| `/export/statistics/` | GET | Eksport statystyk (PDF) |

### Beta Feedback

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/beta-feedback/` | POST | Utworzenie feedbacku |
| `/beta-feedback/list/` | GET | Lista feedbacków |
| `/beta-feedback/<id>/resolve/` | POST | Rozwiązanie feedbacku |

#### `POST /beta-feedback/`

Dla każdej zalogowanej osoby. Treść w JSON:

| Pole | Zasada |
|------|--------|
| `message` | Wymagane, 1–4000 znaków po obcięciu spacji z brzegów |
| `category` | `BUG`, `FEATURE`, `UX`, `PERF`, `OTHER` (domyślnie) |
| `severity` | 1–5, domyślnie 3 |
| `screen` | Do 100 znaków |
| `report_id` | UUID nadany przez aplikację, ten sam przy każdym ponowieniu. Bez niego ponowienie tworzy drugi wpis |
| `diagnostics` | Obiekt albo `null`; każde pole jest opcjonalne |

Diagnostyka, tylko te pola:

| Pole | Wartości |
|------|----------|
| `app_version` | `0.3.14` albo `0.3.14-dev` (`dev`, `alpha`, `beta`, `rc`) |
| `build_number` | 1–2100000000 |
| `patch_number` | Liczba całkowita 1–1000000. Bez poprawki aplikacja pomija to pole |
| `phone_model` | Do 64 znaków: litery ASCII, cyfry, spacja i `( ) + _ / -`, bez kropki |
| `android_version` | `15`, `8.1`, `8.1.0` |
| `location_permission` | `always`, `while_using`, `denied` |
| `precise_location`, `notifications_allowed`, `battery_saving` | `true` albo `false` |
| `gps_accuracy_m` | 0–100000 |
| `gps_age_s` | 0–31536000 |
| `network` | `wifi`, `cellular`, `other`, `none` |
| `upload_state` | `idle`, `waiting`, `paused`, `overdue` |
| `pending_points` | 0–10000000 |
| `recent_errors` | Do 10 pozycji `{"code", "at"}`: kod z listy w `backend/activities/feedback_diagnostics.py`, czas ISO 8601 ze strefą, nie starszy niż 90 dni. Pozycja z nieznanym kodem znika, reszta listy zostaje |

Złe pole diagnostyki jest odrzucane, a zgłoszenie zostaje przyjęte. Nieznane pola znikają bez śladu. Tekst, który wygląda na pozycję, e-mail, login osoby albo klucz, nie przechodzi.

| Odpowiedź | Znaczenie |
|-----------|-----------|
| 201 | Przyjęte: `id`, `report_id`, `status`, `message`, `diagnostics_refused` (nazwy znanych pól o złej wartości) |
| 200 | To `report_id` tej osoby jest już przyjęte; taka sama treść odpowiedzi, bez drugiego wpisu |
| 400 | Złe pole zgłoszenia: `error` i `fields` z nazwami pól. Ponowienie nie pomoże |
| 429 | Więcej niż 5 nowych zgłoszeń na godzinę; czas w sekundach w `Retry-After` i `retry_after` |

#### Co dzieje się ze zgłoszeniem

- `GET /beta-feedback/list/` zwraca operatorowi także `diagnostics`.
- Zgłoszenie jest w eksporcie danych osoby (`feedback.json`) i znika razem z kontem. Zamknięte zgłoszenie znika po 90 dniach.
- Kopia na GitHubie jest domyślnie wyłączona (`FEEDBACK_GITHUB_*` w CONFIGURATION). Wysyła ją Celery z ponawianiem, tylko do repozytorium potwierdzonego jako prywatne i z losowym kodem klienta zamiast konta.
- Sam wpis na GitHubie jest neutralny, a treść i diagnostyka są w komentarzu. Klucz z prawem tylko do Issues nie może usunąć wpisu, ale może usunąć komentarz. Gdy zgłoszenie znika z serwera, znikają też wszystkie komentarze z jego numerem, a wpis zostaje zamknięty.
- W kopii serwer zamazuje e-maile, klucze, hasła podane po słowie „hasło” i to, co wygląda na pozycję: co najmniej dwie liczby z trzema miejscami po przecinku albo zapis w stopniach. Całość zostaje tylko na serwerze. Nie rozpozna położenia opisanego słowami ani skróconego odnośnika do mapy.
- Kopia ma najwyżej 20 000 znaków; dłuższa treść jest skrócona z dopiskiem. Gdy GitHub odrzuca treść także w piątej próbie lub później, serwer przestaje ją wysyłać. Zgłoszenie zostaje na serwerze i w panelu.

---

## 🏢 Tenant Endpoints

### Base URL: `/api/users/tenants/`

| Endpoint | Metoda | Opis | Wymagana rola |
|----------|--------|------|---------------|
| `/all/` | GET | Lista wszystkich tenantów | Authenticated |

### Model Tenant

```json
{
  "id": "uuid",
  "name": "Warsaw",
  "logo": "https://<domena>/media/tenants/logo.png",
  "primary_color": "#00d2ff",
  "secondary_color": "#92fe9d",
  "is_active": true,
  "max_users": 1000,
  "has_heatmap_analytics": true,
  "white_label_domain": "warsaw.4velo.app",
  "config_json": {},
  "created_at": "2026-01-01T00:00:00Z"
}
```

---

## 🛡️ RBAC Endpoints

### Base URL: `/api/users/rbac/`

| Endpoint | Metoda | Opis | Wymagana rola |
|----------|--------|------|---------------|
| `/permissions/` | GET | Lista uprawnień | Authenticated |
| `/permissions/by_resource/` | GET | Uprawnienia po zasobie | Authenticated |
| `/roles/` | GET | Lista ról | GLOBAL_OWNER |
| `/roles/` | POST | Utworzenie roli | GLOBAL_OWNER |
| `/roles/<id>/` | GET | Szczegóły roli | GLOBAL_OWNER |
| `/roles/<id>/` | PUT/PATCH | Edycja roli | GLOBAL_OWNER |
| `/roles/<id>/` | DELETE | Usunięcie roli | GLOBAL_OWNER |
| `/user-roles/` | GET | Lista przypisań ról | TENANT_ADMIN+ |
| `/user-roles/` | POST | Przypisanie roli | TENANT_ADMIN+ |
| `/user-roles/<id>/` | PUT/PATCH | Zmiana przypisania; TENANT_ADMIN tylko gdy może zarządzać dotychczasową i nową rolą oraz oboma kontami | TENANT_ADMIN+ |
| `/user-roles/<id>/` | DELETE | Usunięcie przypisania | TENANT_ADMIN+ |
| `/user-roles/<id>/revoke/` | POST | Cofnięcie roli | TENANT_ADMIN+ |
| `/user-roles/my_roles/` | GET | Moje role | Authenticated |

---

## 🏛️ Department Endpoints

### Base URL: `/api/users/departments/`

| Method | Endpoint | Permission |
|--------|----------|------------|
| GET | `/api/users/departments/` | `departments.view` |
| POST | `/api/users/departments/` | `departments.create` |
| PUT | `/api/users/departments/{id}/` | `departments.edit` |
| DELETE | `/api/users/departments/{id}/` | `departments.delete` |
| GET | `/api/users/departments/tree/` | `departments.view` |
| GET | `/api/users/departments/my/` | Authenticated |
| GET | `/api/users/departments/{id}/users/` | Operator: GLOBAL_OWNER, or TENANT_ADMIN / TENANT_MODERATOR of the same tenant; `department_moderator` only moderated departments. Fields: `id`, `username`, `email`, `role` |
| GET | `/api/users/departments/user-departments/` | As above |
| POST | `/api/users/departments/{id}/assign/` | `departments.assign_users` |
| POST | `/api/users/departments/{id}/remove/` | `departments.remove_users` |

---

## 🏆 Leaderboard Endpoints

### Base URL: `/api/activities/leaderboard/`

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/<city_id>/` | GET | Ranking miasta (TOP 100) |
| `/<city_id>/me/` | GET | Pozycja zalogowanego użytkownika |

**Odpowiedź — ranking miasta:**
```json
{
  "city_id": "warsaw",
  "leaderboard": [
    {"rank": 1, "user_id": 42, "username": "cyclist_pro", "distance_km": 1250.5},
    {"rank": 2, "user_id": 15, "username": "runner_fast", "distance_km": 980.2}
  ]
}
```

---

## 🪝 Webhook Endpoints

### Stripe Webhook

```
POST /api/activities/payments/webhook/
Content-Type: application/json
Stripe-Signature: whsec_...
```

**Obsługiwane eventy:**
- `checkout.session.completed`
- `payment_intent.succeeded`
- `payment_intent.payment_failed`

### Stripe Checkout

```
POST /api/activities/payments/checkout/
Authorization: Bearer <token>
Content-Type: application/json

{
  "price_id": "price_xxx",
  "success_url": "https://<domena>/success",
  "cancel_url": "https://<domena>/cancel"
}
```

**Odpowiedź:**
```json
{
  "session_id": "cs_test_xxx",
  "url": "https://checkout.stripe.com/pay/cs_test_xxx"
}
```

### Canonical B2B billing boundary

B2B billing authority lives under `/api/rewards/stripe/b2b/`. It is **disabled by default** and requires `STRIPE_B2B_BILLING_ENABLED=1`, valid server-side Stripe configuration, and `TENANT_ADMIN` or `GLOBAL_OWNER` authorization. Tenant admins are bound to their own tenant; a global owner may target only an existing active tenant.

Billing redirect URLs are server-owned through `FRONTEND_URL`; clients do not supply trusted checkout redirects. Missing Stripe configuration returns service unavailable rather than a mock-success URL.

The legacy `/api/activities/payments/*` surface is B2C compatibility only and is not the B2B authority.

---

## 📡 Infrastructure Health

| Endpoint | Metoda | Opis | Wymagana rola |
|----------|--------|------|---------------|
| `/api/infra/health/` | GET | Ogólny health check | Authenticated |
| `/api/infra/health/redis/` | GET | Health Redis | Authenticated |
| `/api/infra/health/citus/` | GET | Health Citus | Authenticated |

**Odpowiedź:**
```json
{
  "status": "healthy",
  "services": {
    "database": "ok",
    "redis": "ok",
    "celery": "ok"
  }
}
```

---

## 🔗 Matrix E2EE Verification

| Endpoint | Metoda | Opis |
|----------|--------|------|
| `/api/matrix/verify/initiate/` | POST | Inicjacja weryfikacji |
| `/api/matrix/verify/accept/` | POST | Akceptacja weryfikacji |
| `/api/matrix/verify/confirm/` | POST | Potwierdzenie weryfikacji |
| `/api/matrix/verify/status/` | GET | Status weryfikacji |

---

## 🤖 LLM Proxy

```
POST /api/llm/proxy/
Authorization: Bearer <token>
Content-Type: application/json

{
  "message": "Jak poprawić mój wynik?",
  "context": {"distance_km": 50, "avg_speed": 25}
}
```

---

## ❌ Odpowiedzi błędów

### Standardowy format błędu

```json
{
  "detail": "Opis błędu",
  "code": "error_code"
}
```

### Kody błędów

| Kod HTTP | Opis | Przykład |
|----------|------|----------|
| `400` | Bad Request — niepoprawne dane | Błędne dane w formularzu |
| `401` | Unauthorized — brak autoryzacji | Brak tokena, wygasły token |
| `403` | Forbidden — brak uprawnień | Użytkownik nie ma uprawnień |
| `404` | Not Found — zasób nie istnieje | Nieznany ID użytkownika |
| `409` | Conflict — konflikt | Duplicate entry |
| `500` | Internal Server Error | Błąd serwera |

### Przykłady

**401 Unauthorized:**
```json
{
  "detail": "Authentication credentials were not provided.",
  "code": "not_authenticated"
}
```

**403 Forbidden:**
```json
{
  "detail": "You do not have permission to perform this action.",
  "code": "permission_denied"
}
```

**400 Bad Request:**
```json
{
  "username": ["This field is required."],
  "email": ["Enter a valid email address."]
}
```

---

## 📄 Paginacja

Wszystkie listy używają paginacji:

```json
{
  "count": 150,
  "next": "https://<domena>/api/activities/sessions/?page=2",
  "previous": null,
  "results": [...]
}
```

### Parametry paginacji

| Parametr | Opis | Domyślna | Max |
|----------|------|----------|-----|
| `page` | Numer strony | 1 | — |
| `page_size` | Liczba wyników na stronę | 50 | 500 |

---

## Admin — symulator skali i live map

**Uprawnienia:** `IsAdminRole` (JWT).  
**Runbook:** [operations/SIMULATOR.md](./operations/SIMULATOR.md).

> **OpenAPI:** te same ścieżki są w schemacie pod `/api/schema/` i UI `/api/docs/` — po zmianach w `admin_views.py` zweryfikuj w Swaggerze.

### `GET /api/activities/admin/scale-preflight/`

Analiza ryzyka przed dużym testem (dysk, ETA, parallel cities).

| Query | Wymagane | Opis |
|-------|----------|------|
| `target_users` | tak | Np. `10000`, `300000` |
| `active_ratio` | nie | Domyślnie `0.3` |
| `skip_activities` | nie | `true` / `1` |

### `GET /api/activities/admin/sim-capacity/`

Szybka estymacja wymaganych workerów, pamięci i przepustowości dla planowanej symulacji. Przyjmuje `target_users`, `active_ratio` i `cheat_ratio`; nie uruchamia symulacji ani nie zapisuje danych.

### `GET /api/activities/admin/disk-audit/`

Log zdarzeń disk guard + bieżący snapshot.

| Query | Domyślnie | Max |
|-------|-----------|-----|
| `limit` | 100 | 500 |

**Odpowiedź (skrót):** `{ "events": [...], "current": { "used_gb", "budget_gb", "pct", "simulation_paused", "writes_blocked" } }`

### Batch — `POST/GET/DELETE /api/activities/admin/simulate/`

**POST — start batch**

```json
{
  "total_users": 10000,
  "days": 7,
  "clear": true,
  "skip_activities": true,
  "scale": 0.01
}
```

| Pole | Opis |
|------|------|
| `total_users` | Docelowi użytkownicy (preferowane nad `scale`) |
| `skip_activities` | `true` = tylko użytkownicy (szybciej) |
| `clear` | Wyczyść dane symulacji przed startem |

**Odpowiedź 202:** task Celery w kolejce `simulation`.

**409 — batch już działa:**

```json
{
  "error": "Simulation already running (120s elapsed). Wait for it to finish.",
  "running": true,
  "elapsed_seconds": 120.0
}
```

**GET — status:** `running`, `current_phase`, `progress_pct`, `users_created`, `batch_lock_held`, `log` (pary timestamp + wiadomość).

**DELETE — abort:** zatrzymuje batch i zwalnia lock.

### Live — `POST/GET/DELETE /api/activities/admin/live-simulate/`

**POST — start live** (dopiero po zakończeniu batcha)

```json
{
  "pool_pct": 1.0,
  "active_ratio": 0.3,
  "cheat_ratio": 0.05,
  "tick_seconds": 8
}
```

| Pole | Zakres |
|------|--------|
| `pool_pct` | 0.01–1.0 — ułamek puli zawodników z DB |
| `active_ratio` | 0–1 — ułamek puli jeżdżących jednocześnie |
| `tick_seconds` | 2–300 |

**409 — batch w toku (live zablokowany):**

```json
{
  "error": "Batch simulation is still in progress. Wait until it finishes (phase complete, lock released), then start Live Map.",
  "batch_running": true,
  "batch_lock_held": true,
  "batch_current_phase": "creating_users",
  "batch_block_reason": "batch lock held"
}
```

**409 — live już działa:** `{ "error": "Live simulation already running." }`

**GET — status:** `running`, `pool_size`, `active_rides`, `currently_riding`, `batch_blocks_live`, `batch_block_reason`, `log`.

**DELETE — stop live:** zatrzymuje symulację i zwalnia lock.

### `POST /api/activities/admin/simulator-reset/`

Czyści flagi Redis batch/live (bez kasowania użytkowników). Użyj po zawieszeniu lub przed ponownym testem.

```json
{
  "status": "reset",
  "live_lock_held": false,
  "batch_lock_held": false,
  "live_stuck": false,
  "wipe_cleared": true
}
```

### `GET /api/activities/admin/worker-status/`

Status workerów Celery (kolejki, aktywne taski) — weryfikacja, że `celery-worker-simulation` nasłuchuje na `simulation`.

### Telemetria live (mapa admin)

`GET /api/activities/telemetry/live/?bbox=…&limit=…&zoom=…` — pozycje na Live Map (osobna ścieżka, patrz implementacja `TelemetryLiveView`).

---

> **Zobacz także:** [🛡️ RBAC Guide](./RBAC.md) — system uprawnień  
> **Zobacz także:** [operations/SIMULATOR.md](./operations/SIMULATOR.md) — kolejność batch → live  
> **Zobacz także:** [📡 Swagger Docs](http://localhost:8000/api/docs/) — interaktywna dokumentacja
