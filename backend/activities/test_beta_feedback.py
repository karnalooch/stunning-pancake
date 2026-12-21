"""Feedback reports (#557): what is accepted, what leaves the server, what disappears.

GitHub is a stand-in here: no test reaches the network.
"""

import json
import re
import uuid
from datetime import UTC, datetime, timedelta
from importlib import import_module
from io import StringIO
from time import perf_counter
from unittest import mock

import requests
from django.apps import apps
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import call_command
from django.db import IntegrityError, connection, transaction
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from activities import feedback_github
from activities.beta_feedback import (
    BetaFeedback,
    FeedbackClient,
    FeedbackCopyToDelete,
    feedback_for_export,
    purge_closed_feedback,
)
from activities.feedback_diagnostics import FIELDS, clean_diagnostics
from activities.feedback_github import sync_feedback_github
from users.models import Tenant

User = get_user_model()
URL = "/api/activities/beta-feedback/"
REPO = "owner/private-reports"
KEY = "not_a_real_key_0000"


def good_diagnostics():
    return {
        "app_version": "0.3.13-dev",
        "build_number": 42,
        "patch_number": 3,
        "phone_model": "SM-A536B/DS",
        "android_version": "14",
        "location_permission": "always",
        "precise_location": True,
        "notifications_allowed": True,
        "battery_saving": False,
        "gps_accuracy_m": 4.6,
        "gps_age_s": 3,
        "network": "cellular",
        "upload_state": "waiting",
        "pending_points": 120,
        "recent_errors": [{"code": "API_ERROR", "at": timezone.now().isoformat()}],
    }


class FakeGitHub:
    """The few answers of GitHub that are used, with a memory."""

    def __init__(self):
        self.repo = {"full_name": REPO, "private": True, "visibility": "private"}
        self.issues = {}
        self.comments = {}
        self.calls = []
        self.fail = {}  # (method, path ending) -> a status, or an exception after the work is done
        self.before = {}  # (method, path ending) -> something that happens just before

    def __call__(self, method, url, *, headers, timeout, allow_redirects, json=None, params=None):
        assert headers["Authorization"] == f"Bearer {KEY}"
        assert timeout and allow_redirects is False
        path = url.removeprefix(f"https://api.github.com/repos/{REPO}")
        assert path != url
        self.calls.append((method, path, json))
        step = (method, path.rsplit("/", 1)[-1])
        if step in self.before:
            self.before.pop(step)()
        problem = self.fail.get(step)
        if isinstance(problem, int):
            return self._answer(problem, {"message": "secret answer"})
        answer = self._work(method, path, json, params)
        if problem:
            raise problem
        return answer

    @staticmethod
    def _answer(status, body=None):
        answer = mock.Mock(status_code=status, content=b"" if body is None else b"x")
        answer.json.return_value = body
        return answer

    def _work(self, method, path, body, params):
        parts = path.strip("/").split("/") if path else []
        if not parts:
            return self._answer(200, self.repo)
        if parts == ["issues"] and method == "GET":
            assert params["state"] == "all"
            return self._answer(200, list(self.issues.values()) if params["page"] == 1 else [])
        if parts == ["issues"]:
            number = len(self.issues) + 1
            self.issues[number] = {"number": number, "state": "open", **body}
            return self._answer(201, self.issues[number])
        if parts[1] == "comments":
            gone = self.comments.pop(int(parts[2]), None)
            return self._answer(204 if gone else 404)
        number = int(parts[1])
        if method == "PATCH":
            self.issues[number].update(body)
            return self._answer(200, self.issues[number])
        if method == "GET":
            return self._answer(200, [c for c in self.comments.values() if c["issue"] == number])
        key = 1000 + len(self.calls)
        self.comments[key] = {"id": key, "issue": number, **body}
        return self._answer(201, self.comments[key])

    def count(self, method, ending):
        return sum(1 for m, p, _ in self.calls if m == method and p.endswith(ending))

    @property
    def everything(self):
        return json.dumps([list(self.issues.values()), list(self.comments.values())])


@override_settings(SECURE_SSL_REDIRECT=False)
class FeedbackCase(TestCase):
    def setUp(self):
        cache.clear()
        self.tenant = Tenant.objects.create(name="Org")
        self.user = self.person("anna.rider", "anna.kowalska@example.invalid")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.github = FakeGitHub()
        patched = mock.patch.object(feedback_github.requests, "request", self.github)
        patched.start()
        self.addCleanup(patched.stop)

    def person(self, name, email, role="ATHLETE"):
        return User.objects.create_user(
            username=name, email=email, password="x", role=role, tenant=self.tenant
        )

    def send(self, **body):
        return self.client.post(URL, {"message": "Something is wrong", **body}, format="json")


