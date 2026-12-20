"""HTTPS server for the trial (#560, step 0), on the computer with the emulator.

    python proba-ota/serwer.py                      runs; the emulator sees it as 10.0.2.2:8443
    python proba-ota/serwer.py ustaw nazwa=wartość  changes how it behaves, at once
    python proba-ota/serwer.py stan                 the settings
    python proba-ota/serwer.py jazdy                what came from the rides, and whether it is whole

Settings:
    poprawki=serwer    our own code (backend/core/mobile_updates.py) hands out `paczka`
    poprawki=prosty    no checks: hands out `paczka` from the bad ones as it is
    poprawki=503       "unavailable", also for the files
    poprawki=milczy    breaks the connection, as if the server were off
    paczka=r1          name of a package; paczka=brak means there is no fix
    kbps=0             speed of the files in kB/s; 0: no limit
    utnij_kb=0         breaks the main file off after so many kB; 0: no
    jazda=tak          the rest of the backend works; jazda=nie: 503

It is a fake backend: any name and password signs in, rides lie in jazdy.json.
"""

import json
import os
import ssl
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
REPO = Path(__file__).resolve().parents[1]
WORK = Path(os.environ.get("PROBA_DIR", "D:/orca/tools/4velo-ota-proba"))
PACKAGES, KEYS = WORK / "paczki", WORK / "klucze"
STATE, RIDES, LOG = WORK / "stan.json", WORK / "jazdy.json", WORK / "serwer.log"
CHANNEL = "proby"
VERSION = json.loads((REPO / "version.json").read_text(encoding="utf-8"))["version"]
DEFAULTS = {"poprawki": "serwer", "paczka": "brak", "kbps": 0, "utnij_kb": 0, "jazda": "tak"}
CHOICES = {"poprawki": {"serwer", "prosty", "503", "milczy"}, "jazda": {"tak", "nie"}}
SEQ_BLOCK = 1_000_000
lock = threading.Lock()


def read(path: Path, default):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def write(path: Path, content) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".new")
    temporary.write_text(json.dumps(content, ensure_ascii=False, indent=1), encoding="utf-8")
    temporary.replace(path)


_client = None


def ask_our_server(path: str, headers: dict | None = None) -> tuple[int, dict, bytes]:
    """The real views of the backend, without its database."""
    global _client
    with lock:
        if _client is None:
            sys.path.insert(0, str(REPO / "backend"))
            import types

            import django
            from django.conf import settings
            from django.urls import path as route

            urls = types.ModuleType("proba_urls")
            sys.modules["proba_urls"] = urls
            urls.urlpatterns = []
            settings.configure(
                ALLOWED_HOSTS=["*"],
                ROOT_URLCONF="proba_urls",
                USE_TZ=True,
                MOBILE_UPDATES_ENABLED=True,
                MOBILE_UPDATES_DIR=str(PACKAGES / "updates"),
                MOBILE_UPDATES_CERTIFICATE=str(KEYS / "ota.pem"),
                MOBILE_UPDATES_CHANNELS=[CHANNEL],
            )
            django.setup()
            from core import mobile_updates as ours
            from django.test import Client

            base = "api/mobile-updates/<str:channel>/"
            urls.urlpatterns += [
                route(
                    base + "manifest/", ours.mobile_update_manifest, name="mobile-update-manifest"
                ),
                route(
                    base + "assets/<str:digest>/",
                    ours.mobile_update_asset,
                    name="mobile-update-asset",
                ),
            ]
            _client = Client()
    ask = {
        "expo-protocol-version": "1",
        "expo-platform": "android",
        "expo-runtime-version": VERSION,
    }
    response = _client.get(path, headers=headers or ask, secure=True)
    body = b"".join(response.streaming_content) if response.streaming else response.content
    return response.status_code, dict(response.items()), body


def package(name: str) -> Path:
    good = PACKAGES / "updates" / CHANNEL / "android" / VERSION / name
    return good if good.is_dir() else PACKAGES / "zle" / name


def settings_from(args: list[str]) -> int:
    state = {**DEFAULTS, **read(STATE, {})}
    for item in args:
        name, _, value = item.partition("=")
        if name not in DEFAULTS or value not in CHOICES.get(name, {value}):
            print(f"Nie znam: {item}")
            return 1
        if name == "paczka" and value != "brak" and not package(value).is_dir():
            print(f"Nie ma paczki {value}")
            return 1
        state[name] = int(value) if isinstance(DEFAULTS[name], int) else value
    good = PACKAGES / "updates" / CHANNEL / "android" / VERSION
    if state["poprawki"] == "serwer":
        if state["paczka"] != "brak" and package(state["paczka"]).parent != good:
            print("Nasz serwer wydaje tylko dobre paczki. Do złych ustaw poprawki=prosty.")
            return 1
        good.mkdir(parents=True, exist_ok=True)
        pointer = good / "current"
        if state["paczka"] == "brak":
            pointer.unlink(missing_ok=True)
        else:
            pointer.write_text(state["paczka"], encoding="ascii")
    # Counted anew: the second question about a swapped package gets the other one.
    state["pytania"] = 0
    write(STATE, state)
    print(json.dumps(state, ensure_ascii=False))
    return 0


