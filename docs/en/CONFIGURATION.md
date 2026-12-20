# Document

| | |
|--|--|
| **Status** | ✅ Active |
| **Owner role** | Documentation maintainer |
| **Last reviewed** | 2026-06-04 |
| **Audience** | See canonical document |
| **lang** | en |
| **translation** | [Polski](../CONFIGURATION.md) |
| **canonical_path** | docs/en/CONFIGURATION.md |
---

| | |
|--|--|
| **Status** | ✅ Active |
| **Owner role** | Backend Lead |
| **Last reviewed** | 2026-06-03 |
| **Audience** | Developers, Platform Operator |

Complete 4VELO platform setup guide - environment variables, Django settings, Celery, Redis, PostGIS and external integrations.

**SSOT production caps:** [operations/RAILWAY_CELERY_MEMORY.md](./operations/RAILWAY_CELERY_MEMORY.md) - do not duplicate full `SCALE_*` tables here.

---

## 📋 Overview of environment variables

All environment variables are located in the `.env` file (or set in the Railway panel). The full list is in [`.env.example`](../../.env.example).

Special sections in `.env.example`:

- **Scale / load test** - `SCALE_*` (see also [operations/SIMULATOR.md](./operations/SIMULATOR.md))
- **BRouter** - `BROUTER_URL`, `BROUTER_TIMEOUT`

---

## 🔧 Django Settings

### Configuration file: [`backend/core/settings.py`](../../backend/core/settings.py)

### Key settings

| Setting | Value | Description |
|------------|---------|------|
| `SECRET_KEY` | Env var | Cryptographic key for session and JWT |
| `JWT_REFRESH_REUSE_GRACE_SECONDS` | `60` (0–60) | How long the immediately previous refresh token gets the same answer again when the first one was lost on the network; `0` switches it off |
| `TELEMETRY_INGEST_JWT_SECRET` | empty | Key of the ride tokens. The same value in the backend, which signs them, and in telemetry, which checks them. The main and the home compose files pass it to both services. After changing the key or updating the main compose file recreate both together: `docker compose up -d --force-recreate backend telemetry`; otherwise telemetry refuses ride tokens. When empty, `SECRET_KEY` is used |
| `TELEMETRY_INGEST_AUDIENCE_REQUIRED` | `1` | Telemetry accepts points only with a ride token, for the ride and the account in that token. Only an explicit `0`, `false`, `no` or `off` switches this off. Applies while `TELEMETRY_INGEST_JWT_REQUIRED` is on |
| `TELEMETRY_INGEST_JWT_REQUIRED` | `1` | Telemetry accepts points only with a signed token. Only an explicit `0`, `false`, `no` or `off` switches this off. Without a key it answers 503 |
| `FEEDBACK_GITHUB_ENABLED` | `false` | Copies new reports from the app to a private GitHub repository. Reports received while it is off do not go out later either |
| `FEEDBACK_GITHUB_REPO` | empty | `owner/name`. Before every sending the server checks that the repository is private; without a confirmation nothing is sent. A copy remembers its repository. After a change of the name the server does not delete copies from the previous one and says so in the log; it deletes them once the previous value is back |
| `FEEDBACK_GITHUB_TOKEN` | empty | A key only for Issues (read and write) in that one repository, with an expiry date. Letters, digits and underscores only; with any other character copying and deleting stand still and the log says why. Needed only in `celery_worker`. Keep it after switching the sending off as long as copies exist: deleting them needs it too |
| `TRUSTED_PROXY_COUNT` | `1` | How many proxies add an address to `X-Forwarded-For`. The server takes the address of the client for the limits from that place, counted from the end. Too low: all clients share one limit. Too high: the client can give a made-up address. `0`: the header is ignored |
| `MOBILE_UPDATES_ENABLED` | `false` | Handing out fixes of the app to phones (#560). Off: the addresses answer 404 |
| `MOBILE_UPDATES_DIR` | empty | Directory with signed fixes, read-only for the server. `backend/core/mobile_updates.py` describes its layout |
| `MOBILE_UPDATES_CERTIFICATE` | empty | PEM file with the public certificate, the same as in the APK. Without it the server hands out nothing. The private key is not here and must not be |
| `MOBILE_UPDATES_CHANNELS` | `proby` | Channels separated by commas, e.g. `proby,wszyscy`. Each has its own address |
| `DEBUG` | `0` or `1` | Debug mode (disabled in production) |
| `ALLOWED_HOSTS` | `*` or list | Allowed hosts for requests |
| `SECURE_SSL_REDIRECT` | `not DEBUG` | Force HTTPS |
| `SECURE_HSTS_SECONDS` | `604800` | HSTS max-age (1 week) |
| `SESSION_COOKIE_SECURE` | `not DEBUG` | Secure flag for session cookies |
| `CSRF_COOKIE_SECURE` | `not DEBUG` | Secure flag for CSRF cookies |

### Security hardening```python
# Wymuszenie HTTPS (wyłączone w DEBUG)
SECURE_SSL_REDIRECT = not DEBUG
SECURE_HSTS_SECONDS = 604800  # 1 tydzień
SECURE_HSTS_INCLUDE_SUBDOMAINS = not DEBUG
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = 'same-origin'
X_FRAME_OPTIONS = 'DENY'

# Proxy SSL (Railway terminates HTTPS)
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
```### Installed applications```python
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'django.contrib.gis',           # PostGIS
    'django.contrib.sites',         # django-allauth
    'rest_framework',               # DRF
    'rest_framework_gis',           # DRF GIS
    'rest_framework_simplejwt',     # JWT Auth
    'rest_framework_simplejwt.token_blacklist',
    'corsheaders',                  # CORS
    'drf_spectacular',              # OpenAPI Schema
    'allauth',                      # Social Auth
    'allauth.account',
    'allauth.socialaccount',
    'allauth.socialaccount.providers.google',
    'users',                        # Apps
    'activities',
    'events',
    'clubs',
    'rewards',
    'core',
    'django_celery_beat',           # Celery scheduler
]
```### Middleware```python
MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',  # Static files
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'core.middleware.TenantRLSMiddleware',          # RLS isolation
    'core.middleware.ImpersonationAuditMiddleware', # Audit logging
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    'allauth.account.middleware.AccountMiddleware',
]
```---

## 🔐 JWT authorization

### SimpleJWT configuration```python
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    ),
    'DEFAULT_SCHEMA_CLASS': 'drf_spectacular.openapi.AutoSchema',
    'DEFAULT_PAGINATION_CLASS': 'rest_framework.pagination.PageNumberPagination',
    'PAGE_SIZE': 50,
}

SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(minutes=60),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': True,
    'ALGORITHM': 'HS256',
    'SIGNING_KEY': SECRET_KEY,
    'AUTH_HEADER_TYPES': ('Bearer',),
    'TOKEN_REFRESH_SERIALIZER': 'users.jwt_refresh.TokenRefreshSerializer',
}
```### JWT endpoints

| Endpoint | Method | Description |
|----------|--------|------|
| `/api/auth/token/` | POST | Obtaining a token (access + refresh) |
| `/api/auth/token/refresh/` | POST | Refreshing the access token |

---

## 🔄 Celery Configuration

### Configuration```python
# Celery Broker
CELERY_BROKER_URL = os.getenv('REDIS_URL', 'redis://redis:6379/0')
CELERY_RESULT_BACKEND = os.getenv('REDIS_URL', 'redis://redis:6379/0')

# Serializacja
CELERY_ACCEPT_CONTENT = ['json']
CELERY_TASK_SERIALIZER = 'json'
CELERY_RESULT_SERIALIZER = 'json'

# Timezone
CELERY_TIMEZONE = 'UTC'
CELERY_ENABLE_UTC = True

# Task routing
CELERY_TASK_ROUTES = {
    'activities.tasks.*': {'queue': 'celery'},
}

# Beat scheduler (okresowe zadania)
CELERY_BEAT_SCHEDULER = 'django_celery_beat.schedulers:DatabaseScheduler'
```### Starting workers```bash
# Worker Celery
celery -A core worker -l info -Q critical,notifications

# Beat scheduler
celery -A core beat -l info --scheduler django_celery_beat.schedulers:DatabaseScheduler
```### Docker Compose```yaml
# Celery Worker
celery_worker:
  build: ./backend
  command: celery -A core worker -l info -Q critical,notifications
  environment:
    DATABASE_URL: postgres://...
    REDIS_URL: redis://redis:6379/0
  depends_on:
    - db
    - redis

# Celery Beat
celery_beat:
  build: ./backend
  command: celery -A core beat -l info
  environment:
    DATABASE_URL: postgres://...
    REDIS_URL: redis://redis:6379/0
  depends_on:
    - db
    - redis
```---

## 🔴 Redis Configuration

### Redis usage

| Function | Description |
|---------|------|
| Celery Broker | Asynchronous task queue |
| Cache | API response caching |
| Leaderboard | Sorted Sets for Rankings |
| Sessions | Session backend (optional) |
| Telemetry | GPS position caching |

### Configuration```bash
# URL do Redis
REDIS_URL=redis://redis:6379/0

