import os
import shutil
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest import mock

import driving_apk_local as local
from driving_apk_verify import EXPECTED_SIGNER_SHA256

HAVE_OPENSSL = shutil.which("openssl") is not None
DEBUG_VERIFY = f"""Verifies
Verified using v1 scheme (JAR signing): true
Verified using v2 scheme (APK Signature Scheme v2): true
Verified using v3 scheme (APK Signature Scheme v3): true
Signer #1 certificate DN: CN=Android Debug, OU=Android, O=Unknown, L=Unknown, ST=Unknown, C=US
Signer #1 certificate SHA-256 digest: {EXPECTED_SIGNER_SHA256.lower()}
"""
LOCAL_FP = "AB" * 32
LOCAL_VERIFY = DEBUG_VERIFY.replace(
    "CN=Android Debug, OU=Android", "CN=4velo signing, OU=x"
).replace(EXPECTED_SIGNER_SHA256.lower(), LOCAL_FP.lower())


def programs_from_path_only(test: unittest.TestCase, main, args: list[str], step: str) -> None:
    """`step` of the tool, replaced here, looks for openssl; one lies in the current directory."""
    before = os.getcwd()
    with tempfile.TemporaryDirectory() as name:
        folder = Path(name).resolve()
        for place in ("here", "path"):
            (folder / place).mkdir()
            program = folder / place / ("openssl.exe" if os.name == "nt" else "openssl")
            program.write_bytes(b"")
            program.chmod(0o755)
        found = []
        with mock.patch.dict(os.environ, {"PATH": str(folder / "path")}):
            os.environ.pop("NoDefaultCurrentDirectoryInExePath", None)
            os.chdir(folder / "here")
            try:
                with mock.patch(step, side_effect=lambda *_: found.append(local.need("openssl"))):
                    test.assertEqual(main(args), 0)
            finally:
                os.chdir(before)
            test.assertEqual([Path(path).resolve().parent for path in found], [folder / "path"])
            test.assertEqual(os.environ.get("NoDefaultCurrentDirectoryInExePath"), "1")


class SignerChecksTests(unittest.TestCase):
    def test_debug_signature_is_detected_by_fingerprint_and_by_subject(self):
        self.assertTrue(local.is_debug_signer(local.parse_signer(DEBUG_VERIFY)))
        by_dn = {"sha256": "00" * 32, "dn": "CN=Android Debug"}
        self.assertTrue(local.is_debug_signer(by_dn))
        self.assertFalse(local.is_debug_signer(local.parse_signer(LOCAL_VERIFY)))

    def test_final_check_requires_the_local_certificate_and_no_debug_key(self):
        ok = local.parse_signer(LOCAL_VERIFY)
        self.assertEqual(local.check_final_signer(ok, LOCAL_FP), [])
        self.assertTrue(local.check_final_signer(local.parse_signer(DEBUG_VERIFY), LOCAL_FP))
        self.assertTrue(local.check_final_signer(ok, "CD" * 32))
        self.assertTrue(local.check_final_signer({**ok, "v2v3": ""}, LOCAL_FP))


class ApkHandlingTests(unittest.TestCase):
    def test_signature_entries_are_stripped_and_content_is_kept(self):
        with tempfile.TemporaryDirectory() as tmp:
            src, dst = Path(tmp) / "a.apk", Path(tmp) / "b.apk"
            with zipfile.ZipFile(src, "w") as z:
                z.writestr("AndroidManifest.xml", b"m")
                z.writestr("META-INF/CERT.RSA", b"x")
                z.writestr("META-INF/CERT.SF", b"x")
                z.writestr("META-INF/MANIFEST.MF", b"x")
                z.writestr("META-INF/services/keep.txt", b"k")
                z.writestr("assets/index.android.bundle", b"data")
            removed = local.strip_signatures(src, dst)
            with zipfile.ZipFile(dst) as z:
                names = set(z.namelist())
        self.assertEqual(len(removed), 3)
        self.assertEqual(
            names,
            {"AndroidManifest.xml", "META-INF/services/keep.txt", "assets/index.android.bundle"},
        )

    def test_programs_come_only_from_path(self):
        programs_from_path_only(self, local.main, ["init-keys"], "driving_apk_local.init_keys")

    def test_sign_refuses_malformed_expected_hash_before_touching_anything(self):
        with self.assertRaises(local.LocalError):
            local.sign(Path("x.cms"), "not-a-hash", Path("."), Path("."))