class AcceptedReportTest(FeedbackCase):
    def test_the_old_way_of_sending_still_works(self):
        answer = self.send(category="BUG", severity=2, screen="Ride")
        self.assertEqual(answer.status_code, 201)
        self.assertEqual(answer.json()["status"], "received")
        row = BetaFeedback.objects.get(pk=answer.json()["id"])
        self.assertEqual((row.category, row.severity, row.screen), ("BUG", 2, "Ride"))
        self.assertEqual((row.diagnostics, row.github_status), ({}, ""))

    def test_wrong_fields_are_refused_and_nothing_is_stored(self):
        for body in (
            {"message": ""},
            {"message": "   "},
            {"message": None},
            {"message": ["a"]},
            {"message": "a" * 4001},
            {"message": "a\x00b"},
            {"category": "HACK"},
            {"category": None},
            {"severity": 0},
            {"severity": 6},
            {"severity": "high"},
            {"screen": "a" * 101},
            {"screen": {"a": 1}},
            {"report_id": "anna@example.invalid"},
        ):
            with self.subTest(body=str(body)[:60]):
                answer = self.send(**body)
                self.assertEqual(answer.status_code, 400)
                self.assertEqual(list(answer.json()["fields"]), list(body))
        self.assertEqual(self.client.post(URL, ["a"], format="json").status_code, 400)
        self.assertEqual(BetaFeedback.objects.count(), 0)

    def test_the_longest_message_is_kept_whole(self):
        answer = self.send(message="ż" * 4000)
        self.assertEqual(answer.status_code, 201)
        self.assertEqual(len(BetaFeedback.objects.get().message), 4000)

    def test_a_repeated_sending_makes_one_report(self):
        request_id = str(uuid.uuid4())
        first = self.send(report_id=request_id)
        again = self.send(report_id=request_id, message="other words")
        self.assertEqual((first.status_code, again.status_code), (201, 200))
        self.assertEqual(first.json()["id"], again.json()["id"])
        self.assertEqual((first.json()["report_id"], again.json()["report_id"]), (request_id,) * 2)
        self.assertEqual(BetaFeedback.objects.get().message, "Something is wrong")

        # The same id of another person is another report.
        self.client.force_authenticate(self.person("ben", "ben@example.invalid"))
        self.assertEqual(self.send(report_id=request_id).status_code, 201)

    def test_the_database_itself_refuses_a_second_report_with_the_same_id(self):
        request_id = uuid.uuid4()
        BetaFeedback.objects.create(user=self.user, message="a", report_id=request_id)
        with self.assertRaises(IntegrityError), transaction.atomic():
            BetaFeedback.objects.create(user=self.user, message="b", report_id=request_id)
        for _ in range(2):  # reports without an id do not collide
            BetaFeedback.objects.create(user=self.user, message="c")

    def test_five_reports_an_hour_for_one_person(self):
        request_id = str(uuid.uuid4())
        self.send(report_id=request_id)
        for _ in range(4):
            self.assertEqual(self.send().status_code, 201)
        refused = self.send()
        self.assertEqual(refused.status_code, 429)
        self.assertTrue(0 < int(refused["Retry-After"]) <= 3600)
        self.assertEqual(refused.json()["retry_after"], int(refused["Retry-After"]))
        # A repeated sending is not a new report, so the limit does not stop it.
        self.assertEqual(self.send(report_id=request_id).status_code, 200)

        other = self.person("ben", "ben@example.invalid")
        self.client.force_authenticate(other)
        self.assertEqual(self.send().status_code, 201)

        self.client.force_authenticate(self.user)
        BetaFeedback.objects.filter(user=self.user).update(
            created_at=timezone.now() - timedelta(minutes=61)
        )
        self.assertEqual(self.send().status_code, 201)

    def test_without_signing_in_nothing_is_accepted(self):
        self.send()
        listed, closed = URL + "list/", f"{URL}{BetaFeedback.objects.get().pk}/resolve/"
        self.client.force_authenticate(None)
        # The home lab publishes the whole prefix, so each address must refuse by itself.
        self.assertEqual(self.send().status_code, 401)
        self.assertEqual(self.client.get(listed).status_code, 401)
        self.assertEqual(self.client.post(closed).status_code, 401)
        self.assertEqual(BetaFeedback.objects.filter(resolved=False).count(), 1)


