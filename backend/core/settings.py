import os
import sys
from datetime import timedelta
from pathlib import Path

from redis.backoff import NoBackoff
from redis.retry import Retry

from core.sentry import init_sentry
from database_url import with_password

init_sentry()  # Phase 10: Observability


BASE_DIR = Path(__file__).resolve().parent.parent

# SECRET_KEY: prefer explicit env var, auto-generate on Railway/Heroku-like platforms
# when one isn't set, so deploys don't crash.  Logging warns the operator.
_DEFAULT_UNSAFE = "default-unsafe-key-for-dev"
SECRET_KEY = os.getenv("SECRET_KEY", _DEFAULT_UNSAFE)
DEBUG = os.getenv("DEBUG", "0") == "1"
# Never enable DEBUG=1 in production at 300k scale: Django's django.db.backends logger
# can emit full INSERT SQL including password hashes from bulk_create. Use Railway logs only.

if not DEBUG and SECRET_KEY == _DEFAULT_UNSAFE:
    # Railway / Heroku / Render — auto-generate a random key so the app CAN start.
    # This invalidates existing sessions/JWT tokens, but that's acceptable for a
    # one-time deploy.  The operator should set SECRET_KEY explicitly.
    _on_paas = bool(os.getenv("RAILWAY_SERVICE_NAME") or os.getenv("DYNO") or os.getenv("RENDER"))
    if _on_paas:
        import secrets

        SECRET_KEY = secrets.token_urlsafe(50)
        import warnings

        warnings.warn(
            "⚠️  SECRET_KEY auto-generated for this deploy. "
            "Set SECRET_KEY variable in Railway to persist sessions/JWT across restarts."
        )
    else:
        raise RuntimeError(
            "SECRET_KEY must be set in production. Set the SECRET_KEY environment variable."
        )
from core.production_guards import (
    assert_home_lab_hosts,
    parse_allowed_hosts,
    redirect_exempt_paths,
    warn_insecure_allowed_hosts,
)

ALLOWED_HOSTS = parse_allowed_hosts(os.getenv("ALLOWED_HOSTS"))
warn_insecure_allowed_hosts(ALLOWED_HOSTS, debug=DEBUG)
assert_home_lab_hosts(ALLOWED_HOSTS, os.getenv("SECURE_REDIRECT_EXEMPT_HEALTH"))

# Feature Flags — gradual rollout control
DEPARTMENTS_ENABLED = os.getenv("DEPARTMENTS_ENABLED", "1") == "1"

# Security hardening — HTTPS enforcement (disabled in DEBUG for local dev)
# Railway terminates HTTPS at the load balancer — check X-Forwarded-Proto
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_SSL_REDIRECT = not DEBUG
# Home lab only (opt-in env): plain-HTTP loopback health probes must not be redirected.
SECURE_REDIRECT_EXEMPT = redirect_exempt_paths(os.getenv("SECURE_REDIRECT_EXEMPT_HEALTH"))
SECURE_HSTS_SECONDS = (
    604800 if not DEBUG else 0
)  # 1 week (ramp up to 1 year after confirming stable HTTPS)
SECURE_HSTS_INCLUDE_SUBDOMAINS = not DEBUG
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.gis",
    "django.contrib.sites",
    "rest_framework",
    "rest_framework_gis",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "drf_spectacular",
    "allauth",
    "allauth.account",
    "allauth.socialaccount",
    "allauth.socialaccount.providers.google",
    "users",
    "activities",
    "events",
    "clubs",
    "rewards",
    "core",
    "django_celery_beat",
]

SITE_ID = 1

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "core.middleware.TenantRLSMiddleware",
    "core.middleware.ImpersonationAuditMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "allauth.account.middleware.AccountMiddleware",
]

ROOT_URLCONF = "core.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "core.wsgi.application"

import dj_database_url

_database_url = with_password(os.getenv("DATABASE_URL"), os.getenv("DB_PASSWORD"))
if not _database_url:
    raise RuntimeError(
        "DATABASE_URL environment variable is required. "
        "Set it in Railway → Backend service → Variables."
    )

