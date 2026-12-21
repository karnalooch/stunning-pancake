"""The nightly backup without Docker: the database and the dump are stand-ins."""

import tempfile
import unittest
from collections import namedtuple
from contextlib import redirect_stdout
from datetime import UTC, datetime, timedelta
from io import StringIO
from pathlib import Path
from unittest.mock import patch

import home_backup
import home_lab

Usage = namedtuple("Usage", "total used free")
GB = 1024**3


class DailyBackupTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.backups = self.root / "backups"
        self.env = self.root / ".env.home"
        self.settings()
        self.free = 100 * GB
        self.riding = 0
        self.made = 0
        for target, name, value in (
            (home_lab, "ENV_FILE", self.env),
            (home_lab, "BACKUP_DIR", self.backups),
            (home_lab, "write_backup", self.write_backup),
            (home_lab, "read_manifest", self.read_manifest),
            (home_backup, "database_number", self.database_number),
            (home_backup.shutil, "disk_usage", lambda path: Usage(0, 0, self.free)),
        ):
            patcher = patch.object(target, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def settings(self, **values):
        values = {"BACKUP_RIDE_WAIT_MINUTES": "0", "BACKUP_DATABASE_WAIT_MINUTES": "0", **values}
        self.env.write_text("".join(f"{k}={v}\n" for k, v in values.items()), encoding="utf-8")

    def database_number(self, sql):
        return 2 * GB if "pg_database_size" in sql else self.riding

    def write_backup(self):
        self.made += 1
        self.backups.mkdir(exist_ok=True)
        artifact = self.backups / f"4velo-home-2026010{self.made}-030000.dump.enc"
        artifact.write_bytes(b"encrypted %d" % self.made)
        home_lab.manifest_path(artifact).write_bytes(b"manifest %d" % self.made)
        return artifact

    def read_manifest(self, artifact):
        return {"sha256": home_lab.file_sha256(artifact), "lines": ["ride 1 a", "ride 2 b", "points 1 c"]}

    def run_backup(self):
        with redirect_stdout(StringIO()) as printed:
            home_backup.daily_backup()
        return printed.getvalue()

    def refused(self, text):
        with self.assertRaisesRegex(SystemExit, text), redirect_stdout(StringIO()):
            home_backup.daily_backup()

    def status(self):
        return home_backup.read_status()

    def shown(self, later=timedelta()):
        return "\n".join(home_backup.status_lines(self.status(), datetime.now(UTC) + later))

    def test_a_good_run_records_the_time_and_the_rides(self):
        self.run_backup()
        self.assertEqual(self.status()["rides"], 2)
        self.assertEqual(self.status()["running_since"], "")
        self.assertIn("2 rides", self.shown())
        self.assertNotIn("WARNING", self.shown())

    def test_a_success_older_than_48_hours_is_a_warning(self):
        self.run_backup()
        self.assertNotIn("WARNING", self.shown(timedelta(hours=47)))
        self.assertIn("older than 48 hours", self.shown(timedelta(hours=49)))

    def test_no_recorded_run_is_a_warning(self):
        self.assertIn("no successful run", self.shown())

    def test_too_little_space_is_refused_before_the_backup(self):
        self.free = 11 * GB  # the minimum of 10 and a database of 2
        self.refused("Too little space on the backup folder")
        self.assertEqual(self.made, 0)
        self.assertIn("WARNING: daily backup: last error", self.shown())

    def test_a_host_disk_that_is_not_mounted_is_refused(self):
        self.settings(BACKUP_HOST_DISK=self.root.as_posix())
        self.refused("not a mounted drive")
        self.assertEqual(self.made, 0)

    def test_the_host_disk_is_checked_too(self):
        self.settings(BACKUP_HOST_DISK=self.root.as_posix())

        def usage(path):
            return Usage(0, 0, GB if Path(path) == self.root else 100 * GB)

        with patch.object(Path, "is_mount", lambda path: True), patch.object(
            home_backup.shutil, "disk_usage", usage
        ):
            self.refused("Too little space on the Windows disk")

    def test_a_failure_keeps_the_last_success_and_shows_the_error(self):
        self.run_backup()
        success = self.status()["last_success_at"]
        with patch.object(home_lab, "write_backup", side_effect=RuntimeError("pg_dump broke")):
            with self.assertRaises(RuntimeError), redirect_stdout(StringIO()):
                home_backup.daily_backup()
        self.assertEqual(self.status()["last_success_at"], success)
        self.assertIn("pg_dump broke", self.shown())

    def test_a_run_that_was_cut_off_stays_visible(self):
        with patch.object(home_lab, "write_backup", side_effect=KeyboardInterrupt):
            with self.assertRaises(KeyboardInterrupt), redirect_stdout(StringIO()):
                home_backup.daily_backup()
        self.assertIn("has not finished", self.shown())

    def test_a_second_run_at_the_same_time_does_nothing(self):
        self.run_backup()
        before = self.status()
        with home_lab.backup_lock():
            self.refused("Another backup is running")
            with self.assertRaisesRegex(SystemExit, "Another backup is running"):
                home_lab.backup()
        self.assertEqual((self.made, self.status()), (1, before))

    def test_it_waits_for_the_ride_to_end(self):
        answers, pauses = [1, 1, 0], []
        with patch.object(home_backup, "database_number", lambda sql: answers.pop(0)):
            with redirect_stdout(StringIO()):
                home_backup.wait_for_quiet(0, 180, sleep=pauses.append, clock=lambda: 0)
        self.assertEqual(pauses, [300, 300])

    def test_a_ride_that_goes_on_means_no_backup(self):
        self.riding = 1
        self.refused("A ride is still being received")
        self.assertEqual(self.made, 0)

    def test_a_database_that_does_not_answer_is_an_error(self):
        with patch.object(home_backup, "database_number", side_effect=OSError("down")):
            self.refused("did not answer")

    def test_a_second_folder_without_its_marker_is_a_warning(self):
        second = self.root / "second"
        second.mkdir()
        self.settings(BACKUP_SECOND_DIR=second.as_posix())
        self.assertIn("WARNING: no second copy", self.run_backup())
        self.assertIn("WARNING: daily backup: no second copy", self.shown())
        self.assertEqual(list(second.iterdir()), [])

    def test_the_second_copy_holds_the_same_bytes_and_nothing_is_removed(self):
        second = self.root / "second"
        second.mkdir()
        (second / home_backup.SECOND_MARKER).touch()
        self.settings(BACKUP_SECOND_DIR=second.as_posix())
        self.run_backup()
        self.run_backup()
        for artifact in self.backups.glob("*.dump.enc*"):
            self.assertEqual((second / artifact.name).read_bytes(), artifact.read_bytes())
        self.assertEqual(len(list(second.glob("*.dump.enc"))), 2)
        self.assertNotIn("WARNING", self.shown())


class TimerFilesTests(unittest.TestCase):
    def test_the_timer_is_nightly_persistent_and_the_service_has_the_documented_places(self):
        folder = home_lab.ROOT / "infrastructure" / "home"
        timer = (folder / "4velo-backup.timer").read_text(encoding="utf-8")
        self.assertIn("OnCalendar=*-*-* 03:00", timer)
        self.assertIn("Persistent=true", timer)
        service = (folder / "4velo-backup.service").read_text(encoding="utf-8")
        for place in ("@USER@", "@REPO@", "@PYTHON@"):
            self.assertIn(place, service)
            for language in ("pl", "en"):
                page = home_lab.ROOT / "docs" / language / "operations" / "HOME_LAB.md"
                self.assertIn(f"s|{place}|", page.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
