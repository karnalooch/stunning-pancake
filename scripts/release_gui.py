"""Podpisz wydanie 4VELO. Windows desktop entry point."""

import ctypes
import os
import re
import secrets
import subprocess
import sys
import tempfile
import tkinter as tk
from pathlib import Path
from tkinter import messagebox, simpledialog, ttk

import release_actions as online
import release_demo
import release_offline as offline
from release_actions import Stop, digest, require

PUBLIC = Path(r"C:\Users\Public\Documents")
TRIAL = PUBLIC / "4velo-ota"
INBOX = PUBLIC / "4velo-wydania"
LOCAL = Path.home() / "4VELO-OTA"
PS = Path(r"C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe")
CHECK = r"""
$ErrorActionPreference = 'Stop'
$nics = [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()
if (-not $nics) {exit 1}
$up = $nics | Where-Object { $_.get_OperationalStatus() -eq 'Up' -and $_.get_NetworkInterfaceType() -notin 'Loopback','Tunnel' }
if ($up) {exit 11}
if (Get-Process | Where-Object ProcessName -Match 'orca|claude|codex|vmmem|node|teamviewer|anydesk|rustdesk|cowork|runner|hqserver|python|^gh$') {exit 12}
if (Get-Service | Where-Object {$_.Name -match 'TeamViewer|AnyDesk|RustDesk|CodexSandbox|CoworkVM|actions\.runner' -and $_.Status -ne 'Stopped'}) {exit 13}
exit 0
"""


def signing_account():
    name = ctypes.create_unicode_buffer(257)
    size = ctypes.c_ulong(257)
    require(ctypes.windll.advapi32.GetUserNameW(name, ctypes.byref(size)), "Nie rozpoznano konta.")
    return name.value.lower() == "podpis"


def removable():
    drives = ctypes.windll.kernel32.GetLogicalDrives()
    require(drives, "Nie udało się sprawdzić dysków.")
    roots = [chr(65 + n) + ":\\" for n in range(26) if drives & (1 << n)]
    return [Path(p) for p in roots if ctypes.windll.kernel32.GetDriveTypeW(p) == 2]


def guard():
    require(signing_account(), "Zaloguj się na konto podpis.")
    require(
        not any(k in os.environ for k in ("GITHUB_TOKEN", "GH_TOKEN", "GH_ENTERPRISE_TOKEN"))
        and not (Path(os.environ["APPDATA"]) / "GitHub CLI" / "hosts.yml").exists(),
        "Konto podpis musi być bez konfiguracji i tokenów GitHub.",
    )
    status = subprocess.run(
        [PS, "-NoProfile", "-NonInteractive", "-Command", CHECK],
        capture_output=True,
        cwd=PS.parent,
        timeout=30,
        creationflags=0x08000000,
    ).returncode
    require(
        status == 0,
        {
            11: "Odłącz kabel i włącz tryb samolotowy.",
            12: "Zamknij agentów, WSL i zdalne pulpity.",
            13: "Nadal działa usługa zdalnego dostępu lub agenta.",
        }.get(status, "Nie można potwierdzić izolacji komputera."),
    )


def medium(kind):
    guard()
    volumes = removable()
    require(len(volumes) == 1, "Podłącz dokładnie jeden nośnik wymienny.")
    folder = volumes[0] / ("4VELO-OTA" if kind == "OTA" else "4VELO-APK")
    key = folder / ("ota-key.pem" if kind == "OTA" else "signing-key.pem")
    require(
        not folder.is_junction()
        and not folder.is_symlink()
        and not key.is_symlink()
        and key.is_file(),
        f"Nie znaleziono klucza {kind} na nośniku.",
    )
    return folder


def ask(prompt, secret=False):
    value = simpledialog.askstring("Podpisz wydanie 4VELO", prompt, show="•" if secret else "")
    require(value, "Anulowano.")
    return value


def confirm(prompt):
    require(messagebox.askyesno("Potwierdzenie", prompt, default="no"), "Anulowano.")


def password(folder, kind, prompt):
    value = ask(prompt, True)
    require(medium(kind) == folder, "Zmieniono nośnik.")
    return value


def preview(build, run):
    """Never the SHA-256: the person brings it from the phone before the program shows it."""
    return (
        f"{build.kind}   •   {build.version}   •   nr {build.number}   •   przebieg {run}\n"
        f"main   {build.sha}"
    )