class DiagnosticsTest(FeedbackCase):
    def stored(self, diagnostics):
        answer = self.send(diagnostics=diagnostics)
        self.assertEqual(answer.status_code, 201)
        row = BetaFeedback.objects.get(pk=answer.json()["id"])
        BetaFeedback.objects.all().delete()
        return row.diagnostics, answer.json()["diagnostics_refused"]

    def test_every_allowed_field_is_kept(self):
        kept, refused = self.stored(good_diagnostics())
        self.assertEqual(set(kept), set(FIELDS))
        self.assertEqual(refused, [])
        self.assertEqual(kept["gps_accuracy_m"], 5)
        self.assertRegex(kept["recent_errors"][0]["at"], r"^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$")

    def test_position_mail_login_and_token_do_not_pass_as_fields(self):
        private = {
            "lat": 10.123456,
            "lon": 20.123456,
            "position": [10.123456, 20.123456],
            "route": "10.123456,20.123456",
            "gpx": "<gpx/>",
            "ride_id": 77,
            "ride_name": "Evening",
            "email": self.user.email,
            "username": self.user.username,
            "first_name": "Anna",
            "password": "hunter22",
            "token": "abc",
            "access_token": "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.c2lnbmF0dXJl",
            "server_url": "https://server.invalid",
            "device_id": "0123456789abcdef",
            "created_at": "2026-12-20T08:00:00Z",
            "logs": "line",
            "screenshot": "data:",
        }
        self.assertEqual(self.stored(private), ({}, []))
        self.assertEqual(self.stored({**private, "build_number": 7}), ({"build_number": 7}, []))

    def test_position_mail_login_and_token_do_not_pass_inside_allowed_fields(self):
        private = (
            "10.123456 20.123456",
            "10.1234/20.1234",
            self.user.email,
            "Phone " + self.user.username,
            "anna.kowalska",
            "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.c2lnbmF0dXJl",
            "Bearer abcdef",
            "0123456789abcdef0123",
            "https://server.invalid",
        )
        texts = [n for n in FIELDS if n not in ("recent_errors",)]
        for value in private:
            for name in texts:
                with self.subTest(name=name, value=value):
                    self.assertEqual(clean_diagnostics({name: value}, self.user), ({}, [name]))
            for item in (
                {"code": "API_ERROR", "at": value},
                {"code": "API_ERROR", "at": timezone.now().isoformat(), "detail": value},
            ):
                self.assertEqual(
                    clean_diagnostics({"recent_errors": [item]}, self.user), ({}, ["recent_errors"])
                )
            item = {"code": value, "at": timezone.now().isoformat()}
            self.assertEqual(
                clean_diagnostics({"recent_errors": [item]}, self.user), ({"recent_errors": []}, [])
            )

    def test_an_unknown_error_code_takes_only_itself_away(self):
        at = "2026-12-20T08:00:00Z"
        items = [{"code": code, "at": at} for code in ("API_ERROR", "NEW_IN_APP", "AUTH_x")]
        items.append({"code": "GPS_UPLOAD_FAILED", "at": at})
        with mock.patch.object(timezone, "now", return_value=datetime(2026, 12, 20, 9, tzinfo=UTC)):
            kept, refused = clean_diagnostics({"recent_errors": items}, self.user)
        self.assertEqual((kept["recent_errors"], refused), ([items[0], items[3]], []))

    def test_the_patch_is_left_out_when_there_is_none(self):
        self.assertEqual(
            self.stored({"patch_number": None, "build_number": 7})[0], {"build_number": 7}
        )
        for number in (1, 1_000_000):
            self.assertEqual(self.stored({"patch_number": number}), ({"patch_number": number}, []))

    def test_type_and_range(self):
        wrong = {
            "app_version": ["1.2", "1.2.3-anna", 1, "1.2.3\n"],
            "build_number": [0, True, "5", 2_100_000_001, 10**400, float("nan"), float("inf")],
            "patch_number": [0, -1, 1_000_001, 1.5, 2.0, True, "3"],
            "phone_model": [
                "server.invalid",
                "10.0.0.1",
                "Phone 1.0",
                "",
                "a" * 65,
                "Zażółć",
                "<b>",
                None.__class__,
                "a\nb",
            ],
            "android_version": ["4", "14.123", 14, "\u0661\u0664"],
            "location_permission": ["yes", True, ["always"], "undetermined"],
            "precise_location": [1, "true"],
            "gps_accuracy_m": [-1, 100_001],
            "gps_age_s": [-1, 31_536_001],
            "pending_points": [-1, 10_000_001, "1"],
            "recent_errors": [
                "API_ERROR",
                [{"code": "API_ERROR"}],
                [{"code": "API_ERROR", "at": "2026-13-40T00:00:00Z"}],
                [{"code": "API_ERROR", "at": timezone.now().replace(tzinfo=None).isoformat()}],
                [{"code": "API_ERROR", "at": (timezone.now() - timedelta(days=91)).isoformat()}],
                [{"code": "API_ERROR", "at": timezone.now().isoformat()}] * 11,
            ],
        }
        for name, values in wrong.items():
            for value in values:
                with self.subTest(name=name, value=str(value)[:50]):
                    self.assertEqual(clean_diagnostics({name: value}, self.user), ({}, [name]))

    def test_wrong_diagnostics_do_not_lose_the_report(self):
        for raw in ("text", [1], 5):
            self.assertEqual(self.stored(raw), ({}, ["diagnostics"]))
        self.assertEqual(self.stored(None), ({}, []))
        self.assertEqual(
            self.stored({"build_number": 5, "network": "5G"}),
            ({"build_number": 5}, ["network"]),
        )