DATABASES = {
    "default": dj_database_url.parse(_database_url, engine="django.contrib.gis.db.backends.postgis")
}
if "sqlite" not in _database_url.lower():
    DATABASES["default"]["CONN_MAX_AGE"] = int(os.getenv("DATABASE_CONN_MAX_AGE", "60"))

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

AUTH_USER_MODEL = "users.User"

LANGUAGE_CODE = "pl"
TIME_ZONE = "Europe/Warsaw"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = os.path.join(BASE_DIR, "staticfiles")
STATICFILES_STORAGE = "whitenoise.storage.CompressedManifestStaticFilesStorage"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

_REST_AUTH_CLASSES = [
    "users.jwt_auth.MFAEnforcingJWTAuthentication",
]
if os.getenv("SIM_LAB_ACCEPT_PROXY", "0").lower() in ("1", "true", "yes"):
    _REST_AUTH_CLASSES.insert(0, "users.sim_lab_proxy_auth.SimLabProxyAuthentication")

REST_FRAMEWORK = {
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "EXCEPTION_HANDLER": "core.exception_handler.localized_exception_handler",
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_AUTHENTICATION_CLASSES": _REST_AUTH_CLASSES,
    "DEFAULT_THROTTLE_CLASSES": [
        "core.throttling.AnonRateThrottle",
        "core.throttling.UserRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "anon": "30/minute",
        "user": "300/minute",
        "login": "5/minute",
        # Accounts created, not attempts.
        "register": "5/hour",
        "refresh": "300/minute",
        # Per account, for all the endpoints that take a code.
        "mfa_code": "5/minute",
        "old_password": "5/minute",
        "password_reset": "3/hour",
        "ride_import": "20/day",
    },
    # How many proxies in front of the server add to X-Forwarded-For. The address
    # of the client is read that far from the end; the rest may be made up by it.
    "NUM_PROXIES": int(os.getenv("TRUSTED_PROXY_COUNT", "1")),
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=60),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=30),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "AUTH_HEADER_TYPES": ("Bearer",),
    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",
    # Tokens carry a digest of the password hash and end when the password changes.
    "CHECK_REVOKE_TOKEN": True,
    "TOKEN_REFRESH_SERIALIZER": "users.jwt_refresh.TokenRefreshSerializer",
}
# How long the immediately previous refresh token gets the same answer again when
# the first one was lost on the way. Short on purpose: within it a stolen previous
# token works too. 0 switches it off; more than 60 s is never accepted.
JWT_REFRESH_REUSE_GRACE_SECONDS = min(
    max(int(os.getenv("JWT_REFRESH_REUSE_GRACE_SECONDS", "60")), 0), 60
)

ALLAUTH_SITE_ID = 1
AUTHENTICATION_BACKENDS = [
    "django.contrib.auth.backends.ModelBackend",
    "users.auth_backends.AnyCaseEmailBackend",
]
ACCOUNT_LOGIN_METHODS = {"email", "username"}
ACCOUNT_SIGNUP_FIELDS = ["email*", "username*", "password1*", "password2*"]
ACCOUNT_EMAIL_VERIFICATION = "optional"
import os

SOCIALACCOUNT_PROVIDERS = {
    "google": {
        "APP": {
            "client_id": os.getenv("GOOGLE_CLIENT_ID", ""),
            "secret": os.getenv("GOOGLE_SECRET", ""),
        },
        "SCOPE": ["profile", "email"],
        "AUTH_PARAMS": {"access_type": "online"},
    }
}