class PinnedToolsAndPathsTests(unittest.TestCase):
    def test_apksigner_37_layout_is_not_silently_accepted(self):
        fixture = Path(__file__).parent / "fixtures" / "driving_apk" / "apksigner37_print_certs.txt"
        self.assertEqual(local.parse_signer(fixture.read_text(encoding="utf-8")), {})
        self.assertTrue(local.check_final_signer({}, LOCAL_FP))

    def test_missing_pinned_build_tools_fail_before_any_work(self):
        with tempfile.TemporaryDirectory() as tmp:
            old = os.environ.get("ANDROID_HOME")
            os.environ["ANDROID_HOME"] = tmp
            try:
                with self.assertRaises(local.LocalError):
                    local.build_tool("apksigner")
            finally:
                if old is None:
                    os.environ.pop("ANDROID_HOME")
                else:
                    os.environ["ANDROID_HOME"] = old

    def test_keys_and_output_inside_the_repository_are_refused(self):
        for inside in (local.REPO_ROOT, local.REPO_ROOT / "scripts" / "x", Path(__file__).parent):
            with self.assertRaises(local.LocalError):
                local.refuse_inside_repo(inside, "--out")
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(local.refuse_inside_repo(Path(tmp), "--out"), Path(tmp).resolve())
        with self.assertRaises(local.LocalError):
            local.init_keys(local.REPO_ROOT / "keys-test")
        self.assertFalse((local.REPO_ROOT / "keys-test").exists())

    def test_check_endpoints_detects_missing_swapped_and_noncanonical(self):
        api, tel = "https://api.example.com", "https://tel.example.com:8443"

        def good(url):
            if url == f"{api}/api/users/tenants/public/":
                return 200, '[{"id": "x", "name": "City"}]'
            if url == f"{tel}/api/telemetry/health":
                return 200, "{}"
            return 404, ""

        self.assertEqual(local.check_endpoints(api, tel, good), [])
        # swapped values: the telemetry host does not answer /health/ as telemetry etc.
        self.assertTrue(local.check_endpoints(tel, api, good))
        self.assertTrue(local.check_endpoints(api, api, good))
        self.assertTrue(local.check_endpoints(api + "/", tel, good))
        self.assertTrue(local.check_endpoints(None, tel, good))
        self.assertTrue(local.check_endpoints(api, tel, lambda url: (0, "")))
        for message in local.check_endpoints(tel, api, good):
            self.assertNotIn("example", message)

    def test_check_endpoints_never_asks_for_health_which_serve_does_not_publish(self):
        seen = []

        def spy(url):
            seen.append(url)
            return 0, ""

        local.check_endpoints("https://api.example.com", "https://tel.example.com:8443", spy)
        self.assertTrue(seen)
        self.assertFalse([u for u in seen if u.endswith("/health/")])

    def test_backend_shape_is_strict(self):
        shape = local.looks_like_backend_tenants
        self.assertTrue(shape(200, "[]"))
        self.assertTrue(shape(200, '{"count": 0, "results": []}'))
        for status, body in (
            (404, '{"detail": "Not Found"}'),
            (200, "OK"),
            (200, '{"detail": "x"}'),
            (0, ""),
        ):
            self.assertFalse(shape(status, body))

    def test_role_paths_are_published_by_serve_and_not_forbidden(self):
        # home_lab needs `cryptography`, which this job lacks: read the constants from source.
        import ast

        tree = ast.parse((Path(__file__).parent / "home_lab.py").read_text(encoding="utf-8"))
        consts = {}
        for node in tree.body:
            target = node.target if isinstance(node, ast.AnnAssign) else None
            if target is None and isinstance(node, ast.Assign):
                target = node.targets[0]
            if isinstance(target, ast.Name) and target.id in (
                "SERVE_ROUTES",
                "SERVE_FORBIDDEN_PATHS",
            ):
                consts[target.id] = ast.literal_eval(node.value)
        routes, forbidden = consts["SERVE_ROUTES"], consts["SERVE_FORBIDDEN_PATHS"]
        self.assertIn(local.BACKEND_ROLE_PATH, routes[443][1])
        self.assertIn(local.TELEMETRY_ROLE_PATH, routes[8443][1])
        self.assertIn("/health/", forbidden)
        self.assertNotIn(local.BACKEND_ROLE_PATH, forbidden)
        self.assertNotIn(local.TELEMETRY_ROLE_PATH, forbidden)


@unittest.skipUnless(HAVE_OPENSSL, "openssl not installed")
class CryptoRoundTripTests(unittest.TestCase):
    def test_workflow_encryption_decrypts_locally_and_hash_mismatch_is_refused(self):
        import subprocess

        env = {**os.environ, "MSYS_NO_PATHCONV": "1"}
        with tempfile.TemporaryDirectory() as tmp:
            keys = Path(tmp) / "keys"
            # Smaller keys keep the test fast; init_keys itself uses RSA 4096.
            keys.mkdir(mode=0o700)
            subprocess.run(
                ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2",
                 "-subj", "/CN=t", "-keyout", str(keys / "decrypt-key.pem"),
                 "-out", str(keys / "decrypt-cert.pem")],
                check=True, capture_output=True, env=env,
            )  # fmt: skip
            plain = Path(tmp) / "plain.apk"
            with zipfile.ZipFile(plain, "w") as z:
                z.writestr("AndroidManifest.xml", b"m")
            enc = Path(tmp) / "plain.apk.cms"
            subprocess.run(
                ["openssl", "cms", "-encrypt", "-binary", "-aes-256-cbc", "-outform", "DER",
                 "-in", str(plain), "-out", str(enc), str(keys / "decrypt-cert.pem")],
                check=True, capture_output=True, env=env,
            )  # fmt: skip
            self.assertNotEqual(enc.read_bytes()[:2], b"PK")
            out = Path(tmp) / "out.apk"
            local.decrypt(enc, keys, out)
            self.assertEqual(local.sha256_file(out), local.sha256_file(plain))
            # Wrong key must fail closed.
            other = Path(tmp) / "other"
            other.mkdir()
            subprocess.run(
                ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2",
                 "-subj", "/CN=o", "-keyout", str(other / "decrypt-key.pem"),
                 "-out", str(other / "decrypt-cert.pem")],
                check=True, capture_output=True, env=env,
            )  # fmt: skip
            with self.assertRaises(local.LocalError):
                local.decrypt(enc, other, Path(tmp) / "x.apk")


if __name__ == "__main__":
    unittest.main()
