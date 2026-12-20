"""The emulator from the command line (#560, step 0). Only adb, which must see one device
(or set ANDROID_SERIAL).

    python proba-ota/telefon.py start              opens the app
    python proba-ota/telefon.py ubij               stops it at once, as the system does
    python proba-ota/telefon.py widac              texts on the screen
    python proba-ota/telefon.py czekaj "tekst" 60  waits until it is there
    python proba-ota/telefon.py dotknij "tekst"    waits 20 s for it and taps
    python proba-ota/telefon.py przytrzymaj "tekst" 3000
    python proba-ota/telefon.py wpisz "tekst"      into the field tapped before
    python proba-ota/telefon.py jedz 60            a ride: 60 s, a point every second, 18 km/h
    python proba-ota/telefon.py siec tak|nie
    python proba-ota/telefon.py logi               what expo-updates and the app said
    python proba-ota/telefon.py zrzut nazwa        picture into the working directory
"""

import os
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
APP = "com.fourvelo.proba.ota"
WORK = Path(os.environ.get("PROBA_DIR", "D:/orca/tools/4velo-ota-proba"))


def adb(*args: str) -> bytes:
    return subprocess.run(["adb", *args], capture_output=True, check=True, timeout=60).stdout


def nodes() -> list[tuple[str, int, int]]:
    """Text or label, and the middle of it."""
    try:
        adb("shell", "uiautomator", "dump", "/sdcard/proba.xml")
        root = ET.fromstring(adb("exec-out", "cat", "/sdcard/proba.xml"))
    except (subprocess.CalledProcessError, ET.ParseError):
        return []  # The screen was moving.
    result = []
    for node in root.iter("node"):
        x1, y1, x2, y2 = map(int, re.findall(r"-?\d+", node.get("bounds", "")) or [0] * 4)
        for text in {node.get("text", ""), node.get("content-desc", "")} - {""}:
            result.append((text, (x1 + x2) // 2, (y1 + y2) // 2))
    return result


def wait_for(text: str, seconds: float) -> tuple[int, int] | None:
    end = time.monotonic() + seconds
    while True:
        # The whole text first: "Start" must not catch a longer sentence.
        found = nodes()
        for right in (lambda seen: seen == text, lambda seen: text.lower() in seen.lower()):
            for seen, x, y in found:
                if right(seen):
                    return x, y
        if time.monotonic() > end:
            print(f"Nie widać: {text}. Widać: {[seen for seen, _, _ in found]}")
            return None
        time.sleep(0.5)


def ride(seconds: int) -> None:
    """On from where the last one ended. A made-up place in the middle of the Baltic."""
    state = WORK / "jazda-miejsce.txt"
    north = float(state.read_text()) if state.exists() else 55.5
    for _ in range(seconds):
        north += 5 / 111_320
        adb("emu", "geo", "fix", "18.5", f"{north:.6f}", "0")
        time.sleep(1)
    state.write_text(f"{north:.6f}")


def main(command: str, *args: str) -> int:
    if command == "start":
        adb("shell", "monkey", "-p", APP, "-c", "android.intent.category.LAUNCHER", "1")
    elif command == "ubij":
        # Not "am force-stop": after it Android does not start the ride recording again by itself.
        pid = adb("shell", f"pidof {APP} || true").decode().strip()
        if not pid:
            print("Aplikacja nie działa.")
            return 1
        try:
            adb("shell", "run-as", APP, "kill", "-9", pid)
        except subprocess.CalledProcessError:
            # A release build has no run-as; only an emulator image with root lets us kill it.
            adb("shell", "su", "0", "kill", "-9", pid)
    elif command == "widac":
        print("\n".join(text for text, _, _ in nodes()))
    elif command == "czekaj":
        return 0 if wait_for(args[0], float(args[1] if len(args) > 1 else 20)) else 1
    elif command in ("dotknij", "przytrzymaj"):
        place = wait_for(args[0], 20)
        if not place:
            return 1
        x, y = map(str, place)
        hold = args[1] if command == "przytrzymaj" and len(args) > 1 else None
        adb("shell", "input", *(["swipe", x, y, x, y, hold] if hold else ["tap", x, y]))
    elif command == "wpisz":
        adb("shell", "input", "text", args[0].replace(" ", "%s"))
    elif command == "jedz":
        ride(int(args[0]))
    elif command == "siec":
        way = {"tak": "enable", "nie": "disable"}[args[0]]
        for radio in ("wifi", "data"):
            adb("shell", "svc", radio, way)
    elif command == "logi":
        lines = adb("logcat", "-d", "-v", "time").decode("utf-8", "replace").splitlines()
        wanted = re.compile(r"dev\.expo\.updates|\[UPDATE\]|\[RIDE\]|PROBA:|FATAL EXCEPTION")
        print("\n".join(line for line in lines if wanted.search(line)))
    elif command == "zrzut":
        picture = WORK / f"{args[0]}.png"
        picture.write_bytes(adb("exec-out", "screencap", "-p"))
        print(picture)
    else:
        print(__doc__)
        return 2
    return 0


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(__doc__)
        raise SystemExit(2)
    try:
        raise SystemExit(main(*sys.argv[1:]))
    except subprocess.CalledProcessError as error:
        print("adb:", error.stderr.decode("utf-8", "replace").strip())
        raise SystemExit(1) from None
