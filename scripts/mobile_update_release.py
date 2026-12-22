"""Releases a signed fix of the mobile app (#560); see backend/core/mobile_update_release.py.

    python scripts/mobile_update_release.py <package> --updates <dir> --certificate <pem>
        --channel proby --version 0.4.0

Needs Python with Django and cryptography, no database and no settings of the server.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from django.conf import settings


def main() -> int:
    parser = argparse.ArgumentParser(description="Releases a signed fix of the mobile app.")
    parser.add_argument("package", type=Path)
    parser.add_argument("--updates", type=Path, required=True, help="MOBILE_UPDATES_DIR")
    parser.add_argument("--certificate", type=Path, required=True, help="the public one, PEM")
    parser.add_argument("--channel", required=True)
    parser.add_argument("--version", required=True, help="version of the APK")
    asked = parser.parse_args()
    # Before anything of the backend is imported, so its own settings are never read.
    settings.configure(USE_TZ=True, MOBILE_UPDATES_CERTIFICATE=str(asked.certificate))
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
    from core.mobile_update_release import publish
    from core.mobile_updates import BrokenRelease

    try:
        done = publish(asked.package, asked.updates, asked.channel, asked.version)
    except (BrokenRelease, OSError) as error:
        print(f"Refused: {error}", file=sys.stderr)
        return 1
    if done.held_back:
        print(f"Put right, but not handed out: {done.name}: {done.held_back}")
    else:
        print(f"Released: {asked.channel}, {asked.version}, {done.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