class AdminPanelTest(FeedbackCase):
    def test_the_list_and_closing_work_as_before(self):
        self.send(diagnostics={"build_number": 9})
        report = BetaFeedback.objects.get()
        self.client.force_authenticate(self.person("boss", "b@example.invalid", "TENANT_ADMIN"))
        row = self.client.get(URL + "list/").json()[0]
        self.assertEqual(
            set(row),
            {
                "id", "username", "category", "message", "screen", "severity",
                "resolved", "admin_notes", "diagnostics", "created_at",
            },
        )  # fmt: skip
        self.assertEqual(row["diagnostics"], {"build_number": 9})

        done = self.client.post(f"{URL}{report.pk}/resolve/", {"admin_notes": "ok"}, format="json")
        self.assertEqual(done.json(), {"id": report.pk, "resolved": True})
        report.refresh_from_db()
        closed = report.resolved_at
        self.assertTrue(report.resolved and closed and report.admin_notes == "ok")
        self.client.post(f"{URL}{report.pk}/resolve/", {}, format="json")
        report.refresh_from_db()
        self.assertEqual((report.resolved_at, report.admin_notes), (closed, "ok"))

    def test_the_client_code_is_shown_to_nobody(self):
        sent = self.send()
        code = FeedbackClient.objects.get().code
        self.client.force_authenticate(self.person("boss", "b@example.invalid", "TENANT_ADMIN"))
        listed = self.client.get(URL + "list/")
        for text in (sent.content, listed.content, json.dumps(feedback_for_export(self.user))):
            self.assertNotIn(code, str(text))


@override_settings(
    FEEDBACK_GITHUB_ENABLED=True, FEEDBACK_GITHUB_REPO=REPO, FEEDBACK_GITHUB_TOKEN=KEY
)
class GitHubCase(FeedbackCase):
    def setUp(self):
        super().setUp()
        # The task runs at once and here, whatever the settings of the runner are: with
        # `manage.py test` it would go to a real queue.
        now = mock.patch.object(sync_feedback_github, "delay", lambda: sync_feedback_github())
        now.start()
        self.addCleanup(now.stop)

    def report(self, **body):
        with self.captureOnCommitCallbacks(execute=True):
            answer = self.send(**body)
        self.assertEqual(answer.status_code, 201)
        return BetaFeedback.objects.get(pk=answer.json()["id"])

    def later(self):
        BetaFeedback.objects.filter(github_status="PENDING").update(github_next_at=timezone.now())
        FeedbackCopyToDelete.objects.update(next_at=timezone.now())
        return sync_feedback_github()


