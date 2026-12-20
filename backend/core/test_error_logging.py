"""An unhandled error of a view leaves one redacted entry in the container log (#532)."""

import io
import logging
from unittest.mock import patch

from django.db import IntegrityError
from django.http import HttpResponse
from django.test import RequestFactory, SimpleTestCase, override_settings
from django.urls import path
from rest_framework.views import APIView

DATABASE_MESSAGE = (
    'null value in column "distance" violates not-null constraint\n'
    "DETAIL:  Failing row contains (7, row-canary, 0101000020E6).\n"
    "LINE 1: INSERT INTO rides VALUES ('line-canary')\n"
    "                                  ^"
)


def failing_view(request):
    raise RuntimeError("storage failed for email=rider@example.invalid lat=52.167123")


class FailingApiView(APIView):
    authentication_classes = ()
    permission_classes = ()

    def post(self, request):
        raise IntegrityError(DATABASE_MESSAGE)


urlpatterns = [
    path("fails/", failing_view),
    path("api-fails/", FailingApiView.as_view()),
    path("vouchers/redeem/<str:code>/", failing_view),
    path("works/", lambda request: HttpResponse("ok")),
]


def console_handlers():
    """Handlers that print what ``django.request`` logs, as in the container."""
    logger = logging.getLogger("django.request")
    while logger:
        yield from (h for h in logger.handlers if type(h) is logging.StreamHandler)
        logger = logger.parent if logger.propagate else None


@override_settings(
    ROOT_URLCONF=__name__, DEBUG=False, ADMINS=[], MIDDLEWARE=[], SECURE_SSL_REDIRECT=False
)
class ErrorLoggingTest(SimpleTestCase):
    def setUp(self):
        self.client.raise_request_exception = False
        self.output = io.StringIO()
        for handler in set(console_handlers()):
            stream = patch.object(handler, "stream", self.output)
            stream.start()
            self.addCleanup(stream.stop)

    def test_error_of_a_view_gives_one_entry_with_a_traceback(self):
        response = self.client.get("/fails/")

        self.assertEqual(response.status_code, 500)
        log = self.output.getvalue()
        self.assertEqual(log.count("ERROR django.request Internal Server Error: /fails/"), 1)
        self.assertEqual(log.count("Traceback (most recent call last)"), 1)
        self.assertIn("in failing_view", log)
        self.assertIn("RuntimeError: storage failed for", log)
        for canary in ("rider@example.invalid", "52.167123"):
            self.assertNotIn(canary, log)

    def test_request_content_is_not_logged(self):
        self.client.cookies["sessionid"] = "cookie-canary"
        self.client.post(
            "/api-fails/?token=query-canary",
            {"note": "body-canary"},
            content_type="application/json",
            headers={"Authorization": "Bearer header-canary", "X-Device": "header-canary"},
        )

        log = self.output.getvalue()
        self.assertIn("Internal Server Error: /api-fails/", log)
        self.assertNotIn("canary", log)

    def test_values_from_the_database_error_are_not_logged(self):
        self.client.post("/api-fails/")

        log = self.output.getvalue()
        self.assertIn('null value in column "distance" violates not-null constraint', log)
        self.assertNotIn("canary", log)
        self.assertNotIn("0101000020E6", log)

    def test_voucher_code_in_the_address_is_not_logged(self):
        self.client.get("/vouchers/redeem/code-canary/")

        log = self.output.getvalue()
        self.assertIn("Internal Server Error: /vouchers/redeem/", log)
        self.assertNotIn("code-canary", log)

    def test_answers_below_500_are_not_logged(self):
        self.client.get("/works/")
        self.client.get("/missing/")

        self.assertEqual(self.output.getvalue(), "")

    def test_debug_console_does_not_repeat_the_entry(self):
        with self.settings(DEBUG=True):
            logging.getLogger("django.request").error(
                "once", extra={"status_code": 500, "request": RequestFactory().get("/fails/")}
            )

        self.assertEqual(self.output.getvalue().count("once"), 1)
