"""Validate and export API/telemetry endpoints for the manual driving-APK build.

Runs BEFORE any build step. The endpoint values are supplied at run time (workflow
inputs or repository secrets) and are never stored in the repository. Every accepted
value is registered with the GitHub Actions log masker first, so the host name does
not appear in later log lines. Output never echoes a value.
"""

from __future__ import annotations

import ipaddress
import os
import sys
from pathlib import Path
from urllib.parse import urlsplit

MAX_LENGTH = 253
BLOCKED_SUFFIXES = (".local", ".localhost", ".internal", ".lan", ".home", ".localdomain")
BLOCKED_NAMES = {"localhost", "ip6-localhost"}


class EndpointError(ValueError):
    """Raised with a value-free message when an endpoint is unacceptable."""


def normalize_endpoint(label: str, raw: str | None) -> str:
    value = (raw or "").strip()
    if not value:
        raise EndpointError(f"{label} is empty")
    if len(value) > MAX_LENGTH or any(ch.isspace() or ord(ch) < 32 for ch in value):
        raise EndpointError(f"{label} contains whitespace/control characters or is too long")
    try:
        parts = urlsplit(value)
        port = parts.port
    except ValueError as exc:
        raise EndpointError(f"{label} is not a valid URL") from exc
    if parts.scheme != "https":
        raise EndpointError(f"{label} must use https")
    if parts.username is not None or parts.password is not None or "@" in parts.netloc:
        raise EndpointError(f"{label} must not contain credentials")
    if parts.query or parts.fragment or "?" in value or "#" in value:
        raise EndpointError(f"{label} must not contain a query or fragment")
    if parts.path not in ("", "/"):
        raise EndpointError(f"{label} must be an origin without a path")
    host = (parts.hostname or "").rstrip(".").lower()
    if not host:
        raise EndpointError(f"{label} has no host")
    try:
        ipaddress.ip_address(host)
    except ValueError:
        pass
    else:
        raise EndpointError(f"{label} must use a DNS name, not an IP address")
    if (
        host in BLOCKED_NAMES
        or host.endswith(BLOCKED_SUFFIXES)
        or "." not in host
        or host.startswith("xn--")
    ):
        raise EndpointError(f"{label} must be a public-style DNS name, not localhost/local")
    if port is not None and not 1 <= port <= 65535:
        raise EndpointError(f"{label} has an invalid port")
    return f"https://{host}" + (f":{port}" if port is not None else "")


def resolve(label: str, direct: str | None, fallback: str | None) -> str:
    return normalize_endpoint(label, direct if (direct or "").strip() else fallback)


def main() -> int:
    env = os.environ
    try:
        api = resolve("API URL", env.get("INPUT_API_URL"), env.get("SECRET_API_URL"))
        telemetry = resolve(
            "Telemetry URL", env.get("INPUT_TELEMETRY_URL"), env.get("SECRET_TELEMETRY_URL")
        )
    except EndpointError as exc:
        print(f"::error::{exc}", file=sys.stderr)
        return 1

    for secret in (api, telemetry):
        host = secret.split("://", 1)[1]
        print(f"::add-mask::{secret}")
        print(f"::add-mask::{host}")
        print(f"::add-mask::{host.split(':', 1)[0]}")

    env_file = env.get("GITHUB_ENV")
    if not env_file:
        print("::error::GITHUB_ENV is not set", file=sys.stderr)
        return 1
    with Path(env_file).open("a", encoding="utf-8") as handle:
        handle.write(f"EXPO_PUBLIC_API_URL={api}\n")
        handle.write(f"EXPO_PUBLIC_TELEMETRY_URL={telemetry}\n")
    print("Endpoints accepted: both https, DNS-named, non-local (values masked).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