class ForwardingTest(GitHubCase):
    def test_a_report_goes_out_once_and_without_the_person(self):
        row = self.report(
            message="It stopped", screen="Ride", category="BUG", diagnostics=good_diagnostics()
        )
        self.assertEqual(row.github_status, "SENT")
        self.assertEqual((len(self.github.issues), len(self.github.comments)), (1, 1))
        issue, comment = self.github.issues[1], self.github.comments[row.github_comment_id]["body"]
        # The issue stays after the words are deleted, so it must not have any of them.
        self.assertEqual(issue["title"], f"[BUG] [3] Zgłoszenie {row.github_ref}")
        self.assertEqual(issue["body"], feedback_github.ISSUE_BODY)
        for expected in ("It stopped", "Ride", "build_number: 42", "API_ERROR"):
            self.assertIn(expected, comment)
        self.assertIn(FeedbackClient.objects.get().code, comment)
        for private in (self.user.username, self.user.email, "Org", KEY):
            self.assertNotIn(private, self.github.everything)
        calls = len(self.github.calls)
        self.later()
        self.assertEqual(len(self.github.calls), calls)

    def test_nothing_goes_out_when_switched_off_or_not_configured(self):
        for off in (
            {"FEEDBACK_GITHUB_ENABLED": False},
            {"FEEDBACK_GITHUB_TOKEN": ""},
            {"FEEDBACK_GITHUB_REPO": ""},
            {"FEEDBACK_GITHUB_REPO": "owner/../other"},
        ):
            with self.subTest(off=off), self.settings(**off):
                self.report()
                self.later()
                self.assertEqual(self.github.calls, [])
            BetaFeedback.objects.all().delete()
        with self.settings(FEEDBACK_GITHUB_ENABLED=False):
            self.report()
        self.later()  # received while it was off: it does not go out later either
        self.assertEqual(self.github.calls, [])

    def test_it_is_off_by_default(self):
        with mock.patch.dict("os.environ") as env:
            for name in ("ENABLED", "REPO", "TOKEN"):
                env.pop(f"FEEDBACK_GITHUB_{name}", None)
            source = (import_module("core.settings").__file__,)
            with open(source[0], encoding="utf-8") as settings_file:
                lines = [x for x in settings_file if x.startswith("FEEDBACK_GITHUB_")]
            values = {}
            exec("import os\n" + "".join(lines), values)
        self.assertIs(values["FEEDBACK_GITHUB_ENABLED"], False)
        self.assertEqual(values["FEEDBACK_GITHUB_REPO"] + values["FEEDBACK_GITHUB_TOKEN"], "")

    def test_only_a_repository_confirmed_as_private_gets_anything(self):
        private = dict(self.github.repo)
        for answer in (
            {**private, "private": False},
            {**private, "private": "true"},
            {**private, "visibility": "public"},
            {**private, "visibility": "internal"},
            {"full_name": REPO},
            {**private, "full_name": "owner/other"},
            {},
            [],
        ):
            with self.subTest(answer=answer):
                self.github.repo = answer
                row = self.report()
                self.assertEqual((row.github_status, row.github_attempts), ("PENDING", 0))
            BetaFeedback.objects.all().delete()
        for status in (301, 401, 403, 404, 500):
            with self.subTest(status=status):
                self.github.fail = {("GET", ""): status}
                self.assertEqual(self.report().github_status, "PENDING")
            BetaFeedback.objects.all().delete()
        self.assertEqual({method for method, _, _ in self.github.calls}, {"GET"})

        self.github.fail, self.github.repo = {}, private
        self.report()
        self.assertEqual(len(self.github.comments), 1)

    def test_a_lost_answer_does_not_make_a_second_copy(self):
        for step, problem in (
            (("POST", "issues"), requests.ReadTimeout()),
            (("POST", "comments"), requests.ConnectionError()),
        ):
            with self.subTest(step=step):
                self.github.issues, self.github.comments = {}, {}
                self.github.fail = {step: problem}
                row = self.report()
                self.assertEqual(row.github_status, "PENDING")
                self.assertEqual(sync_feedback_github()["sent"], 0)  # not before its moment
                self.github.fail = {}
                self.later()
                row.refresh_from_db()
                self.assertEqual(row.github_status, "SENT")
                self.assertEqual((len(self.github.issues), len(self.github.comments)), (1, 1))

    def test_a_refused_sending_is_repeated_later_and_later(self):
        self.github.fail = {("POST", "issues"): 503}
        row = self.report()
        waits = []
        for _ in range(8):
            row.refresh_from_db()
            waits.append(row.github_next_at - timezone.now())
            self.later()
        self.assertLess(waits[0], timedelta(minutes=16))
        self.assertGreater(waits[1], waits[0])
        self.assertLessEqual(waits[-1], timedelta(hours=6))
        self.github.fail = {}
        self.later()
        self.assertEqual(len(self.github.comments), 1)

    def test_a_refused_report_is_given_up_and_the_server_keeps_it(self):
        for status in (400, 413, 422):
            with self.subTest(status=status):
                self.github.fail = {("POST", "comments"): status}
                row = self.report(message="refused words")
                for attempt in range(2, 6):
                    self.assertEqual(row.github_status, "PENDING")
                    with self.assertLogs("activities.feedback_github", "WARNING") as logs:
                        self.later()
                    row.refresh_from_db()
                    self.assertEqual(row.github_attempts, attempt)
                self.assertEqual((row.github_status, row.github_next_at), ("REFUSED", None))
                self.assertNotIn("refused words", "\n".join(logs.output))
                calls = len(self.github.calls)
                self.later()
                self.assertEqual(len(self.github.calls), calls)
                # What was made there before the refusal still goes away with the report.
                self.github.fail = {}
                with self.captureOnCommitCallbacks(execute=True):
                    row.delete()
                self.assertEqual(FeedbackCopyToDelete.objects.count(), 0)
                self.assertEqual(self.github.issues[row.github_issue]["state"], "closed")

    def test_a_problem_that_may_pass_is_never_given_up(self):
        for status in (401, 403, 404, 429, 500, 503):
            with self.subTest(status=status):
                self.github.fail = {("POST", "comments"): status}
                row = self.report()
                for _ in range(8):
                    self.later()
                self.github.fail = {}
                self.later()
                row.refresh_from_db()
                self.assertEqual(row.github_status, "SENT")
            BetaFeedback.objects.all().delete()

    def test_a_copy_never_outgrows_the_limit(self):
        for piece in ("\ufdfa", "`", "@", "a`", "\u2473", "\u33ff", "1\u00b0N ", "a"):
            with self.subTest(piece=piece):
                row = BetaFeedback(
                    user=self.user,
                    message=(piece * 4000)[:4000],
                    screen=(piece * 100)[:100],
                    diagnostics=good_diagnostics(),
                    github_ref="r" * 32,
                )
                body = feedback_github._comment(row)
                self.assertLessEqual(len(body), feedback_github.MAX_COMMENT)
                # Nothing after the message is lost, and every block is closed.
                self.assertIn("build_number: 42", body)
                self.assertEqual(len(re.findall(r"(?m)^`{3,}text$", body)), 3)
                self.assertEqual(len(re.findall(r"(?m)^`{3,}$", body)), 5 if piece == "`" else 3)
        self.assertNotIn("skrócono", body)  # the usual message is whole
        self.assertIn("a" * 4000, body)

    def test_a_long_message_is_shortened_after_the_private_is_hidden(self):
        hidden = feedback_github.harmless("\ufdfa" * 1200 + " 10.12345 20.54321", 20_000)
        self.assertLessEqual(len(hidden), 20_000)
        self.assertIn("[skrócono", hidden)
        self.assertNotRegex(hidden, r"\d")

    def test_two_workers_do_not_take_the_same_report(self):
        def other_worker():
            self.github.before[("POST", "issues")] = lambda: sync_feedback_github()

        other_worker()
        self.report()
        self.assertEqual((len(self.github.issues), len(self.github.comments)), (1, 1))

    def test_one_bad_report_does_not_hold_the_next_one(self):
        self.github.fail = {("POST", "issues"): 422}
        bad = self.report()
        self.github.fail = {}
        good = self.report()
        self.assertEqual(good.github_status, "SENT")
        bad.refresh_from_db()
        self.assertEqual(bad.github_status, "PENDING")

    def test_a_broker_that_is_away_does_not_lose_the_report(self):
        with mock.patch.object(sync_feedback_github, "delay", side_effect=OSError("redis://x")):
            row = self.report()
        self.assertEqual(row.github_status, "PENDING")

    def test_the_key_and_the_words_are_never_logged(self):
        self.github.fail = {("POST", "issues"): 500}
        with self.assertLogs("activities.feedback_github", "WARNING") as logs:
            self.report(message="my private words")
            self.github.fail = {
                ("GET", ""): requests.ConnectionError(f"Authorization: Bearer {KEY}")
            }
            self.later()
        text = "\n".join(logs.output)
        self.assertIn("POST answered 500", text)
        self.assertIn("ConnectionError", text)
        for secret in (KEY, "my private words", "secret answer", REPO):
            self.assertNotIn(secret, text)

    def test_a_key_of_a_wrong_format_is_never_used(self):
        for key in ("with-a-dash", "two words", "line\nbreak", "klucz_ż"):
            with self.subTest(key=key), self.settings(FEEDBACK_GITHUB_TOKEN=key):
                with self.assertLogs("activities.feedback_github", "WARNING") as logs:
                    self.assertEqual(self.report().github_status, "PENDING")
                self.assertNotIn(key, "\n".join(logs.output))
            BetaFeedback.objects.all().delete()
        self.assertEqual(self.github.calls, [])

    def test_an_unexpected_error_stops_neither_the_task_nor_the_other_step(self):
        self.github.fail = {("POST", "issues"): RuntimeError(f"{KEY} my private words")}
        with self.assertLogs("activities.feedback_github", "WARNING") as logs:
            row = self.report(message="my private words")
        self.assertEqual(row.github_status, "PENDING")
        self.assertIn("RuntimeError", logs.output[0])
        self.assertNotIn(KEY, logs.output[0])
        self.assertNotIn("private words", logs.output[0])
        self.assertIsNone(logs.records[0].exc_info)
        with mock.patch.object(feedback_github, "_delete_waiting", side_effect=ValueError(KEY)):
            self.github.fail = {}
            self.assertEqual(self.later(), {"deleted": 0, "sent": 1, "error": "ValueError"})

    def test_a_sending_begun_in_another_repository_waits_for_it(self):
        self.github.fail = {("POST", "comments"): 500}
        row = self.report()
        self.github.fail, calls = {}, len(self.github.calls)
        with self.settings(FEEDBACK_GITHUB_REPO="owner/new-place"):
            self.later()
        self.assertEqual(len(self.github.calls), calls)
        with self.settings(FEEDBACK_GITHUB_REPO=REPO):
            self.later()
        row.refresh_from_db()
        self.assertEqual((row.github_status, row.github_repo), ("SENT", REPO))

    def test_the_words_are_data(self):
        message = (
            "@owner look at #12, GH-13, owner/repo#14 and https://github.com/owner/repo/issues/1\n"
            "```\nFixes #15 ![x](https://example.invalid/a.png) <img src=x>\n````\n@team\u202e\x1b"
            "\nwrite to me: someone@example.invalid"
        )
        row = self.report(message=message, screen="@owner #7")
        body = self.github.comments[row.github_comment_id]["body"]
        for harmful in ("@owner", "@team", "#12", "#14", "#15", "#7", "GH-13", "github.com"):
            self.assertNotIn(harmful, body)
        for harmful in ("\u202e", "\x1b", "someone@", "example.invalid\n`"):
            self.assertNotIn(harmful, body)
        # The fence is longer than any run of backticks inside, so the text cannot leave it.
        self.assertIn("\n`````text\n", body)
        self.assertEqual(body.count("`````"), 2)
        self.assertEqual(BetaFeedback.objects.get().message, message.strip())