# Opcjonalnie: klaster Redis
REDIS_CLUSTER_NODES=redis-node-1:6379,redis-node-2:6379,redis-node-3:6379
```

### Request limits

The count is in Redis (`CACHES["limits"]`), shared by all server processes.

| Limit | Value | Whom it counts |
|-------|-------|----------------|
| `anon` | 30 per minute | client address, not signed in |
| `user` | 300 per minute | signed-in account |
| `login` | 5 per minute | client address, every sign-in attempt |
| `register` | 5 per hour | client address, only accounts created |
| `refresh` | 300 per minute | client address, session refresh; uses up none of the other limits |
| `mfa_code` | 5 per minute | account; every MFA code given, right or wrong, at sign-in and at `mfa/verify-session/`, `mfa/setup/`, `mfa/enable/` and `mfa/disable/` together |
| `old_password` | 5 per minute | account; every present password given to change the password or one's own e-mail address, in the profile and in the account form together |
| `password_reset` | 3 per hour | account; messages with a password reset link. Over the limit none is sent and the answer is the same |

When Redis does not answer, signing in goes on and each process counts in its own memory, so the limit is at most as many times higher as there are processes. The server then logs the error `limits.redis_unavailable`, tries Redis every 30 seconds and logs `limits.redis_back` once it is back. In the Redis cluster mode (`REDIS_CLUSTER_NODES`) the shared count is not supported and the same substitute applies.

Password reset tokens, valid for 30 minutes, are in the same place, so a token works in every server process. Without Redis it works only in the process that made it, and the log has the error `password_reset.redis_unavailable`.

### Leaderboard (Sorted Sets)```python
# Klucz leaderboardu
LEADERBOARD_KEY = f"leaderboard:{city_id}"

# TTL cache (sekundy)
LEADERBOARD_CACHE_TTL=30
```---

## 🗺️ PostGIS Configuration

### Required extensions```sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS hstore;
```### Django configuration```python
# GIS libraries
INSTALLED_APPS += ['django.contrib.gis']

# Spatial backend
DATABASES = {
    'default': {
        'ENGINE': 'django.contrib.gis.db.backends.postgis',
        ...
    }
}
```### GDAL/GEOS environment variables```bash
# Docker automatycznie ustawia te ścieżki
GDAL_LIBRARY_PATH=/usr/lib/x86_64-linux-gnu/libgdal.so
GEOS_LIBRARY_PATH=/usr/lib/x86_64-linux-gnu/libgeos_c.so
```---

## 💳 Stripe Integration

Stripe is fail-closed. Empty or incomplete configuration makes checkout/webhook operations unavailable; the backend never returns mock-success billing URLs.

### Configuration

```bash
# Required for any Stripe API call.
STRIPE_SECRET_KEY=

# Required for signed webhook processing.
STRIPE_WEBHOOK_SECRET=

# Optional B2C subscription price.
STRIPE_B2C_PRICE_ID=

# B2B is disabled unless this explicit launch fence is enabled.
STRIPE_B2B_BILLING_ENABLED=0
STRIPE_B2B_PRICE_ID=

