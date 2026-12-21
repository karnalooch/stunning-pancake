"""The home lab wait for the database, without a server."""
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))


class OperationalError(Exception):
    pass


with patch.dict(sys.modules, {"psycopg2": types.SimpleNamespace(OperationalError=OperationalError, connect=None)}):
    import wait_for_db


class Connection:
    def close(self):
        pass


class WaitTests(unittest.TestCase):
    def wait(self, failures, message):
        clock, pauses, calls = [0.0], [], []

        def connect(dsn, connect_timeout):
            calls.append(dsn)
            if len(calls) <= failures:
                raise OperationalError(message)
            return Connection()

        def sleep(seconds):
            pauses.append(seconds)
            clock[0] += seconds

        waited = wait_for_db.wait("dsn", connect=connect, sleep=sleep, clock=lambda: clock[0])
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


if __name__ == "__main__":
    unittest.main()
