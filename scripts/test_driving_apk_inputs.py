import contextlib
import io
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import driving_apk_inputs as dai

# Hosts the WHATWG parser (Node/Metro/runtime) normalises to loopback or other IPs.
AMBIGUOUS_HOSTS = [
    "https://127.2",
    "https://%31%32%37.0.0.2",
    "https://127.0.0.1",
    "https://2130706433",
    "https://0x7f.1",
    "https://0x7f.0.0.1",
    "https://017700000001",
    "https://1.2.3",
    "https://api.example.com%2e",
    "https://xn--80ak6aa92e.com",
    "https://exämple.com",
]


class NormalizeEndpointTests(unittest.TestCase):
    def test_accepts_only_the_canonical_origin(self):
        for good in ("https://box.tail1234.ts.net", "https://a.example.com:8443"):
            self.assertEqual(dai.normalize_endpoint("x", good), good)

    def test_rejects_every_non_canonical_form_without_revealing_it(self):
        # A form that normalization would rewrite makes the exported value differ from the
        # secret GitHub masks, so it could appear unmasked in the public log (B3).
        for bad in (
            "https://Box.tail1234.ts.net",
            "https://box.tail1234.ts.net.",
            "https://box.tail1234.ts.net.:8443",
            "https://box.tail1234.ts.net/",
            " https://a.example.com:8443/ ",
            "https://a.example.com\n",
            "https://A.EXAMPLE.COM",
        ):
            with self.subTest(bad=bad), self.assertRaises(dai.EndpointError) as ctx:
                dai.normalize_endpoint("x", bad)
            self.assertNotIn("example", str(ctx.exception).lower())
            self.assertNotIn("tail1234", str(ctx.exception))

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

    def test_rejects_ambiguous_hosts_that_clients_normalise_to_ip_addresses(self):
        for value in AMBIGUOUS_HOSTS:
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
        for secret in (
            "https://user:topsecret@a.example.com/path",
            "https://127.2",
            "https://%31%32%37.0.0.2",
        ):
            with self.subTest(secret=secret), self.assertRaises(dai.EndpointError) as ctx:
                dai.normalize_endpoint("API URL", secret)
            message = str(ctx.exception)
            for fragment in ("topsecret", "a.example", "127", "%31"):
                self.assertNotIn(fragment, message)


class MainTests(unittest.TestCase):
    def run_main(self, env):
        with tempfile.TemporaryDirectory() as tmp:
            gh_env = Path(tmp) / "env"
            gh_env.write_text("", encoding="utf-8")
            full = {"GITHUB_ENV": str(gh_env), **env}
            with patch.dict(os.environ, full, clear=True):
                code = dai.main()
            return code, gh_env.read_text(encoding="utf-8")

    def test_secrets_are_exported(self):
        code, out = self.run_main(
            {
                "ENDPOINT_API_ORIGIN": "https://api.example.com",
                "ENDPOINT_TELEMETRY_ORIGIN": "https://tel.example.com:8443",
            }
        )
        self.assertEqual(code, 0)
        self.assertIn("EXPO_PUBLIC_API_URL=https://api.example.com\n", out)
        self.assertIn("EXPO_PUBLIC_TELEMETRY_URL=https://tel.example.com:8443\n", out)

    def test_workflow_inputs_are_ignored_only_secrets_count(self):
        code, out = self.run_main(
            {
                "INPUT_API_URL": "https://api.example.com",
                "INPUT_TELEMETRY_URL": "https://tel.example.com",
            }
        )
        self.assertEqual(code, 1)
        self.assertEqual(out, "")

    def test_output_is_a_fixed_message_without_any_endpoint_part(self):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code, _ = self.run_main(
                {
                    "ENDPOINT_API_ORIGIN": "https://api.example.com",
                    "ENDPOINT_TELEMETRY_ORIGIN": "https://tel.example.com:8443",
                }
            )
        self.assertEqual(code, 0)
        self.assertEqual(
            buf.getvalue(),
            "Endpoints accepted: both https, DNS-named, non-local (values not printed).\n",
        )

    def test_fail_closed_when_a_secret_is_missing_or_unacceptable(self):
        cases = [
            {},
            {"ENDPOINT_API_ORIGIN": "https://api.example.com"},
            {"ENDPOINT_TELEMETRY_ORIGIN": "https://tel.example.com"},
            {"ENDPOINT_API_ORIGIN": "https://api.example.com", "ENDPOINT_TELEMETRY_ORIGIN": "  "},
            {
                "ENDPOINT_API_ORIGIN": "https://api.example.com",
                "ENDPOINT_TELEMETRY_ORIGIN": "http://localhost:8001",
            },
            {
                "ENDPOINT_API_ORIGIN": "https://127.2",
                "ENDPOINT_TELEMETRY_ORIGIN": "https://t.example.com",
            },
            {
                "ENDPOINT_API_ORIGIN": "https://a.example.com",
                "ENDPOINT_TELEMETRY_ORIGIN": "https://%31%32%37.0.0.2",
            },
        ]
        for env in cases:
            with self.subTest(env=sorted(env)):
                code, out = self.run_main(env)
                self.assertEqual(code, 1)
                self.assertEqual(out, "")


if __name__ == "__main__":
    unittest.main()
