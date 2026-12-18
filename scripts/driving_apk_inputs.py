"""Validate and export API/telemetry endpoints for the manual driving-APK build.

Runs BEFORE any build step. The endpoint values are supplied at run time ONLY as
repository secrets (no workflow inputs) and are never stored in the repository. This script never
writes an endpoint (or any part of it) to stdout/stderr. Log masking is done by the
workflow: GitHub masks secret values automatically, and the preceding workflow step adds
masks for the host forms derived from the secrets.
"""

from __future__ import annotations

import ipaddress
import os
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit

MAX_LENGTH = 253
BLOCKED_SUFFIXES = (".local", ".localhost", ".internal", ".lan", ".home", ".localdomain")
BLOCKED_NAMES = {"localhost", "ip6-localhost"}


class EndpointError(ValueError):
    """Raised with a value-free message when an endpoint is unacceptable."""


LABEL = re.compile(r"^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$")


def check_host(label: str, host: str) -> None:
    """Accept only an unambiguous ASCII DNS name.

    Clients normalise hosts with the WHATWG URL parser, which turns ``127.2`` or
    ``%31%32%37.0.0.2`` into ``127.0.0.2``. Anything the parser could read as an IP
    (a numeric/hex last label), percent-encoding, IDN/punycode and local-style names
    are therefore refused instead of being normalised. Messages never contain the host.
    """
    if "%" in host or not host.isascii():
        raise EndpointError(f"{label} must be a plain ASCII DNS name (no escapes)")
    try:
        ipaddress.ip_address(host.strip("[]"))
    except ValueError:
        pass
    else:
        raise EndpointError(f"{label} must use a DNS name, not an IP address")
    labels = host.split(".")
    if len(labels) < 2 or not all(LABEL.match(part) for part in labels):
        raise EndpointError(f"{label} must be a fully qualified DNS name")
    if not labels[-1][0].isalpha() or any(part.startswith("xn--") for part in labels):
        raise EndpointError(f"{label} must end in an alphabetic, non-IDN top-level label")
    if host in BLOCKED_NAMES or host.endswith(BLOCKED_SUFFIXES):
        raise EndpointError(f"{label} must be a public-style DNS name, not localhost/local")


def normalize_endpoint(label: str, raw: str | None) -> str:
    value = raw or ""
    if not value.strip():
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
    check_host(label, host)
    if port is not None and not 1 <= port <= 65535:
        raise EndpointError(f"{label} has an invalid port")
    canonical = f"https://{host}" + (f":{port}" if port is not None else "")
    # Only the exact canonical origin is accepted. Anything that normalization would rewrite
    # (trailing dot or slash, upper case, default port, ...) makes the value that is
    # written to GITHUB_ENV differ from the secret that GitHub and the mask step know,
    # which could print an unmasked address in the public log.
    if value != canonical:
        raise EndpointError(
            f"{label} must be exactly https://<lowercase-dns-name>[:port] "
            "(no trailing dot or slash, no upper case)"
        )
    return canonical


def resolve(label: str, raw: str | None) -> str:
    if not (raw or "").strip():
        raise EndpointError(f"{label} secret is missing or empty")
    return normalize_endpoint(label, raw)


def main() -> int:
    env = os.environ
    try:
        api = resolve("API URL", env.get("ENDPOINT_API_ORIGIN"))
        telemetry = resolve("Telemetry URL", env.get("ENDPOINT_TELEMETRY_ORIGIN"))
    except EndpointError as exc:
        print(f"::error::{exc}", file=sys.stderr)
        return 1

    env_file = env.get("GITHUB_ENV")
    if not env_file:
        print("::error::GITHUB_ENV is not set", file=sys.stderr)
        return 1
    with Path(env_file).open("a", encoding="utf-8") as handle:
        handle.write(f"EXPO_PUBLIC_API_URL={api}\n")
        handle.write(f"EXPO_PUBLIC_TELEMETRY_URL={telemetry}\n")
    print("Endpoints accepted: both https, DNS-named, non-local (values not printed).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
