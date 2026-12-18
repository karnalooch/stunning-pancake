"""Production environment guards (testable, imported from settings)."""

from __future__ import annotations

import os
import warnings


def parse_allowed_hosts(raw: str | None) -> list[str]:
    if not raw or not raw.strip():
        return ["*"]
    hosts = [h.strip() for h in raw.split(",") if h.strip()]
    return hosts or ["*"]


def redirect_exempt_paths(flag: str | None) -> list[str]:
    """`SECURE_REDIRECT_EXEMPT` patterns (matched against the path without leading slash).

    Opt-in for the home lab: the container healthcheck and `home_lab.py check` probe
    `/health/` over plain HTTP on loopback, which `SECURE_SSL_REDIRECT` (DEBUG=0) would turn
    into a 301 to an unreachable https URL. Only that one path is exempt, only when the
    deployment sets `SECURE_REDIRECT_EXEMPT_HEALTH=1`; production does not.
    """
    return [r"^health/$"] if (flag or "").strip() == "1" else []


def assert_home_lab_hosts(hosts: list[str], flag: str | None) -> None:
    """Home lab (`SECURE_REDIRECT_EXEMPT_HEALTH=1`) never runs with wildcard ALLOWED_HOSTS.

    Compose already refuses an empty value; this also stops a manual `ALLOWED_HOSTS=*` (or a
    leading-dot wildcard) that would pass Compose. Production and dev do not set the flag, so
    they are unchanged.
    """
    if (flag or "").strip() != "1":
        return
    wildcard = [host for host in hosts if "*" in host or host.startswith(".")]
    if wildcard:
        from django.core.exceptions import ImproperlyConfigured

        raise ImproperlyConfigured(
            "ALLOWED_HOSTS must list exact host names in the home lab (no '*' or leading-dot "
            "wildcards); see docs/en/operations/HOME_LAB.md"
        )


def is_paas_runtime() -> bool:
    return bool(os.getenv("RAILWAY_SERVICE_NAME") or os.getenv("DYNO") or os.getenv("RENDER"))


def is_production_runtime(*, debug: bool) -> bool:
    if debug:
        return False
    env = (
        (os.getenv("SENTRY_ENVIRONMENT") or os.getenv("RAILWAY_ENVIRONMENT") or "").strip().lower()
    )
    if env in ("production", "prod"):
        return True
    return is_paas_runtime()


def warn_insecure_allowed_hosts(hosts: list[str], *, debug: bool) -> None:
    if not is_production_runtime(debug=debug):
        return
    if "*" in hosts:
        warnings.warn(
            "ALLOWED_HOSTS contains '*' in production — set explicit hostnames "
            "(e.g. your-app.up.railway.app).",
            stacklevel=2,
        )
