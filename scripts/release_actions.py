"""GitHub on the online account. No credentials in the transfer envelope."""

import base64
import hashlib
import io
import json
import re
import subprocess
import zipfile
from dataclasses import dataclass
from pathlib import Path

REPO = "karnalooch/stunning-pancake"
GH = Path(r"C:\Program Files\GitHub CLI\gh.exe")
LIMIT = 400_000_000
# Seconds. An artifact of the size of LIMIT in 30 minutes needs about 1,8 Mbit/s.
CALL_TIMEOUT, DOWNLOAD_TIMEOUT = 180, 1800
WORKFLOWS = {
    "APK": (459754401, "driving-apk", "4velo-ADAM-TEST-ONLY", "apk"),
    "OTA": (465800144, "mobile-update", "4velo-mobile-update", "zip"),
}


class Stop(ValueError):
    pass


def require(ok, message="Nie zgadza się pochodzenie lub zawartość paczki."):
    if not ok:
        raise Stop(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def api(path, body=None, binary=False):
    cmd = [GH, "api", "--hostname", "github.com", f"repos/{REPO}/{path}"]
    if body:
        cmd += ["--method", "POST", "--input", "-"]
    try:
        result = subprocess.run(
            cmd,
            cwd=GH.parent,
            capture_output=True,
            timeout=DOWNLOAD_TIMEOUT if binary else CALL_TIMEOUT,
            creationflags=0x08000000,
            input=json.dumps(body).encode() if body else b"",
        )
    except subprocess.TimeoutExpired:
        raise Stop("GitHub nie odpowiedział w wyznaczonym czasie. Spróbuj ponownie.") from None
    require(
        result.returncode == 0,
        "GitHub nie odpowiedział poprawnie. Sprawdź dostęp i numer przebiegu.",
    )
    if binary:
        return result.stdout
    return json.loads(result.stdout) if result.stdout else None


@dataclass(frozen=True)
class Build:
    kind: str
    sha: str
    version: str
    number: int | None

    def __post_init__(self):
        require(self.kind in WORKFLOWS and re.fullmatch("[a-f0-9]{40}", self.sha))
        require(re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", self.version))
        if self.kind == "OTA" or self.number is not None:
            require(type(self.number) is int and 0 < self.number < 2**31)

    @property
    def filename(self):
        _, _, prefix, suffix = WORKFLOWS[self.kind]
        return f"{prefix}-{self.sha[:12]}.{suffix}.cms"


def approved(kind, number):
    sha = api("commits/main")["sha"]
    require(re.fullmatch("[a-f0-9]{40}", sha))
    version = json.loads(base64.b64decode(api(f"contents/version.json?ref={sha}")["content"]))[
        "version"
    ]
    return Build(kind, sha, version, number)


def dispatch(build):
    inputs = {"expected_sha": build.sha}
    if build.kind == "OTA":
        inputs["number"] = str(build.number)
    workflow = WORKFLOWS[build.kind][0]
    api(f"actions/workflows/{workflow}/dispatches", {"ref": "main", "inputs": inputs})


def download(build, run_id):
    require(re.fullmatch("[1-9][0-9]{0,18}", run_id), "Podaj numer przebiegu z GitHub Actions.")
    workflow, name, prefix, _ = WORKFLOWS[build.kind]
    path = f"actions/runs/{run_id}"
    run = api(path)
    require(
        run["repository"]["full_name"] == run["head_repository"]["full_name"] == REPO
        and run["workflow_id"] == workflow
        and run["path"] == f".github/workflows/{name}.yml"
        and run["event"] == "workflow_dispatch"
        and run["head_branch"] == "main"
        and run["head_sha"] == build.sha
        and str(run["id"]) == run_id
        and run["status"] == "completed"
        and run["conclusion"] == "success",
        "Wymagany udany przebieg właściwego workflow dla zatwierdzonego main.",
    )
    items = api(path + "/artifacts")
    require(items["total_count"] == 1)
    (item,) = items["artifacts"]
    require(
        item["name"] == f"{prefix}-ENCRYPTED-{build.sha}"
        and not item["expired"]
        and item["workflow_run"]["id"] == run["id"]
        and item["workflow_run"]["head_sha"] == build.sha
        and 0 < item["size_in_bytes"] <= LIMIT
        and type(item["id"]) is int
    )
    raw = api(f"actions/artifacts/{item['id']}/zip", binary=True)
    require(len(raw) <= LIMIT and item["digest"] == "sha256:" + digest(raw))
    if build.kind == "APK":
        build = Build(build.kind, build.sha, build.version, run["run_number"])
    unpack(raw, build, run_id)
    return raw


def unpack(raw, build, run_id):
    """Fixed names, bounded reads, never extract paths from a public artifact."""
    require(len(raw) <= LIMIT)
    name = build.filename
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        require(sorted(archive.namelist()) == sorted(["manifest.json", "SHA256SUMS", name]))
        for entry in archive.infolist():
            require(
                entry.orig_filename == entry.filename
                and not entry.flag_bits & 1
                and entry.file_size <= (LIMIT if entry.filename == name else 8192)
                and (entry.external_attr >> 28) in (0, 8)
            )
        meta = json.loads(archive.read("manifest.json"))
        cms = archive.read(name)
        require(archive.read("SHA256SUMS") == f"{digest(cms)}  {name}\n".encode())
    apk = build.kind == "APK"
    number = meta["versionCode" if apk else "number"]
    require(
        type(number) is int
        and number > 0
        and (build.number is None or number == build.number)
        and meta["sourceSha"] == build.sha
        and meta["workflowRunId"] == run_id
        and meta["versionName"] == build.version
        and meta["file"] == name
        and meta["encryptedFileSha256"] == digest(cms)
    )
    plain = meta["plainApkSha256" if apk else "plainPackageSha256"]
    require(re.fullmatch("[a-f0-9]{64}", plain))
    return cms, plain, number, meta["transportCertSha256"].replace(":", "").lower()


def publish(export, channel, verified, detached, confirmed):
    require(channel is not None, "Wysyłka wyłączona. Brak zatwierdzonego kanału.")
    require(verified and detached and confirmed, "Brak weryfikacji, odłączenia klucza lub zgody.")
    channel(export)
