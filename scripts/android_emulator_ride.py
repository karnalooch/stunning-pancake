#!/usr/bin/env python3
"""CI: one synthetic ride of the installed test APK on an Android emulator.

The server is the Home Lab stack of the same job (`home_lab.py up`), reached by the app over
`adb reverse`. Login, onboarding, START, moving GPS, pause, resume, hold to end, summary; then
`verify-ride` asks the server. Screenshots and report.md go to --out, which is a PUBLIC
artifact: nothing else is written there (no APK, no logcat, no UI dumps). The account and its
password are made here and live only as long as the runner.
"""

from __future__ import annotations

import argparse
import re
import secrets
import string
import subprocess
import sys
import threading
import time
import xml.etree.ElementTree as ET
from pathlib import Path

APP_ID = "com.sport.athlete"
TENANT = "Emulator City"
USER = "emu.rider"
HERE = Path(__file__).resolve().parent
HOME_LAB = [sys.executable, str(HERE / "home_lab.py")]

# A made-up straight line in open land, about 5 m (one step a second) to the north.
START_LAT, START_LON = 52.0, 21.0
STEP_DEG = 0.000045
MIN_POINTS = 30
MIN_DISTANCE_M = 150.0
# A freshly booted emulator is busy for minutes; its launcher then "isn't responding".
CALM_LOAD = 4.0
CALM_SAMPLES = 3
SETTLE_SECONDS = 300
PERMISSIONS = (
    "ACCESS_FINE_LOCATION",
    "ACCESS_COARSE_LOCATION",
    "ACCESS_BACKGROUND_LOCATION",
    "POST_NOTIFICATIONS",
)


class Failed(Exception):
    pass


def find_node(xml: str, *, testid: str | None = None, text: str | None = None):
    """(x, y) of the middle of the first node with this testID or visible text."""
    try:
        root = ET.fromstring(xml)
    except ET.ParseError:
        return None
    for node in root.iter("node"):
        if testid is not None and node.get("resource-id") != testid:
            continue
        if text is not None and text not in (node.get("text"), node.get("content-desc")):
            continue
        match = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds", ""))
        if not match:
            continue
        x1, y1, x2, y2 = map(int, match.groups())
        if x2 > x1 and y2 > y1:
            return (x1 + x2) // 2, (y1 + y2) // 2
    return None


def field(xml: str, testid: str):
    """Attributes of the input with this testID, or None."""
    try:
        root = ET.fromstring(xml)
    except ET.ParseError:
        return None
    return next((n.attrib for n in root.iter("node") if n.get("resource-id") == testid), None)


def holds(node, value: str) -> bool:
    """The input shows the value; a password shows only as many dots."""
    if node is None:
        return False
    text = node.get("text", "")
    return len(text) == len(value) if node.get("password") == "true" else text == value


def redact(text: str, *values: str) -> str:
    """Tokens and the given values never reach the public log."""
    text = re.sub(r"eyJ[\w-]+\.[\w-]+\.[\w-]+", "<token>", text)
    text = re.sub(r"(?i)(bearer|password[\"'=: ]+)\s*[^\s\"',}]+", r"\1 <hidden>", text)
    for value in values:
        if value:
            text = text.replace(value, "<hidden>")
    return text


def latest_ride(output: str) -> dict[str, float]:
    """Distance and points of the newest ride from the table printed by `verify-ride`."""
    for line in output.splitlines():
        if line.startswith("-> LATEST: "):
            cells = [cell.strip() for cell in line.removeprefix("-> LATEST: ").split("|")]
            return {"distance_m": float(cells[4] or 0), "points": int(cells[6] or 0)}
    raise Failed("verify-ride printed no latest ride")


def adb(*args: str, timeout: int = 60, check: bool = True) -> str:
    result = subprocess.run(
        ["adb", *args], capture_output=True, text=True, errors="replace", timeout=timeout
    )
    if check and result.returncode != 0:
        raise Failed(f"adb {args[0]} {args[1] if len(args) > 1 else ''} failed")
    return result.stdout


class Gps(threading.Thread):
    """Feeds the emulator one position a second; it stands until `moving` is set."""

    def __init__(self) -> None:
        super().__init__(daemon=True)
        self.moving = threading.Event()
        self.stopped = threading.Event()
        self.steps = 0

    def run(self) -> None:
        while not self.stopped.is_set():
            if self.moving.is_set():
                self.steps += 1
            try:
                adb(
                    "emu",
                    "geo",
                    "fix",
                    f"{START_LON:.6f}",
                    f"{START_LAT + self.steps * STEP_DEG:.6f}",
                    "120",
                    check=False,
                    timeout=20,
                )
            except subprocess.TimeoutExpired:
                pass
            self.stopped.wait(1.0)