# CORS — restricted to known domains (was: CORS_ALLOW_ALL_ORIGINS = True)
_CORS_DEFAULTS = [
    "http://localhost:3000",
    "http://localhost:3001",
    "http://localhost:3002",
    "http://localhost:3003",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8000",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
    "http://localhost:8081",
    "https://sport-admin.vercel.app",
    "https://sport-platform.com",
    "https://admin-production-083b.up.railway.app",
]
_extra_cors = [o.strip() for o in os.getenv("CORS_ALLOWED_ORIGINS", "").split(",") if o.strip()]
_env_origins = []
for _origin_var in ("FRONTEND_URL", "ADMIN_URL"):
    _origin_val = os.getenv(_origin_var, "").strip().rstrip("/")
    if _origin_val.startswith(("http://", "https://")):
        _env_origins.append(_origin_val)
CORS_ALLOWED_ORIGINS = list(dict.fromkeys(_CORS_DEFAULTS + _env_origins + _extra_cors))
CORS_ALLOW_CREDENTIALS = True
_extra_csrf = [o.strip() for o in os.getenv("CSRF_TRUSTED_ORIGINS", "").split(",") if o.strip()]
CSRF_TRUSTED_ORIGINS = list(dict.fromkeys(CORS_ALLOWED_ORIGINS + _extra_csrf))

# Added to the logging of Django, which with DEBUG=0 only mails errors to ADMINS. Errors of
# views (500) go to the container log with a traceback; core.log_redaction scrubs every
# record before it gets here. With DEBUG=1 Django prints them itself.
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {"require_debug_false": {"()": "django.utils.log.RequireDebugFalse"}},
    "formatters": {"plain": {"format": "%(asctime)s %(levelname)s %(name)s %(message)s"}},
    "handlers": {
        "request_errors": {
            "class": "logging.StreamHandler",
            "level": "ERROR",
            "filters": ["require_debug_false"],
            "formatter": "plain",
        }
    },
    "loggers": {"django.request": {"handlers": ["request_errors"]}},
}

# Security headers
SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
CSRF_COOKIE_SECURE = True
SESSION_COOKIE_SECURE = True
X_FRAME_OPTIONS = "DENY"

SPECTACULAR_SETTINGS = {
    "TITLE": "4VELO API - Global Platform",
    "DESCRIPTION": "High-performance telemetry and competition engine for cities and corporations.",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "COMPONENT_SPLIT_PATCH": True,
    "COMPONENT_SPLIT_REQUEST": True,
    # users.models defines TextChoices Role, then re-exports rbac_models.Role (same name).
    # Import string "users.models.Role" resolves to the Model, not TextChoices — use values.
    "ENUM_NAME_OVERRIDES": {
        "LegacyUserRoleEnum": [
            "GLOBAL_OWNER",
            "TENANT_ADMIN",
            "TENANT_MODERATOR",
            "ATHLETE",
            "SPONSOR",
        ],
    },
    "SWAGGER_UI_SETTINGS": {
        "deepLinking": True,
        "persistAuthorization": True,
        "displayOperationId": True,
    },
    "CONTACT": {"name": "akarn", "url": "https://github.com/akarn"},
}

# Phase 7: Celery — Async Task Queue
# Broker: auto-detects Redis Cluster or standalone from environment
_redis_cluster_nodes = os.getenv("REDIS_CLUSTER_NODES", "")
_redis_password = os.getenv("REDIS_PASSWORD", "")

if _redis_cluster_nodes:
    _celery_broker = f"redis://{_redis_cluster_nodes.split(',')[0]}/1"
else:
    _redis_url = os.getenv("REDIS_URL", "redis://redis:6379/1")
    # Inject REDIS_PASSWORD if set and not already in URL
    if _redis_password and "@" not in _redis_url.split("://", 1)[1]:
        import urllib.parse

        parsed = urllib.parse.urlparse(_redis_url)
        encoded_pw = urllib.parse.quote(_redis_password, safe="")
        _redis_url = parsed._replace(
            netloc=f":{encoded_pw}@{parsed.hostname}:{parsed.port or 6379}"
        ).geturl()
    _celery_broker = _redis_url

