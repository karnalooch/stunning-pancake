"""Makes and signs the fixes of the trial (#560, step 0).

    python proba-ota/paczka.py eksport              all variants of the code, about 3 minutes each
    python proba-ota/paczka.py podpisz <apk>        packages for the server, good and bad ones
    python proba-ota/paczka.py sprawdz              our server takes the good ones and refuses the bad

Everything goes to the working directory (PROBA_DIR, by default D:/orca/tools/4velo-ota-proba).
`podpisz` dates the packages from 30 minutes ago on and compares them with the APK, because the
phone takes only what is newer than the code it has.
"""

import base64
import copy
import datetime
import hashlib
import json
import mimetypes
import os
import shutil
import subprocess
import sys
import uuid
import zipfile
from pathlib import Path

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding

sys.stdout.reconfigure(encoding="utf-8")
REPO = Path(__file__).resolve().parents[1]
MOBILE = REPO / "mobile"
WORK = Path(os.environ.get("PROBA_DIR", "D:/orca/tools/4velo-ota-proba"))
EXPORTS, PACKAGES, KEYS = WORK / "eksport", WORK / "paczki", WORK / "klucze"
HOST = "https://10.0.2.2:8443"
CHANNEL = "proby"
VERSION = json.loads((REPO / "version.json").read_text(encoding="utf-8"))["version"]
ENV = {
    "NODE_ENV": "production",
    "EAS_BUILD_PROFILE": "proba-ota",
    "EXPO_PUBLIC_API_URL": HOST,
    "EXPO_PUBLIC_TELEMETRY_URL": HOST,
    "EXPO_PUBLIC_TELEMETRY_WS_INGEST": "false",
    "EXPO_PUBLIC_ENABLE_FIREBASE": "false",
    "EXPO_PUBLIC_VISION_FIXTURES": "false",
    "EXPO_NO_TELEMETRY": "1",
}

# name of the code: (number of the fix, text on the screen, image, breaks)
CODE = {
    "r1": (1, "PRÓBA: poprawka 1", "r1.png", False),
    "r2": (2, "PRÓBA: poprawka 2", "r2.png", False),
    "r3-psuje": (3, "PRÓBA: zepsuta", None, True),
    "r4": (4, "PRÓBA: poprawka 4", "r1.png", False),
}


def sha(data: bytes) -> bytes:
    return hashlib.sha256(data).digest()


def run_expo(args: list[str], patch: int) -> str:
    npx = shutil.which("npx")
    done = subprocess.run(
        [npx, "expo", *args],
        cwd=MOBILE,
        env={**os.environ, **ENV, "PROBA_PATCH": str(patch)},
        stdout=subprocess.PIPE,
        encoding="utf-8",
        check=True,
    )
    return done.stdout


def export() -> None:
    content, images = MOBILE / "src/proba/tresc.ts", MOBILE / "src/proba"
    original = content.read_text(encoding="utf-8")
    only = sys.argv[2:] or list(CODE)
    try:
        for name in only:
            patch, text, image, breaks = CODE[name]
            out = EXPORTS / name
            shutil.rmtree(out, ignore_errors=True)
            lines = original.replace("'PRÓBA: kod z APK'", f"'{text}'")
            lines = lines.replace("boolean = false", f"boolean = {str(breaks).lower()}")
            if image:
                shutil.copy(REPO / "proba-ota" / image, images / image)
                lines = lines.replace("| null = null", f"| null = require('./{image}')")
            content.write_text(lines, encoding="utf-8")
            print(f"{name}: eksport…", flush=True)
            run_expo(
                ["export", "--platform", "android", "--output-dir", str(out), "--clear"], patch
            )
            config = run_expo(["config", "--type", "public", "--json"], patch)
            (out / "expoClient.json").write_text(config, encoding="utf-8")
    finally:
        content.write_text(original, encoding="utf-8")
        for image in images.glob("*.png"):
            image.unlink()