def whole(seqs: list[int]) -> bool:
    """Every block goes 1, 2, 3… as the real server requires."""
    last: dict[int, int] = {}
    for seq in sorted(set(seqs)):
        block, place = divmod(seq, SEQ_BLOCK)
        if place != last.get(block, 0) + 1:
            return False
        last[block] = place
    return bool(last)


def show_rides() -> int:
    for number, ride in read(RIDES, {}).items():
        seqs = ride["seqs"]
        print(
            f"jazda {number}: punktów {len(set(seqs))}, powtórzonych {len(seqs) - len(set(seqs))}, "
            f"numery {'bez luk' if whole(seqs) else 'Z LUKĄ'}, "
            f"koniec {ride.get('end_time') or 'brak'}, dystans {ride.get('distance', 0):.0f} m"
        )
    return 0


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, text, *args):
        line = f"{time.strftime('%H:%M:%S')} {text % args}"
        print(line, flush=True)
        with LOG.open("a", encoding="utf-8") as file:
            file.write(line + "\n")

    def answer(self, status: int, body: bytes, headers: dict | None = None, kbps=0, cut=0) -> None:
        self.send_response(status)
        for name, value in (headers or {}).items():
            if name.lower() != "content-length":
                self.send_header(name, value)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command == "HEAD":
            return
        part = max(1, kbps * 1024 // 10) if kbps else 1 << 20
        for start in range(0, len(body), part):
            if cut and start >= cut:
                self.log_message("%s", "URWANE")
                return self.hang_up()
            self.wfile.write(body[start : start + part])
            if kbps:
                time.sleep(0.1)

    def hang_up(self) -> None:
        self.close_connection = True
        self.connection.close()

    def json(self, content, status=200) -> None:
        self.answer(status, json.dumps(content).encode(), {"Content-Type": "application/json"})

    def handle_one_request(self) -> None:
        try:
            super().handle_one_request()
        except (ConnectionError, ssl.SSLError, ValueError):
            self.close_connection = True

    def body(self) -> dict:
        data = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        try:
            return json.loads(data) if data else {}
        except ValueError:
            return {}

    def do_GET(self):
        self.serve({})

    do_HEAD = do_GET

    def do_POST(self):
        self.serve(self.body())

    do_PATCH = do_PUT = do_DELETE = do_POST

    def serve(self, body: dict) -> None:
        state = {**DEFAULTS, **read(STATE, {})}
        path = self.path.split("?")[0]
        if path.startswith("/api/mobile-updates/"):
            return self.updates(path, state)
        if state["jazda"] == "nie":
            return self.json({"detail": "off"}, 503)
        self.backend(path, body)

    # -- fixes -----------------------------------------------------------------------------

    def updates(self, path: str, state: dict) -> None:
        mode = state["poprawki"]
        if mode == "milczy":
            return self.hang_up()
        if mode == "503":
            return self.answer(503, b"Update unavailable", {"Content-Type": "text/plain"})
        asset = "/assets/" in path
        if mode == "serwer":
            status, headers, body = ask_our_server(path, dict(self.headers.items()))
        elif asset:
            file = PACKAGES / "updates" / CHANNEL / "assets" / path.rstrip("/").rsplit("/", 1)[1]
            status, headers = 200, {"Content-Type": "application/octet-stream"}
            body = file.read_bytes()
        else:
            status, headers, body = self.unchecked(state)
        if asset:
            other = package(state["paczka"]) / "inaczej.json"
            if mode == "prosty" and path.rstrip("/").endswith(
                read(other, {}).get("podmien_plik", "-")
            ):
                body = body[:-1] + bytes([body[-1] ^ 1])
            # Only the code is big enough to be broken off.
            cut = state["utnij_kb"] * 1024 if len(body) > 1 << 20 else 0
            return self.answer(status, body, headers, state["kbps"], cut)
        self.answer(status, body, headers)

    def unchecked(self, state: dict) -> tuple[int, dict, bytes]:
        protocol = {"expo-protocol-version": "1", "expo-sfv-version": "0"}
        if state["paczka"] == "brak":
            return 204, protocol, b""
        folder = package(state["paczka"])
        other = read(folder / "inaczej.json", {})
        if "potem" in other:
            with lock:
                fresh = read(STATE, {})
                fresh["pytania"] = fresh.get("pytania", 0) + 1
                write(STATE, fresh)
            if fresh["pytania"] > 1:
                folder = package(other["potem"])
        kind = "manifest" if (folder / "manifest.json").exists() else "directive"
        head = f'--proba\r\nContent-Disposition: form-data; name="{kind}"\r\n'
        head += "Content-Type: application/json; charset=utf-8\r\n"
        if (folder / "signature").exists():
            head += f"expo-signature: {(folder / 'signature').read_text(encoding='ascii')}\r\n"
        content = (folder / f"{kind}.json").read_bytes()
        headers = {
            **protocol,
            "Cache-Control": "private, max-age=0",
            "Content-Type": "multipart/mixed; boundary=proba",
            **other.get("naglowki", {}),
        }
        return 200, headers, head.encode() + b"\r\n" + content + b"\r\n--proba--\r\n"

    # -- the rest of the backend -------------------------------------------------------------

    def backend(self, path: str, body: dict) -> None:
        if path in ("/api/auth/token/", "/api/auth/token/refresh/"):
            moment = time.time_ns()
            return self.json({"access": f"access-{moment}", "refresh": f"refresh-{moment}"})
        if path == "/api/users/profile/":
            return self.json(
                {"id": 1, "username": "proba", "email": "proba@example.test", "role": "RIDER"}
            )
        if path == "/api/core/notices/active/":
            return self.json({"notices": []})
        if path == "/api/users/tenants/public/":
            return self.json([{"id": "1", "name": "Miasto próby"}])
        if path == "/api/users/departments/tree/":
            return self.json([])
        if path == "/api/telemetry/ingest/batch":
            return self.points(body)
        if path == "/api/activities/sessions/":
            return self.new_ride(body) if self.command == "POST" else self.history()
        if path.startswith("/api/activities/sessions/"):
            number, _, action = path.removeprefix("/api/activities/sessions/").partition("/")
            return self.ride(number, action.strip("/"), body)
        self.json({"detail": "not in the trial"}, 404)

    def new_ride(self, body: dict) -> None:
        with lock:
            rides = read(RIDES, {})
            # The same start is the same ride, as on the real server.
            number = next(
                (n for n, ride in rides.items() if ride["start_time"] == body.get("start_time")),
                str(len(rides) + 1),
            )
            rides.setdefault(
                number,
                {
                    "start_time": body.get("start_time"),
                    "type": body.get("type", "BIKE"),
                    "seqs": [],
                    "batches": [],
                },
            )
            write(RIDES, rides)
        self.json({"id": int(number)}, 201)

    def history(self) -> None:
        rides = read(RIDES, {})
        self.json([self.row(n, ride) for n, ride in rides.items() if ride.get("end_time")])

    def row(self, number: str, ride: dict) -> dict:
        return {
            "id": int(number),
            "type": ride["type"],
            "start_time": ride["start_time"],
            "end_time": ride.get("end_time"),
            "distance": ride.get("distance", 0),
            "duration": ride.get("ride_seconds"),
            "duration_without_pauses": ride.get("ride_seconds") is not None,
            "is_verified": False,
            "verification_score": 0,
            "route_coords": None,
            "created_at": ride["start_time"],
        }

    def ride(self, number: str, action: str, body: dict) -> None:
        with lock:
            rides = read(RIDES, {})
            ride = rides.get(number)
            if ride is None:
                return self.json({"detail": "no such ride"}, 404)
            if action == "telemetry-token":
                return self.json(
                    {
                        "token": f"telemetry-{number}",
                        "expires_at": "2099-01-01T00:00:00Z",
                        "audience": "telemetry",
                        "activity_id": int(number),
                    }
                )
            if action == "finalize-durable":
                if not whole(ride["seqs"]):
                    return self.json({"code": "sequence_range_incomplete"}, 409)
                if not ride.get("end_time"):
                    for name in ("end_time", "distance", "ride_seconds"):
                        ride[name] = body.get(name)
                    write(RIDES, rides)
        self.json(self.row(number, ride))

    def points(self, body: dict) -> None:
        number, packets = str(body.get("activity_id")), body.get("packets") or []
        answer = {"client_batch_id": body.get("client_batch_id"), "acked": True}
        with lock:
            rides = read(RIDES, {})
            ride = rides.get(number)
            if ride is None:
                return self.json({"detail": "no such ride"}, 404)
            if body.get("client_batch_id") in ride["batches"]:
                return self.json({**answer, "deduped": True}, 202)
            ride["batches"].append(body.get("client_batch_id"))
            ride["seqs"] += [packet["seq"] for packet in packets]
            write(RIDES, rides)
        self.json({**answer, "inserted": len(packets), "dropped_privacy": 0}, 202)


def run() -> None:
    write(STATE, {**DEFAULTS, **read(STATE, {}), "pytania": 0})
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(KEYS / "https.pem", KEYS / "https.key")
    # Only this computer; the emulator reaches it as 10.0.2.2.
    server = ThreadingHTTPServer(("127.0.0.1", int(os.environ.get("PROBA_PORT", "8443"))), Handler)
    server.daemon_threads = True
    server.socket = context.wrap_socket(
        server.socket, server_side=True, do_handshake_on_connect=False
    )
    print(
        f"Serwer próby działa: https://127.0.0.1:{server.server_port}. Koniec: Ctrl+C.", flush=True
    )
    server.serve_forever()


if __name__ == "__main__":
    command = sys.argv[1] if len(sys.argv) > 1 else "run"
    if command == "ustaw":
        raise SystemExit(settings_from(sys.argv[2:]))
    if command == "stan":
        raise SystemExit(settings_from([]))
    if command == "jazdy":
        raise SystemExit(show_rides())
    if command != "run":
        print(__doc__)
        raise SystemExit(2)
    try:
        run()
    except KeyboardInterrupt:
        pass