# "default" stays in the memory of each process. The limits and the password reset tokens
# have their own cache, shared by all processes; core/throttling.py and
# users/password_reset.py tell what happens without Redis.
_local_cache = {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}
LIMITS_REDIS_CACHE = {
    "BACKEND": "django.core.cache.backends.redis.RedisCache",
    "LOCATION": _celery_broker,
    "KEY_PREFIX": "limits",
    # A dead Redis must not hold up signing in.
    "OPTIONS": {
        "socket_connect_timeout": 0.5,
        "socket_timeout": 0.5,
        "retry": Retry(NoBackoff(), 0),
    },
}
CACHES = {
    "default": _local_cache,
    "limits": LIMITS_REDIS_CACHE,
    "limits_fallback": {**_local_cache, "LOCATION": "limits"},
}
if (
    "pytest" in sys.modules
    or sys.argv[1:2] == ["test"]
    or os.path.basename(sys.argv[0]) == "run_pytest.py"
):
    # Tests count in memory, next to "default", so cache.clear() resets the limits too.
    CACHES["limits"] = _local_cache

CELERY_BROKER_URL = _celery_broker
CELERY_RESULT_BACKEND = _celery_broker
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_TIMEZONE = "Europe/Warsaw"

# Worker reliability (Railway OOM / SIGKILL): ack after task body, requeue on worker loss.
CELERY_TASK_ACKS_LATE = os.getenv("CELERY_TASK_ACKS_LATE", "true").lower() in (
    "1",
    "true",
    "yes",
    "on",
)
CELERY_TASK_REJECT_ON_WORKER_LOST = os.getenv(
    "CELERY_TASK_REJECT_ON_WORKER_LOST",
    "true",
).lower() in ("1", "true", "yes", "on")
CELERY_WORKER_PREFETCH_MULTIPLIER = int(os.getenv("CELERY_WORKER_PREFETCH_MULTIPLIER", "1"))
CELERY_WORKER_MAX_TASKS_PER_CHILD = int(os.getenv("CELERY_MAX_TASKS_PER_CHILD", "200"))

# Force Celery to run synchronously in local/SQLite dev environment if DATABASE_URL is SQLite
if "sqlite" in os.getenv("DATABASE_URL", ""):
    CELERY_TASK_ALWAYS_EAGER = True
    CELERY_ALWAYS_EAGER = True
    PASSWORD_HASHERS = [
        "django.contrib.auth.hashers.MD5PasswordHasher",
    ]

# Separate queues: critical (telemetry/BRouter) and notifications (push/email)
CELERY_TASK_ROUTES = {
    "activities.tasks.snapshot_live_positions_to_timescale": {"queue": "default"},
    "activities.tasks.deliver_live_map_webhook": {"queue": "notifications"},
    "activities.tasks.evaluate_live_map_alerts": {"queue": "default"},
    "activities.tasks.monitor_postgres_disk": {"queue": "default"},
    "activities.wipe_tasks.*": {"queue": "default"},
    "activities.tasks.*": {"queue": "critical"},
    "activities.ml_retrain.*": {"queue": "default"},
    "events.tasks.*": {"queue": "critical"},
    "users.push_tasks.*": {"queue": "notifications"},
    "notifications.tasks.*": {"queue": "notifications"},
    # Must precede simulator_tasks.* wildcard (Celery matches most specific route).
    "activities.simulator_tasks.route_live_ride_task": {"queue": "routing"},
    "activities.simulator_tasks.*": {"queue": "simulation"},
}
CELERY_TASK_QUEUE_MAX_PRIORITY = 10

# Celery Beat: Periodic task schedule
from celery.schedules import crontab