class Maker:
    def __init__(self) -> None:
        shutil.rmtree(PACKAGES, ignore_errors=True)
        self.good = PACKAGES / "updates"
        self.keys = {
            name: serialization.load_pem_private_key((KEYS / f"{name}.key").read_bytes(), None)
            for name in ("ota", "obcy")
        }
        # Milliseconds and Z: the only form our server takes.
        self.now = datetime.datetime.now(datetime.UTC).replace(microsecond=0)

    def date(self, minutes: float) -> str:
        """Minutes after now. All are in the past once the trial begins, see KROKI.md."""
        moment = self.now + datetime.timedelta(minutes=minutes)
        return moment.strftime("%Y-%m-%dT%H:%M:%S.000Z")

    def asset(self, data: bytes, kind: str, extension: str | None) -> dict:
        digest = sha(data).hex()
        folder = self.good / CHANNEL / "assets"
        folder.mkdir(parents=True, exist_ok=True)
        (folder / digest).write_bytes(data)
        result = {
            "hash": base64.urlsafe_b64encode(sha(data)).decode().rstrip("="),
            "key": hashlib.md5(data, usedforsecurity=False).hexdigest(),
            "contentType": kind,
            "url": f"{HOST}/api/mobile-updates/{CHANNEL}/assets/{digest}/",
        }
        if extension:
            result["fileExtension"] = f".{extension}"
        return result

    def manifest(self, code: str, minutes: float, patch: int | None = None) -> dict:
        source = EXPORTS / code
        files = json.loads((source / "metadata.json").read_text(encoding="utf-8"))
        files = files["fileMetadata"]["android"]
        client = json.loads((source / "expoClient.json").read_text(encoding="utf-8"))
        if patch:
            client["extra"]["build"]["patch"] = patch
        return {
            "id": str(uuid.uuid4()),
            "createdAt": self.date(minutes),
            "runtimeVersion": VERSION,
            "launchAsset": self.asset(
                (source / files["bundle"]).read_bytes(), "application/javascript", None
            ),
            "assets": [
                self.asset(
                    (source / item["path"]).read_bytes(),
                    mimetypes.guess_type(f"x.{item['ext']}")[0] or "application/octet-stream",
                    item["ext"],
                )
                for item in files["assets"]
            ],
            "metadata": {},
            "extra": {"expoClient": client},
        }

    def back(self, minutes: float) -> dict:
        return {
            "type": "rollBackToEmbedded",
            "parameters": {"commitTime": self.date(minutes)},
            "extra": {"channel": CHANNEL, "runtimeVersion": VERSION},
        }

    def save(
        self, name, content, kind="manifest", key="ota", keyid="proba", good=False, **extra
    ) -> bytes:
        """`extra`: what the simple server sends otherwise than signed."""
        body = json.dumps(content, ensure_ascii=False).encode()
        folder = (
            self.good / CHANNEL / "android" / VERSION / name if good else PACKAGES / "zle" / name
        )
        folder.mkdir(parents=True)
        (folder / f"{kind}.json").write_bytes(extra.pop("sent", None) or body)
        if key:
            sig = self.keys[key].sign(body, padding.PKCS1v15(), hashes.SHA256())
            text = f'sig="{base64.b64encode(sig).decode()}", keyid="{keyid}", alg="rsa-v1_5-sha256"'
            (folder / "signature").write_text(text, encoding="ascii")
        if extra:
            (folder / "inaczej.json").write_text(json.dumps(extra), encoding="utf-8")
        return body


def built_at(apk: str) -> datetime.datetime:
    """The date the phone compares the packages with."""
    with zipfile.ZipFile(apk) as file:
        embedded = json.loads(file.read("assets/app.manifest"))
    return datetime.datetime.fromtimestamp(embedded["commitTime"] / 1000, datetime.UTC)


