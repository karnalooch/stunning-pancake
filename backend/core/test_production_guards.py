"""Tests for production guard helpers."""

from unittest.mock import patch

from django.test import SimpleTestCase

from core.production_guards import (
    assert_home_lab_hosts,
    parse_allowed_hosts,
    redirect_exempt_paths,
    warn_insecure_allowed_hosts,
)


class ParseAllowedHostsTests(SimpleTestCase):
    def test_splits_and_strips(self):
        self.assertEqual(parse_allowed_hosts(" a.com , b.com "), ["a.com", "b.com"])

    def test_empty_defaults_wildcard(self):
        self.assertEqual(parse_allowed_hosts(""), ["*"])
        self.assertEqual(parse_allowed_hosts(None), ["*"])


class HomeLabHostGuardTests(SimpleTestCase):
    def test_home_lab_refuses_wildcards(self):
        from django.core.exceptions import ImproperlyConfigured

        for hosts in (
            ["*"],
            ["127.0.0.1", "*"],
            ["127.0.0.1", ".example.test"],
            ["*.example.test"],
        ):
            with self.assertRaises(ImproperlyConfigured, msg=str(hosts)):
                assert_home_lab_hosts(hosts, "1")

    def test_home_lab_accepts_exact_hosts(self):
        assert_home_lab_hosts(["127.0.0.1", "lab.example.test", "backend"], "1")

    def test_production_and_dev_are_unchanged(self):
        # Without the home-lab flag even the historical wildcard default is not enforced here.
        for flag in (None, "", "0"):
            assert_home_lab_hosts(["*"], flag)
            assert_home_lab_hosts([".example.test"], flag)


class RedirectExemptPathsTests(SimpleTestCase):
    def test_default_exempts_nothing_so_production_is_unchanged(self):
        self.assertEqual(redirect_exempt_paths(None), [])
        self.assertEqual(redirect_exempt_paths(""), [])
        self.assertEqual(redirect_exempt_paths("0"), [])

    def test_opt_in_exempts_only_the_health_path(self):
        self.assertEqual(redirect_exempt_paths("1"), [r"^health/$"])

    def test_exemption_works_in_the_security_middleware(self):
        from django.core.exceptions import DisallowedHost
        from django.http import HttpResponse
        from django.middleware.security import SecurityMiddleware
        from django.test import RequestFactory, override_settings

        patterns = redirect_exempt_paths("1")
        with override_settings(
            DEBUG=False,
            SECURE_SSL_REDIRECT=True,
            SECURE_REDIRECT_EXEMPT=patterns,
            ALLOWED_HOSTS=["lab.example.test", "127.0.0.1"],
        ):
            middleware = SecurityMiddleware(lambda request: HttpResponse("OK"))
            factory = RequestFactory()
            # Loopback health probe over plain HTTP: served, not redirected.
            health = middleware(factory.get("/health/", HTTP_HOST="127.0.0.1"))
            self.assertEqual(health.status_code, 200)
            # Anything else over plain HTTP is still redirected to https.
            plain = middleware(factory.get("/api/auth/token/", HTTP_HOST="lab.example.test"))
            self.assertEqual(plain.status_code, 301)
            # Behind the TLS-terminating proxy (X-Forwarded-Proto=https): no redirect loop.
            proxied = middleware(
                factory.get(
                    "/api/auth/token/",
                    HTTP_HOST="lab.example.test",
                    HTTP_X_FORWARDED_PROTO="https",
                )
            )
            self.assertEqual(proxied.status_code, 200)
            # A host outside ALLOWED_HOSTS is rejected.
            with self.assertRaises(DisallowedHost):
                factory.get("/", HTTP_HOST="evil.example").get_host()


class WarnInsecureAllowedHostsTests(SimpleTestCase):
    @patch("core.production_guards.is_production_runtime", return_value=True)
    def test_warns_on_wildcard_in_prod(self, _prod):
        with self.assertWarns(UserWarning) as ctx:
            warn_insecure_allowed_hosts(["*"], debug=False)
        self.assertIn("ALLOWED_HOSTS", str(ctx.warning))

    @patch("core.production_guards.is_production_runtime", return_value=False)
    def test_silent_when_not_production(self, _prod):
        with patch("warnings.warn") as mock_warn:
            warn_insecure_allowed_hosts(["*"], debug=True)
            mock_warn.assert_not_called()
