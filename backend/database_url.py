"""Put the password into a database address, percent-encoded.

Compose cannot encode a value, so the home lab gives the address without a password and
the password apart, in DB_PASSWORD. Pasted as it is, a password with "@", ":" or "/"
breaks the address, and error messages then quote parts of it.
"""

from __future__ import annotations

from urllib.parse import quote, urlsplit, urlunsplit


def with_password(url: str | None, password: str | None) -> str | None:
    """Return the address with the password; one that already has its own is kept."""
    if not url or not password:
        return url
    parts = urlsplit(url)
    user, at, host = parts.netloc.rpartition("@")
    if not at or ":" in user:
        return url
    return urlunsplit(parts._replace(netloc=f"{user}:{quote(password, safe='')}@{host}"))