def sign() -> int:
    now = datetime.datetime.now(datetime.UTC)
    if len(sys.argv) > 2:
        wait = (built_at(sys.argv[2]) - now).total_seconds() / 60 + 31
        if wait > 0:
            print(f"APK jest zbyt świeży: spróbuj za {wait:.0f} min.")
            return 1
    else:
        print("Bez porównania z APK: te paczki nadają się tylko do prób bez telefonu.")
    make = Maker()
    # The order on the axis of time. -30 is newer than the APK, provided it was built earlier.
    r1 = make.manifest("r1", -30)
    r2 = make.manifest("r2", -20)
    broken = make.manifest("r3-psuje", -15)
    r4 = make.manifest("r4", -5)
    for name, content in (("r1", r1), ("r2", r2), ("r3-psuje", broken), ("r4", r4)):
        make.save(name, content, good=True)
    make.save("powrot", make.back(-10), kind="directive", good=True)

    # Each one differs in one thing from a fix the phone would take.
    fine = make.manifest("r4", -4, patch=40)

    def changed(change, number: int) -> dict:
        content = copy.deepcopy(fine)
        content["id"] = str(uuid.uuid4())
        content["extra"]["expoClient"]["extra"]["build"]["patch"] = number
        change(content)
        return content

    same = changed(lambda m: None, 41)
    make.save("brak-podpisu", same, key=None)
    make.save("obcy-klucz", same, key="obcy")
    make.save("inny-keyid", same, keyid="inny")
    other = json.dumps(same, ensure_ascii=False).replace("poprawka", "poprawkA").encode()
    other = other.replace(b'"patch": 41', b'"patch": 42')
    make.save("zmieniony-manifest", same, sent=other)
    # The signed text is right; the server gives other bytes as the main file.
    make.save("zmieniony-plik", same, podmien_plik=sha_hex_of(same["launchAsset"]))
    make.save("inna-wersja", changed(lambda m: m.update(runtimeVersion="99.0.0"), 43))
    channel = changed(
        lambda m: m["extra"]["expoClient"]["extra"]["build"].update(channel="wszyscy"), 44
    )
    make.save("inny-kanal", channel)
    old = changed(lambda m: m.update(createdAt=make.date(-25)), 45)
    make.save("starsza-data", old)
    make.save("starsza-data-z-filtrem", old, naglowki={"expo-manifest-filters": 'wersja="stara"'})
    make.save("nizszy-numer", changed(lambda m: m.update(createdAt=make.date(-3)), 1))
    make.save("powrot-stary", make.back(-28), kind="directive")
    # Asked for the first time the server shows r4, then something else.
    for second in ("obcy-klucz", "inny-kanal", "starsza-data", "nizszy-numer"):
        make.save(f"podmiana-{second}", fine, potem=second)
    print(f"Paczki są w {PACKAGES}, wersja {VERSION}. Najstarsza ma datę {make.date(-30)}.")
    return 0


def sha_hex_of(asset: dict) -> str:
    return asset["url"].rstrip("/").rsplit("/", 1)[1]


def check() -> int:
    """Our server and the bad packages, without a phone."""
    from serwer import ask_our_server

    wrong = 0
    good = PACKAGES / "updates" / CHANNEL / "android" / VERSION
    for folder in [*sorted(p for p in good.iterdir() if p.is_dir())]:
        (good / "current").write_text(folder.name, encoding="ascii")
        status = ask_our_server(f"/api/mobile-updates/{CHANNEL}/manifest/")[0]
        wrong += status != 200
        print(f"{'OK ' if status == 200 else 'ŹLE'} {folder.name}: {status}")
    # What our server cannot know: the phone has to refuse these.
    phone = {"starsza-data", "starsza-data-z-filtrem", "nizszy-numer", "powrot-stary", "inny-keyid"}
    phone |= {"zmieniony-plik"}
    for folder in sorted((PACKAGES / "zle").iterdir()):
        if folder.name.startswith("podmiana-"):
            continue
        shutil.copytree(folder, good / "zla")
        (good / "current").write_text("zla", encoding="ascii")
        status = ask_our_server(f"/api/mobile-updates/{CHANNEL}/manifest/")[0]
        shutil.rmtree(good / "zla")
        expected = 200 if folder.name in phone else 503
        wrong += status != expected
        note = "odmówić musi telefon" if expected == 200 else "odmawia nasz serwer"
        print(f"{'OK ' if status == expected else 'ŹLE'} {folder.name}: {status}, {note}")
    (good / "current").unlink()
    return 1 if wrong else 0


if __name__ == "__main__":
    commands = {"eksport": export, "podpisz": sign, "sprawdz": check}
    if len(sys.argv) < 2 or sys.argv[1] not in commands:
        print(__doc__)
        raise SystemExit(2)
    raise SystemExit(commands[sys.argv[1]]() or 0)