class App:
    def __init__(self, out: Path) -> None:
        self.out = out
        self.done: list[str] = []
        self.shots = 0

    def dump(self) -> str:
        """The screen, with a "... isn't responding" dialog answered "Wait" first."""
        xml = self._dump()
        for _ in range(3):
            anr = find_node(xml, testid="android:id/aerr_wait")
            if not anr:
                break
            print("dismissing a not-responding dialog", flush=True)
            adb("shell", "input", "tap", *map(str, anr))
            time.sleep(2)
            xml = self._dump()
        return xml

    def _dump(self) -> str:
        # The dump fails while the screen is busy; the caller asks again.
        try:
            adb("shell", "rm", "-f", "/sdcard/ui.xml", check=False)
            adb("shell", "uiautomator", "dump", "/sdcard/ui.xml", check=False, timeout=40)
            return adb("shell", "cat", "/sdcard/ui.xml", check=False)
        except subprocess.TimeoutExpired:
            return ""

    def wait(self, testid: str | None = None, *, text: str | None = None, seconds: int = 45):
        deadline = time.monotonic() + seconds
        while time.monotonic() < deadline:
            found = find_node(self.dump(), testid=testid, text=text)
            if found:
                return found
            time.sleep(1)
        raise Failed(f"not on screen after {seconds} s: {testid or text}")

    def settle(self) -> None:
        """Waits until the load stays low; goes on after a while, the steps have their checks."""
        deadline = time.monotonic() + SETTLE_SECONDS
        calm, load = 0, ""
        while time.monotonic() < deadline:
            self.dump()
            load = (adb("shell", "cat", "/proc/loadavg", check=False).split() or [""])[0]
            calm = calm + 1 if load and float(load) < CALM_LOAD else 0
            if calm >= CALM_SAMPLES:
                print(f"emulator calm, load {load}", flush=True)
                return
            time.sleep(5)
        print(f"emulator still busy after {SETTLE_SECONDS} s, load {load}; going on", flush=True)

    def tap(self, testid: str | None = None, **options) -> None:
        x, y = self.wait(testid, **options)
        adb("shell", "input", "tap", str(x), str(y))
        time.sleep(1.5)

    def hold(self, testid: str, ms: int) -> None:
        x, y = self.wait(testid)
        adb("shell", "input", "swipe", str(x), str(y), str(x), str(y), str(ms))

    def type(self, testid: str, value: str, *, secret: bool = False) -> None:
        # A slow emulator can drop what is typed before the field has the focus. The value is
        # typed only into the focused field, a secret only into a masked one.
        for _ in range(5):
            self.tap(testid)
            time.sleep(2)
            node = field(self.dump(), testid)
            if node is None or node.get("focused") != "true":
                continue
            if secret and node.get("password") != "true":
                continue
            try:
                adb("shell", "input", "text", value.replace(" ", "%s"))
            except subprocess.TimeoutExpired:
                # Its message would carry the whole command, the value too.
                raise Failed(f"typing timed out: {testid}") from None
            time.sleep(2)
            node = field(self.dump(), testid)
            if holds(node, value):
                return
            typed = len(node.get("text", "")) if node else 0
            adb("shell", "input", "keyevent", "KEYCODE_MOVE_END", check=False)
            adb("shell", "input", "keyevent", *["KEYCODE_DEL"] * typed, check=False)
        raise Failed(f"the text did not reach the field: {testid}")

    def require(self, testid: str, value: str) -> None:
        for _ in range(3):
            if holds(field(self.dump(), testid), value):
                return
            time.sleep(2)
        raise Failed(f"the field lost its text: {testid}")

    def shot(self, name: str) -> None:
        self.shots += 1
        png = subprocess.run(
            ["adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=60, check=False
        ).stdout
        if png.startswith(b"\x89PNG"):
            (self.out / f"{self.shots:02d}-{name}.png").write_bytes(png)

    def step(self, name: str) -> None:
        self.done.append(name)
        print(f"PASS: {name}", flush=True)


def home_lab(*args: str, stdin: str | None = None) -> str:
    result = subprocess.run(
        [*HOME_LAB, *args], input=stdin, capture_output=True, text=True, check=False
    )
    if result.returncode != 0:
        raise Failed(f"home_lab {args[0]}: {result.stderr.strip()[-300:]}")
    return result.stdout


def ride(app: App, gps: Gps, apk: Path, password: str) -> dict[str, float]:
    home_lab("create-tenant", TENANT)
    home_lab(
        "create-test-account", USER, "--tenant", TENANT, "--password-stdin", stdin=password + "\n"
    )
    app.step("synthetic tenant and account on the server of this job")

    adb("install", "-r", str(apk), timeout=600)
    for permission in PERMISSIONS:
        adb("shell", "pm", "grant", APP_ID, f"android.permission.{permission}")
    for port in (8000, 8001):
        adb("reverse", f"tcp:{port}", f"tcp:{port}")
    app.settle()
    gps.start()
    adb("shell", "am", "start", "-W", "-n", f"{APP_ID}/.MainActivity", timeout=180)
    app.wait("auth-welcome-login", seconds=180)
    app.shot("welcome")
    app.step("test APK installed and started")

    app.tap("auth-welcome-login")
    app.type("auth-email", USER)
    app.type("auth-password", password, secret=True)
    # Both still there before the form is sent.
    app.require("auth-email", USER)
    app.require("auth-password", password)
    app.tap("auth-submit")
    app.wait("onboarding-city-next", seconds=90)
    app.step("login")

    app.tap(text=TENANT)
    app.shot("onboarding-city")
    app.tap("onboarding-city-next")
    app.tap("onboarding-department-skip", seconds=90)
    app.shot("onboarding-finish")
    app.tap("onboarding-finish-join")
    app.wait("tab-start-ride", seconds=120)
    app.shot("home")
    app.step("onboarding")

    app.tap("tab-start-ride")
    app.wait("start-ride-primary")
    app.shot("start-screen")
    app.tap("start-ride-primary")
    app.wait("ride-pause-button", seconds=90)
    app.shot("ride-started")
    app.step("ride started")

    gps.moving.set()
    time.sleep(60)
    app.shot("ride-moving")
    gps.moving.clear()
    app.tap("ride-pause-button")
    app.wait("ride-paused-resume")
    app.shot("ride-paused")
    app.step("60 s of moving GPS, pause")

    app.tap("ride-paused-resume")
    app.wait("ride-pause-button")
    gps.moving.set()
    time.sleep(30)
    app.shot("ride-resumed")
    gps.moving.clear()
    app.tap("ride-pause-button")
    # Ending takes a hold of 900 ms; a tap only shows a hint.
    app.hold("ride-paused-stop", 2500)
    app.wait("ride-summary-screen", seconds=90)
    time.sleep(10)
    app.shot("ride-summary")
    app.step("resume, hold to end, summary")

    app.tap("ride-summary-back-home")
    app.wait("tab-start-ride")
    app.shot("home-after-ride")
    app.step("back home")

    # Delivery goes on in the background: the server gets some time.
    deadline = time.monotonic() + 180
    while True:
        try:
            output = home_lab("verify-ride", USER)
            break
        except Failed:
            if time.monotonic() > deadline:
                raise
            time.sleep(10)
    print(output.strip())
    result = latest_ride(output)
    if result["points"] < MIN_POINTS or result["distance_m"] < MIN_DISTANCE_M:
        raise Failed(f"ride too small on the server: {result}")
    app.step("server has the finished ride with all its points (verify-ride)")
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apk", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)

    password = "".join(secrets.choice(string.ascii_letters + string.digits) for _ in range(24))
    app, gps = App(args.out), Gps()
    problem, result = "", {}
    try:
        result = ride(app, gps, args.apk, password)
    except (Failed, subprocess.TimeoutExpired) as error:
        problem = redact(str(error), password)
        print(f"FAIL: {problem}", file=sys.stderr, flush=True)
        app.shot("failure")
        # The log of the job only, filtered; never an artifact.
        log = adb(
            "logcat", "-d", "-t", "200", "-s", "ReactNativeJS:*", "AndroidRuntime:E", check=False
        )
        print(redact(log, password))
    finally:
        gps.stopped.set()

    lines = [
        "# Android emulator ride (synthetic data)",
        "",
        f"Result: {'FAIL: ' + problem if problem else 'PASS'}",
        "",
    ]
    lines += [f"- {name}" for name in app.done]
    if result:
        lines += ["", f"Server: {result['points']} points, {result['distance_m']} m"]
    (args.out / "report.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return 1 if problem else 0


if __name__ == "__main__":
    raise SystemExit(main())