def typed(prompt, expected, refusal):
    """A SHA-256 written by hand; spaces, colons and case do not count."""
    value = re.sub(r"[\s:]", "", ask(prompt)).lower()
    require(value == expected, refusal)
    return value


def first_use(fingerprint):
    typed(
        "Nie ma rejestru podpisów OTA. Zakłada się go tylko przy PIERWSZYM podpisie tego klucza.\n"
        "Jeśli tym kluczem coś już podpisano, anuluj i przywróć kopię rejestru.\n"
        "Aby założyć rejestr, przepisz z kartki cały odcisk SHA-256 certyfikatu OTA.",
        fingerprint,
        "Odcisk z kartki się nie zgadza. Rejestru nie założono.",
    )
    return True


def run_trial(report):
    guard()
    require(not (LOCAL / "ota-rejestr.jsonl").exists(), "Istnieje rejestr. Przerwij próbę.")
    with tempfile.TemporaryDirectory() as name:
        work = Path(name)
        for file, sha in offline.TRIAL.items():
            src = TRIAL / file
            require(src.stat().st_size < 1_000_000, "Niewłaściwe pliki próbne.")
            data = src.read_bytes()
            require(digest(data) == sha, f"Zmieniono plik próby {file}.")
            (work / file).write_bytes(data)
        cert = LOCAL / "ota-cert.pem"
        fp = offline.fingerprint(offline.certificate(cert))
        confirm("Próba OTA 0.0.1 • proba • nr 1\nPrzygotuj kartkę i telefon.")
        typed(
            "Przepisz z telefonu SHA-256 pliku paczka.zip.",
            offline.TRIAL["paczka.zip"],
            "Niezgodna suma z telefonu.",
        )
        typed("Przepisz z kartki odcisk SHA-256 klucza próbnego.", fp, "Niezgodny odcisk z kartki.")
        confirm("Suma i odcisk zgodne.\nPodłącz wyłącznie próbny nośnik 4VELO-OTA.")
        folder = medium("OTA")
        offline.trial(
            work,
            folder / "ota-key.pem",
            cert,
            offline.TRIAL,
            lambda _: secrets.token_hex(32),
            lambda _: password(folder, "OTA", "F6 • Hasło próbnego klucza OTA"),
            report,
        )
    report("PRÓBA UDANA • pliki tymczasowe usunięte. Wyjmij nośnik.")


def sign(report):
    guard()
    files = list(INBOX.glob("4velo-*.zip"))
    require(len(files) == 1, "W folderze 4velo-wydania musi być jedna paczka.")
    (file,) = files
    match = re.fullmatch(
        r"4velo-(APK|OTA)-([0-9.]+)-([0-9]+)-([a-f0-9]{40})-([0-9]+)\.zip", file.name
    )
    require(match and file.stat().st_size <= online.LIMIT and not file.is_symlink())
    kind, version, number, sha, run = match.groups()
    build = online.Build(kind, sha, version, int(number))
    raw = file.read_bytes()
    _, plain, _, _ = online.unpack(raw, build, run)
    text = preview(build, run)
    report(text)
    confirm(text + "\nCzy na telefonie widzisz zgodne SHA main, wersję, numer i zielone CI?")
    expected = typed(
        "Przepisz SHA-256 odszyfrowanej paczki z podsumowania Actions.",
        plain,
        "Niezgodna suma z telefonu.",
    )
    report(f"SHA-256 zgodne z telefonem   {plain}")
    confirm("Suma zgodna.\nPodłącz właściwy nośnik.")
    folder = medium(kind)
    final = offline.release(
        raw,
        build,
        run,
        expected,
        LOCAL,
        folder,
        lambda _: password(folder, kind, f"Hasło klucza {kind}"),
        Path.home() / "Wynik-4VELO",
        first_use,
        report,
    )
    report(f"PODPIS SPRAWDZONY • wyjmij nośnik.\nEksport lokalny   {final}")


def connected():
    require(not signing_account() and not removable(), "Wyjmij nośniki i użyj konta online.")


