import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import driving_apk_inputs as dai


class NormalizeEndpointTests(unittest.TestCase):
    def test_accepts_https_dns_origin_with_optional_port(self):
        self.assertEqual(
            dai.normalize_endpoint("x", "https://Box.tail1234.ts.net"),
            "https://box.tail1234.ts.net",
        )
        self.assertEqual(
            dai.normalize_endpoint("x", " https://a.example.com:8443/ "),
            "https://a.example.com:8443",
        )

    def test_rejects_non_https_and_local_targets(self):
        bad = [
            "http://a.example.com",
            "https://localhost",
            "https://localhost:8000",
            "https://127.0.0.1",
            "https://[::1]",
            "https://10.0.0.5",
            "https://100.64.0.1",
            "https://0.0.0.0",
            "https://printer.local",
            "https://app.localhost",
            "https://myserver",
            "https://a.internal",
            "ftp://a.example.com",
            "a.example.com",
            "",
            "   ",
            None,
        ]
        for value in bad:
            with self.subTest(value=value), self.assertRaises(dai.EndpointError):
                dai.normalize_endpoint("x", value)

    def test_rejects_credentials_paths_queries_and_bad_ports(self):
        bad = [
            "https://user:pw@a.example.com",
            "https://user@a.example.com",
            "https://a.example.com/api",
            "https://a.example.com?x=1",
            "https://a.example.com#f",
            "https://a.example.com:99999",
            "https://a.example.com:0",
            "https://a.exam ple.com",
        ]
        for value in bad:
            with self.subTest(value=value), self.assertRaises(dai.EndpointError):
                dai.normalize_endpoint("x", value)

    def test_error_messages_never_contain_the_value(self):
        secret = "https://user:topsecret@a.example.com/path"
        with self.assertRaises(dai.EndpointError) as ctx:
            dai.normalize_endpoint("API URL", secret)
        self.assertNotIn("topsecret", str(ctx.exception))
        self.assertNotIn("a.example.com", str(ctx.exception))


class MainTests(unittest.TestCase):
    def run_main(self, env):
        with tempfile.TemporaryDirectory() as tmp:
            gh_env = Path(tmp) / "env"
            gh_env.write_text("", encoding="utf-8")
            full = {"GITHUB_ENV": str(gh_env), **env}
            with patch.dict(os.environ, full, clear=True):
                code = dai.main()
            return code, gh_env.read_text(encoding="utf-8")

    def test_inputs_win_over_secrets_and_are_exported(self):
        code, out = self.run_main(
            {
                "INPUT_API_URL": "https://api.example.com",
                "SECRET_API_URL": "https://secret.example.com",
                "INPUT_TELEMETRY_URL": "",
                "SECRET_TELEMETRY_URL": "https://tel.example.com:8443",
            }
        )
        self.assertEqual(code, 0)
        self.assertIn("EXPO_PUBLIC_API_URL=https://api.example.com\n", out)
        self.assertIn("EXPO_PUBLIC_TELEMETRY_URL=https://tel.example.com:8443\n", out)

    def test_output_is_a_fixed_message_without_any_endpoint_part(self):
        import contextlib
        import io

        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code, _ = self.run_main(
                {
                    "INPUT_API_URL": "https://api.example.com",
                    "INPUT_TELEMETRY_URL": "https://tel.example.com:8443",
                }
            )
        self.assertEqual(code, 0)
        self.assertEqual(
            buf.getvalue(),
            "Endpoints accepted: both https, DNS-named, non-local (values not printed).\n",
        )

    def test_fail_closed_when_missing_or_local_and_nothing_exported(self):
        for env in (
            {},
            {"INPUT_API_URL": "https://api.example.com"},
            {
                "INPUT_API_URL": "https://api.example.com",
                "INPUT_TELEMETRY_URL": "http://localhost:8001",
            },
        ):
            with self.subTest(env=env):
                code, out = self.run_main(env)
                self.assertEqual(code, 1)
                self.assertEqual(out, "")


if __name__ == "__main__":
    unittest.main()