class RedactionTest(SimpleTestCase):
    """Made-up examples."""

    def test_a_position_is_hidden(self):
        for text in (
            "10.12345, 20.54321",
            "10,12345 20,54321",
            "10,123,20,543",
            "-10.123;-20.543",
            "10.12345\n20.54321",
            "lat 10.12345 and then, some words later, lon 20.54321",
            "lat: 10.12345 20.54321",
            '{"a": 10.12345, "b": 20.54321}',
            "https://maps.invalid/@10.12345,20.54321,15z",
            "https://maps.invalid/place/10.12345%2C20.54321",
            "https://maps.invalid/place/10.12345%2020.54321",
            "https://maps.invalid/data=!3d10.12345!4d20.54321",
            "https://maps.invalid/#map=15/10.12345/20.54321",
            "10.12\u200b345, 20.54\u2060321",
            "10\uff0e12345, 20\uff0e54321",
            "1\ufe0f0.12345, 2\u034f0.54321",
            "10°12'34\"N 20°54'32\"E",
            "10° 12′ 34.5″ N, 20° 54′ 32.1″ E",
            "10º12´34´´ 20º54´32´´",
            "10°12.345'N",
            "N 10° 12 E 20° 54",
            "10 stopni 12 minut 34 sekundy, 20 st. 54 min",
            "10.12° 20.54°",
            "10 deg 12 min",
        ):
            with self.subTest(text=text):
                hidden = feedback_github.harmless(text)
                self.assertIn("[REDACTED]", hidden)
                self.assertNotRegex(hidden, r"12|34|54|32")

    def test_a_password_and_a_key_are_hidden(self):
        for text in (
            "hasło: tajne",
            "Haslo=tajne",
            "HASŁO : moje tajne",
            "hasło:\ntajne",
            "hasło to tajne",
            "moje hasło to: tajne",
            "hasło do konta: tajne",
            "hasło - tajne",
            "hasło-tajne",
            "hasło tajne1",
            "hasło „tajne”",
            "has\u200bło: tajne",
            "z hasłem: tajne",
            "ghp_tajne123",
            "x ghp_tajne",
            "gh\u200bp_tajne",
            "github_pat_11AA_tajne",
            "password: tajne",
        ):
            with self.subTest(text=text):
                hidden = feedback_github.harmless(text)
                self.assertIn("[REDACTED]", hidden)
                self.assertNotIn("tajne", hidden)

    def test_the_usual_words_stay(self):
        for text in (
            "Dystans 12,345 km zamiast 12,5 km",
            "Było 21°C, a ekran obrócił się o 90° w lewo",
            "Hasło nie działa po aktualizacji",
            "Wersja 0.3.14, Android 8.1.0, 2026-12-20 08:15:30",
            "Zażółć gęślą jaźń",
        ):
            with self.subTest(text=text):
                self.assertIn(f"\n{text}\n", feedback_github.harmless(text))

    def test_long_texts_do_not_hold_the_worker(self):
        """The cost grows with the length: a text 8 times longer may not cost 24 times more.

        Two lengths on the same machine, so its speed does not matter. A cost that grows with
        the square of the length gives about 64 times.
        """

        def cost(text):
            started = perf_counter()
            feedback_github.harmless(text)
            return perf_counter() - started

        pieces = ("1", "1 ", "1.", "1°", "hasło ", "hasło - ", "ha", " ", "gh", "'", "\u2473")
        pieces += ("hasl", "a.", "-eyJ", "invalid input syntax for ", "parse error ", "hasło to ")
        texts = [("", piece, "") for piece in pieces] + [("", "1.", "@"), ("x@", "1.", "")]
        for head, piece, tail in texts:
            short, long = (head + (piece * size)[:size] + tail for size in (1_000, 8_000))
            # A millisecond at least: the shortest times are mostly noise.
            limit = 24 * max(min(cost(short) for _ in range(5)), 0.001)
            # One good run is enough; a slow one may be the machine.
            self.assertTrue(any(cost(long) < limit for _ in range(3)), (head, piece, tail))