def github(kind, fetch, report):
    connected()
    number = int(ask("Numer poprawki OTA")) if kind == "OTA" else None
    build = online.approved(kind, number)
    text = f"{kind}   •   {build.version}\n{online.REPO}\nmain   {build.sha}"
    report(text)
    if not fetch:
        confirm(
            text
            + "\nUruchomić ręczną budowę tej rewizji?"
            + ("\nBrak zgodnego APK z OTA zatrzyma budowę." if kind == "OTA" else "")
        )
        connected()
        online.dispatch(build)
        report("Zlecono budowę. Po sukcesie wybierz Pobierz i podaj numer z adresu Actions /runs/.")
        return
    run = ask("Numer z adresu GitHub Actions /runs/…")
    connected()
    report("Pobieranie może potrwać do 30 minut; okno w tym czasie nie odpowiada.")
    raw = online.download(build, run)
    _, _, number, _ = online.unpack(raw, build, run)
    INBOX.mkdir(exist_ok=True)
    file = INBOX / f"4velo-{kind}-{build.version}-{number}-{build.sha}-{run}.zip"
    with file.open("xb") as target:
        target.write(raw)
    report(
        f"Sprawdzono przebieg {run} • nr {number}\n{file}\n"
        "SHA-256 paczki zapisz w telefonie z podsumowania przebiegu w Actions."
    )


def main():
    root = tk.Tk()
    root.title("Podpisz wydanie 4VELO")
    root.resizable(False, False)
    panel = ttk.Frame(root, padding=22)
    panel.pack()
    ttk.Label(panel, text="4VELO   /   Podpisz wydanie", font=("Segoe UI", 18, "bold")).pack(
        anchor="w"
    )
    offline_mode = signing_account()
    title = (
        "Konto podpis   •   Odłącz sieć. Podłącz klucz dopiero na prośbę programu."
        if offline_mode
        else "Konto online   •   GitHub Actions   •   Najpierw odłącz wszystkie nośniki."
    )
    ttk.Label(panel, text=title).pack(anchor="w", pady=10)
    buttons = ttk.Frame(panel)
    buttons.pack(anchor="w")
    log = tk.Text(
        panel,
        width=88,
        height=14,
        padx=14,
        pady=14,
        wrap="char",
        background="#102739",
        foreground="#ecfff9",
        font=("Consolas", 10),
        state="disabled",
    )
    log.pack(pady=12)
    ttk.Label(panel, text="Tylko eksport lokalny. Wysyłka wyłączona do zatwierdzenia kanału.").pack(
        anchor="w"
    )

    def report(line):
        log.configure(state="normal")
        log.insert("end", line + "\n")
        log.see("end")
        log.configure(state="disabled")
        root.update_idletasks()

    def execute(action):
        try:
            action(report)
        except Stop as error:
            report("STOP • " + str(error))
        except FileExistsError:
            report("STOP • Plik już istnieje. Niczego nie nadpisano.")
        except FileNotFoundError:
            report("STOP • Brak pliku lub narzędzia. Sprawdź instrukcję.")
        except offline.ota.Refused as error:
            report(
                "STOP • "
                + (
                    "Złe hasło lub uszkodzony klucz."
                    if "wrong password" in str(error)
                    else "Odmowa podpisu. Sprawdź APK, certyfikat, klucz i rejestr."
                )
            )
        except Exception:
            report("STOP • Błąd danych lub narzędzia. Sprawdź pliki, uprawnienia i instrukcję.")
        finally:
            if offline_mode:
                report("Wyjmij klucz przed ponownym włączeniem sieci.")

    def button(label, action):
        ttk.Button(buttons, text=label, command=lambda: execute(action)).pack(side="left", padx=3)

    button("Demo bez nośnika", release_demo.demo)
    if offline_mode:
        button("Próba OTA • F4–F11", run_trial)
        button("Sprawdź i podpisz wydanie", sign)
    else:
        for kind in ("OTA", "APK"):
            button("Zbuduj " + kind, lambda report, k=kind: github(k, False, report))
            button("Pobierz " + kind, lambda report, k=kind: github(k, True, report))
    report(
        "Próba i podpis są dostępne wyłącznie na koncie podpis.\n"
        "Program nie zatrzymuje usług i nie zmienia ustawień sieci."
    )
    root.mainloop()


def self_test():
    """Run by the build on the finished EXE: window toolkit, demo and the bundled Android tools."""
    window = tk.Tk()
    window.withdraw()
    window.destroy()
    release_demo.demo(lambda _: None)
    release_demo.android_tools()


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        try:
            self_test()
        except Exception:
            sys.exit(1)
    else:
        main()