# Server-owned checkout/portal redirects. Clients do not choose billing redirects.
FRONTEND_URL=https://admin.example.com
```

### Authority

| Surface | Authority |
|----------|-----------|
| `/api/rewards/stripe/b2b/` | Canonical B2B checkout. Requires TENANT_ADMIN/GLOBAL_OWNER and authoritative tenant scope. |
| `/api/rewards/stripe/b2c/` | Rewards B2C checkout; fail-closed when Stripe/B2C price is missing. |
| `/api/rewards/stripe/portal/` | Authenticated user's own Stripe customer portal. |
| `/api/rewards/stripe/webhook/` | Signed rewards webhook; unavailable without webhook secret. |
| `/api/activities/payments/*` | Legacy B2C compatibility surface; not B2B authority. |

Never put Stripe secrets in client-side or `EXPO_PUBLIC_*` variables.

---

## 📧 Email (SendGrid) Setup

### Configuration```bash
# Klucz API SendGrid
SENDGRID_API_KEY=SG.xxxx...

# Adres nadawcy
FROM_EMAIL=no-reply@4velo.app
FROM_NAME=4VELO Platform
```### Usage```python
from sendgrid import SendGridAPIClient
from sendgrid.helpers.mail import Mail

sg = SendGridAPIClient(os.getenv('SENDGRID_API_KEY'))

message = Mail(
    from_email=os.getenv('FROM_EMAIL'),
    to_emails=user.email,
    subject='Welcome to 4VELO!',
    html_content='<h1>Welcome!</h1>'
)
sg.send(message)
```---

## 🔗 OAuth (Strava, Garmin) Setup

### Strava OAuth

1. Register the app on [strava.com/settings/api](https://www.strava.com/settings/api)
2. Copy the Client ID and Client Secret
3. Set the redirect URI```bash
STRAVA_CLIENT_ID=12345
STRAVA_CLIENT_SECRET=abcdef...
STRAVA_REDIRECT_URI=https://sport-platform.com/api/activities/wearables/strava/callback/
```### Garmin OAuth

1. Register the application at [developer.garmin.com](https://developer.garmin.com)
2. Copy Consumer Key and Consumer Secret
3. Set up a callback URL```bash
GARMIN_CLIENT_ID=your-consumer-key
GARMIN_CLIENT_SECRET=your-consumer-secret
GARMIN_REDIRECT_URI=https://sport-platform.com/api/activities/wearables/garmin/callback/
```### Endpointy OAuth

| Endpoint | Opis |
|----------|------|
| `/api/activities/wearables/strava/auth/` | URL autoryzacji Strava |
| `/api/activities/wearables/strava/callback/` | Callback Strava |
| `/api/activities/wearables/garmin/auth/` | URL autoryzacji Garmin |
| `/api/activities/wearables/garmin/callback/` | Callback Garmin |
| `/api/activities/wearables/sync/` | Manualna synchronizacja |

---

## 🔍 Sentry Monitoring

### Konfiguracja```bash
# DSN Sentry (monitoring błędów)
SENTRY_DSN=https://xxx@yyy.ingest.sentry.io/zzz

# Środowisko
SENTRY_ENVIRONMENT=production

# Sample rate dla tracingu
SENTRY_TRACES_SAMPLE_RATE=0.1
```### Initialization```python
# backend/core/sentry.py
import sentry_sdk
from sentry_sdk.integrations.django import DjangoIntegration
from sentry_sdk.integrations.celery import CeleryIntegration

def init_sentry():
    sentry_sdk.init(
        dsn=os.getenv('SENTRY_DSN'),
        integrations=[
            DjangoIntegration(),
            CeleryIntegration(),
        ],
        environment=os.getenv('SENTRY_ENVIRONMENT', 'production'),
        traces_sample_rate=float(os.getenv('SENTRY_TRACES_SAMPLE_RATE', '0.1')),
        send_default_pii=True,
    )
```---

## 🤖 LLM (AI Coaching) Configuration

### Configuration```bash
# Klucz API OpenAI (lub kompatybilny)
OPENAI_API_KEY=sk-...

# Opcjonalnie: endpoint API LLM
LLM_API_URL=https://api.openai.com/v1

# Opcjonalnie: model LLM
LLM_MODEL=gpt-4o-mini

# Timeout (ms)
LLM_TIMEOUT_MS=5000
```### Usage

- **Mobile Coach**: `gpt-4o-mini` (low latency <500ms P95)
- **Admin System Intelligence**: `gpt-4o` (deeper analysis)

---

## 🌐 CORS Configuration

### Settings```python
CORS_ALLOWED_ORIGINS = os.getenv('CORS_ALLOWED_ORIGINS', '').split(',')
CORS_ALLOW_CREDENTIALS = True
CORS_ALLOW_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']
CORS_ALLOW_HEADERS = ['Authorization', 'Content-Type', 'Accept']
```### Environment variable```bash
CORS_ALLOWED_ORIGINS=http://localhost:3001,http://localhost:5173,https://sport-platform.com
```---

## 📊 Additional variables

### Reward system

| Variable | Default | Description |
|---------|----------|------|
| `REWARDS_POINTS_PER_KM` | 10 | Points per kilometer |

### Privacy Zones

| Variable | Default | Description |
|---------|----------|------|
| `PRIVACY_DENSITY_BOOST_THRESHOLD` | 3 | Threshold for density boost |
| `PRIVACY_DENSITY_BOOST_FACTOR` | 1.5 | Density boost factor |

### ML Anti-Cheat

| Variable | Default | Description |
|---------|----------|------|
| `ML_MODEL_PATH` | `/app/models/anomaly_detector.pkl` | ML Model Path |
| `ML_ANOMALY_THRESHOLD` | -0.15 | Anomaly Threshold |

### RLS / Citus

| Variable | Default | Description |
|---------|----------|------|
| `RLS_APP_ROLE` | `4velo_app` | Application role for RLS |
| `CITUS_SHARD_COUNT` | 32 | Number of Citus shards |

### Scale simulation and BRouter

Full operations table: [operations/SIMULATOR.md](./operations/SIMULATOR.md). Code: [`backend/activities/scale_config.py`](../../backend/activities/scale_config.py).

| Variable | Where to set | Description |
|---------|---------------|------|
| `BROUTER_URL` | backend, celery-worker-simulation | E.g. `http://brouter.railway.internal:17777/brouter` |
| `SCALE_POSTGRES_DISK_BUDGET_GB` | backend, celery-worker-simulation | Postgres Volume Budget (Railway often 5) |
| `SCALE_SIM_STRICT_ROAD_ROUTES` | celery-worker-simulation | `1` = only routes from BRouter |
| `CELERY_WORKER_QUEUES` | celery-worker-simulation | `simulation` |

---

> **Next step:** [🛡️ RBAC Guide](./RBAC.md)  
> **Operations:** [operations/](./operations/)