class DeletingTest(GitHubCase):
    def delete_account(self):
        with self.captureOnCommitCallbacks(execute=True):
            self.user.delete()

    def test_the_account_takes_everything_with_it(self):
        self.report(message="my words")
        self.assertIn("my words", self.github.everything)
        self.delete_account()
        for model in (BetaFeedback, FeedbackClient, FeedbackCopyToDelete):
            self.assertEqual(model.objects.count(), 0)
        self.assertEqual(self.github.comments, {})
        self.assertEqual(self.github.issues[1]["state"], "closed")

    def test_the_copy_goes_also_when_the_sending_is_already_off(self):
        self.report()
        with self.settings(FEEDBACK_GITHUB_ENABLED=False):
            self.delete_account()
        self.assertEqual(self.github.comments, {})

    def test_every_comment_with_the_number_goes(self):
        row = self.report(message="my words")
        noted = self.github.comments[row.github_comment_id]
        quoted = "> " + noted["body"].replace("\n", "\n> ")
        for key, body in ((1, noted["body"]), (2, quoted), (3, "unrelated")):
            self.github.comments[key] = {"id": key, "issue": row.github_issue, "body": body}
        self.delete_account()
        self.assertEqual(list(self.github.comments), [3])
        self.assertEqual(FeedbackCopyToDelete.objects.count(), 0)

    def test_the_noted_comment_goes_even_when_the_others_cannot_be_listed(self):
        self.report()
        self.github.fail = {("GET", "comments"): 500}
        self.delete_account()
        self.assertEqual(self.github.comments, {})
        self.assertEqual(FeedbackCopyToDelete.objects.count(), 1)
        self.github.fail = {}
        self.later()
        self.assertEqual(FeedbackCopyToDelete.objects.count(), 0)

    def test_an_issue_that_is_gone_ends_the_deleting(self):
        self.report()
        self.github.fail = {("PATCH", "1"): 410, ("GET", "comments"): 410}
        self.delete_account()
        self.assertEqual(FeedbackCopyToDelete.objects.count(), 0)

    def test_issues_switched_off_do_not_look_like_deleted(self):
        self.report()
        self.github.repo["has_issues"] = False
        self.delete_account()
        self.assertEqual(FeedbackCopyToDelete.objects.count(), 1)

    def test_another_configured_repository_is_not_touched(self):
        self.report()
        calls = len(self.github.calls)
        with self.settings(FEEDBACK_GITHUB_REPO="owner/new-place"):
            with self.assertLogs("activities.feedback_github", "WARNING") as logs:
                self.delete_account()
                self.later()
        self.assertNotIn("owner", "\n".join(logs.output))
        self.assertEqual(len(self.github.calls), calls)
        self.assertEqual(FeedbackCopyToDelete.objects.get().github_repo, REPO)
        with self.settings(FEEDBACK_GITHUB_REPO=REPO.upper()):
            self.assertEqual(feedback_github._repository(), REPO)
        self.later()
        self.assertEqual(self.github.comments, {})
        self.assertEqual(FeedbackCopyToDelete.objects.count(), 0)

    def test_github_that_is_away_does_not_stop_deleting_the_account(self):
        self.report()
        self.github.fail = {("GET", ""): 404}
        self.delete_account()
        self.assertFalse(User.objects.filter(username="anna.rider").exists())
        copy = FeedbackCopyToDelete.objects.get()
        fields = {f.name for f in FeedbackCopyToDelete._meta.get_fields()}
        self.assertFalse(fields & {"user", "code", "client", "message"})
        self.assertEqual(len(self.github.comments), 1)
        self.github.fail = {}
        self.later()
        self.assertEqual(self.github.comments, {})
        self.assertFalse(FeedbackCopyToDelete.objects.filter(pk=copy.pk).exists())

    def test_an_unfinished_sending_is_found_and_deleted(self):
        self.github.fail = {("POST", "comments"): requests.ReadTimeout()}
        self.report()
        self.github.fail = {}
        self.delete_account()
        # The sender may still be at work: not touched before its time is over.
        self.assertEqual(len(self.github.comments), 1)
        self.assertEqual(sync_feedback_github()["deleted"], 0)
        self.later()
        self.assertEqual(self.github.comments, {})
        self.assertEqual(FeedbackCopyToDelete.objects.count(), 0)

    def test_an_account_deleted_during_the_sending_sends_no_words(self):
        self.github.before = {("POST", "issues"): self.delete_account}
        with self.captureOnCommitCallbacks(execute=True):
            self.send(message="my words")
        self.assertEqual(self.github.comments, {})
        self.later()
        self.assertEqual(self.github.issues[1]["state"], "closed")

    def test_closed_reports_are_kept_for_90_days(self):
        now = timezone.now()
        old, fresh, open_ = self.report(), self.report(), self.report()
        for row, days in ((old, 91), (fresh, 89)):
            BetaFeedback.objects.filter(pk=row.pk).update(
                resolved=True, resolved_at=now - timedelta(days=days)
            )
        BetaFeedback.objects.filter(pk=open_.pk).update(created_at=now - timedelta(days=400))
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(purge_closed_feedback(), 1)
        self.assertEqual(
            set(BetaFeedback.objects.values_list("pk", flat=True)), {fresh.pk, open_.pk}
        )
        self.assertEqual(len(self.github.comments), 2)


