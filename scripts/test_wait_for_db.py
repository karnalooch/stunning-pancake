"""The home lab wait for the database, without a server."""
import contextlib
import io
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))


class OperationalError(Exception):
    pass


with patch.dict(sys.modules, {"psycopg2": types.SimpleNamespace(OperationalError=OperationalError, connect=None)}):
    import database_url
    import wait_for_db


class Connection:
    def close(self):
        pass


class WaitTests(unittest.TestCase):
    def wait(self, failures, message, server="db:5432"):
        clock, pauses, calls = [0.0], [], []

        def connect(dsn, connect_timeout):
            calls.append(dsn)
            if len(calls) <= failures:
                raise OperationalError(message)
            return Connection()

        def sleep(seconds):
            pauses.append(seconds)
            clock[0] += seconds

        self.out, self.err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(self.out), contextlib.redirect_stderr(self.err):
            waited = wait_for_db.wait(
                "dsn", connect=connect, sleep=sleep, clock=lambda: clock[0], server=server
            )
        return waited, pauses

    def test_waits_longer_than_twenty_minutes_without_spinning(self):
        waited, pauses = self.wait(100, "FATAL:  the database system is in recovery mode")
        self.assertGreater(waited, 20 * 60)
        self.assertEqual(max(pauses), wait_for_db.MAX_DELAY)
        self.assertGreaterEqual(min(pauses), 1)

    def test_answering_database_costs_no_pause(self):
        self.assertEqual(self.wait(0, ""), (0.0, []))

    def test_refused_credentials_are_left_to_the_caller(self):
        self.assertEqual(self.wait(5, 'password authentication failed for user "x"')[1], [])

    def test_logs_only_the_first_line_of_the_error(self):
        self.wait(1, "FATAL:  starting up\nDETAIL:  second line")
        self.assertIn("FATAL:  starting up", self.out.getvalue())
        self.assertNotIn("second line", self.out.getvalue())

    def test_after_45_minutes_one_error_names_only_host_and_port(self):
        server = wait_for_db.server_of("postgres://rider@db:5432/name")
        self.wait(400, "connection refused", server=server)
        errors = self.err.getvalue().splitlines()
        self.assertEqual(len(errors), 1)
        self.assertTrue(errors[0].startswith("ERROR: the database at db:5432 "))
        self.assertIn("45 minutes", errors[0])
        self.assertNotIn("rider", errors[0])

    def test_no_error_before_45_minutes(self):
        self.wait(100, "connection refused")
        self.assertEqual(self.err.getvalue(), "")

    def test_a_broken_address_is_not_quoted(self):
        self.assertEqual(wait_for_db.server_of("postgres://u:a:secret@db:x/n"), "an unreadable address")


class PasswordTests(unittest.TestCase):
    def test_every_special_character_is_encoded(self):
        url = database_url.with_password("postgres://app@db:5432/name", "p@:/#?% x")
        self.assertEqual(url, "postgres://app:p%40%3A%2F%23%3F%25%20x@db:5432/name")

    def test_an_address_with_its_own_password_or_without_one_to_add_is_kept(self):
        for url, password in (
            ("postgres://app:own@db/name", "other"),
            ("postgres://app@db/name", None),
            ("sqlite:///:memory:", "other"),
            (None, "other"),
        ):
            self.assertEqual(database_url.with_password(url, password), url)


class HomeComposeTests(unittest.TestCase):
    def test_the_password_is_never_written_into_an_address_and_a_stop_gets_time(self):
        home = (Path(__file__).resolve().parents[1] / "docker-compose.home.yml").read_text("utf-8")
        addresses = [line for line in home.splitlines() if line.strip().startswith("DATABASE_URL:")]
        self.assertEqual(len(addresses), 7)
        for line in addresses:
            self.assertNotIn("PASSWORD", line)
        self.assertIn("stop_grace_period: 5m", home)
<<<<<<< HEAD
        self.assertIn("stop_signal: SIGINT", home)
=======
>>>>>>> origin/main


if __name__ == "__main__":
    unittest.main()