CELERY_BEAT_SCHEDULE = {
    # ML model retraining — every Monday at 03:00 Warsaw
    "ml-model-retrain-weekly": {
        "task": "activities.tasks.retrain_ml_model",
        "schedule": crontab(hour=3, minute=0, day_of_week=1),
        "options": {"queue": "default"},
    },
    # Leaderboard MV refresh — every 5 minutes
    "refresh-city-rankings-mv": {
        "task": "activities.tasks.refresh_city_rankings_mv",
        "schedule": crontab(minute="*/5"),
        "options": {"queue": "default"},
    },
    # Weekly leaderboard digest — every Monday at 09:00
    "weekly-leaderboard-digest": {
        "task": "activities.tasks.send_leaderboard_digest",
        "schedule": crontab(hour=9, minute=0, day_of_week=1),
        "args": ("global", 10),
        "options": {"queue": "notifications"},
    },
    # City leaderboard recalculate — every 15 minutes
    "city-leaderboard-recalculate": {
        "task": "activities.tasks.recalculate_city_leaderboard",
        "schedule": crontab(minute="*/15"),
        "options": {"queue": "default"},
    },
    # Daily event cleanup — every day at 02:00
    "daily-event-cleanup": {
        "task": "events.tasks.close_expired_events",
        "schedule": crontab(hour=2, minute=0),
        "options": {"queue": "default"},
    },
    # Admin dashboard KPI cache — every 4 minutes (TTL 300s)
    "warm-dashboard-stats-cache": {
        "task": "activities.tasks.warm_dashboard_stats_cache",
        "schedule": crontab(minute="*/4"),
        "options": {"queue": "default"},
    },
    # Postgres disk guard — every 5 minutes (simulation safeguards + audit)
    "postgres-disk-monitor": {
        "task": "activities.tasks.monitor_postgres_disk",
        "schedule": crontab(minute="*/5"),
        "options": {"queue": "default"},
    },
    # Live Map Timescale snapshot — warm path writer (Redis → telemetry hypertable)
    "live-map-timescale-snapshot": {
        "task": "activities.tasks.snapshot_live_positions_to_timescale",
        "schedule": 10.0,
        "options": {"queue": "default"},
    },
    # Live Map alert detector — evaluate webhook conditions per tenant
    "live-map-alert-detector": {
        "task": "activities.tasks.evaluate_live_map_alerts",
        "schedule": 60.0,
        "options": {"queue": "default"},
    },
    # Feedback reports to GitHub: what did not go at once, and copies to delete (#557).
    "feedback-github-sync": {
        "task": "activities.tasks.sync_feedback_github",
        "schedule": crontab(minute="*/10"),
        "options": {"queue": "default"},
    },
    # T72 privacy lifecycle enforcement — every 24 hours.
    "privacy-data-retention-daily": {
        "task": "users.tasks.enforce_data_retention",
        "schedule": 86400.0,
        "options": {"queue": "default"},
    },
}

# Feedback reports copied to a private GitHub repository (#557). Off by default. The key
# needs only the right to Issues in that one repository and is read only from the environment.
# Import of a ride from a FIT or GPX file (#962). Off: the address answers 404.
RIDE_FILE_IMPORT_ENABLED = os.getenv("RIDE_FILE_IMPORT_ENABLED", "false").lower() == "true"

FEEDBACK_GITHUB_ENABLED = os.getenv("FEEDBACK_GITHUB_ENABLED", "false").lower() == "true"
FEEDBACK_GITHUB_REPO = os.getenv("FEEDBACK_GITHUB_REPO", "").strip()
FEEDBACK_GITHUB_TOKEN = os.getenv("FEEDBACK_GITHUB_TOKEN", "").strip()

# Fixes of the mobile app handed out to phones (#560). Off by default. They are signed
# elsewhere; the server has only the public certificate. See core.mobile_updates.
MOBILE_UPDATES_ENABLED = os.getenv("MOBILE_UPDATES_ENABLED", "false").lower() == "true"
MOBILE_UPDATES_DIR = os.getenv("MOBILE_UPDATES_DIR", "").strip()
MOBILE_UPDATES_CERTIFICATE = os.getenv("MOBILE_UPDATES_CERTIFICATE", "").strip()
MOBILE_UPDATES_CHANNELS = [
    c.strip() for c in os.getenv("MOBILE_UPDATES_CHANNELS", "proby").split(",") if c.strip()
]

# Register drf-spectacular extensions (SafeGeoFeatureModelSerializerExtension).
import core.openapi_extensions  # noqa: E402, F401