class RetentionAndMigrationTest(FeedbackCase):
    def test_the_daily_job_and_the_command_delete_old_closed_reports(self):
        from users.tasks import enforce_data_retention

        long_ago = timezone.now() - timedelta(days=91)
        for run in (
            enforce_data_retention,
            lambda: call_command("enforce_data_retention", stdout=StringIO()),
        ):
            BetaFeedback.objects.create(
                user=self.user, message="a", resolved=True, resolved_at=long_ago
            )
            run()
            self.assertEqual(BetaFeedback.objects.count(), 0)

    def test_the_sync_is_scheduled_and_known_to_the_worker(self):
        from core.celery import app

        entry = app.conf.beat_schedule["feedback-github-sync"]
        self.assertEqual(entry["task"], sync_feedback_github.name)
        self.assertIn(entry["task"], app.tasks)

    def test_reports_closed_before_the_migration_get_their_90_days(self):
        migration = import_module("activities.migrations.0038_feedback_reports")
        closed = BetaFeedback.objects.create(user=self.user, message="a", resolved=True)
        open_ = BetaFeedback.objects.create(user=self.user, message="b")
        migration.start_retention_of_closed(apps, mock.Mock(connection=connection))
        closed.refresh_from_db()
        open_.refresh_from_db()
        self.assertIsNotNone(closed.resolved_at)
        self.assertIsNone(open_.resolved_at)
        self.assertEqual(purge_closed_feedback(), 0)

    def test_an_older_server_can_still_write_to_the_new_table(self):
        with connection.cursor() as cursor:
            cursor.execute(
                "INSERT INTO beta_feedback (user_id, category, message, screen, severity,"
                " resolved, admin_notes, created_at)"
                " VALUES (%s, 'BUG', 'old server', '', 3, %s, '', %s)",
                [self.user.pk, False, timezone.now()],
            )
        row = BetaFeedback.objects.get(message="old server")
        self.assertEqual((row.diagnostics, row.github_status, row.github_attempts), ({}, "", 0))
