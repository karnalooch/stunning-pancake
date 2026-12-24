import argparse
import io
import json
import os
import re
import subprocess
import tempfile
import time
import unittest
from contextlib import ExitStack, contextmanager
from pathlib import Path
from unittest.mock import patch

import app_server_paths
import db_rollback_drill
import home_lab
from backup_crypto import decode_key


def subprocess_completed(returncode, stdout="", stderr=""):
    import subprocess

    return subprocess.CompletedProcess([], returncode, stdout=stdout, stderr=stderr)


class HomeLabTests(unittest.TestCase):
    def test_compose_command_is_pinned_to_local_project_env_and_layered_files(self):
        command = home_lab.compose_command("config", "--quiet", profiles=("routing", "simulation"))
        self.assertEqual(
            command[:6],
            ["docker", "compose", "-p", "4velo-home", "--env-file", str(home_lab.ENV_FILE)],
        )
        base_pair = ["-f", str(home_lab.BASE_COMPOSE_FILE)]
        home_pair = ["-f", str(home_lab.HOME_COMPOSE_FILE)]
        self.assertEqual(command[6:10], [*base_pair, *home_pair])
        self.assertEqual(command.count("-f"), 2)
        self.assertNotIn(str(home_lab.ROOT / "docker-compose.override.yml"), command)
        self.assertEqual(
            command[-6:], ["--profile", "routing", "--profile", "simulation", "config", "--quiet"]
        )

    def _inspect(self, returncode, stdout="", stderr=""):
        return subprocess_completed(returncode, stdout, stderr)

    def _unacknowledged(self):
        # No DB_PGDATA_MIGRATED in the process environment or in .env.home.
        stack = ExitStack()
        stack.enter_context(patch.dict(os.environ, {}, clear=False))
        os.environ.pop("DB_PGDATA_MIGRATED", None)
        stack.enter_context(patch.object(home_lab, "home_env_value", return_value=""))
        return stack

    LEGACY = {"Image": "sha256:img", "Mounts": [{"Destination": "/var/lib/postgresql/data"}]}
    MIGRATED = {"Image": "sha256:img", "Mounts": [{"Destination": "/home/postgres/pgdata/data"}]}
    NO_SUCH = {"stderr": "Error: No such object: 4velo_db", "rc": 1}

    def _docker(self, container=None, volume="absent", probe=0, inspect_error=None):
        """Fake `subprocess.run`: container = dict | None; volume absent|present|error."""

        def fake(command, **_kwargs):
            if command[:2] == ["docker", "inspect"]:
                if inspect_error:
                    return subprocess_completed(1, "", inspect_error)
                if container is None:
                    return subprocess_completed(1, "", self.NO_SUCH["stderr"])
                return subprocess_completed(0, json.dumps(container))
            if command[:3] == ["docker", "volume", "inspect"]:
                if volume == "absent":
                    return subprocess_completed(1, "", "Error: No such volume: x")
                if volume == "error":
                    return subprocess_completed(1, "", "permission denied")
                return subprocess_completed(0, "[]")
            if command[:2] == ["docker", "run"]:
                return subprocess_completed(probe, "", "")
            raise AssertionError(command)

        return patch.object(home_lab.subprocess, "run", side_effect=fake)

    def _env(self, acknowledged):
        stack = ExitStack()
        stack.enter_context(patch.dict(os.environ, {}, clear=False))
        os.environ.pop("DB_PGDATA_MIGRATED", None)
        stack.enter_context(
            patch.object(home_lab, "home_env_value", return_value="1" if acknowledged else "")
        )
        return stack

    def _guard(self, acknowledged, **docker):
        with self._env(acknowledged), self._docker(**docker):
            return home_lab.guard_legacy_database()

    def test_the_number_of_proxies_reaches_the_backend_container(self):
        text = (home_lab.ROOT / "docker-compose.yml").read_text(encoding="utf-8")
        backend = text.split("\n  backend:\n", 1)[1].split("\n    depends_on:", 1)[0]
        self.assertIn("\n      TRUSTED_PROXY_COUNT: ${TRUSTED_PROXY_COUNT:-1}\n", backend)

    def test_main_compose_publishes_the_server_only_on_this_computer(self):
        text = (home_lab.ROOT / "docker-compose.yml").read_text(encoding="utf-8")
        ports = {"db": "5432", "redis": "6379", "backend": "8000", "telemetry": "8001"}
        for service, port in ports.items():
            section = re.split(r"\n  \w", text.split(f"\n  {service}:\n", 1)[1], maxsplit=1)[0]
            published = re.findall(r'(?m)^      - "([\d.:]+)"$', section)
            self.assertEqual(published, [f"127.0.0.1:{port}:{port}"])

    def test_optional_services_are_published_only_on_this_computer(self):
        # The home lab adds its file to the main one, so it needs both.
        published = {}
        for path in (home_lab.ROOT / "docker-compose.yml", home_lab.HOME_COMPOSE_FILE):
            text = path.read_text(encoding="utf-8")
            published[path.name] = re.findall(r'(?m)^      - "([\d.:-]+(?:/udp)?)"$', text)
        main = published["docker-compose.yml"]
        for port in (
            "17777:17777",
            "5000:5000",
            "8082:8082",
            "5000-5150:5000-5150",
            "5000-5150:5000-5150/udp",
            "3002:80",
            "3003:80",
        ):
            self.assertIn(f"127.0.0.1:{port}", main)
        everywhere = [port for port in main if not port.startswith("127.0.0.1:")]
        self.assertEqual(everywhere, ["3001:80"])
        for port in published["docker-compose.home.yml"]:
            self.assertTrue(port.startswith("127.0.0.1:"), port)

    def test_variable_alone_never_lets_a_legacy_container_through(self):
        # A fresh .env.home always contains DB_PGDATA_MIGRATED=1: no volume => refuse.
        with self.assertRaises(SystemExit) as raised:
            self._guard(True, container=self.LEGACY, volume="absent")
        self.assertIn("EMPTY database", str(raised.exception))

    def test_legacy_container_with_empty_or_foreign_volume_is_refused(self):
        with self.assertRaises(SystemExit):
            self._guard(True, container=self.LEGACY, volume="present", probe=1)

    def test_legacy_container_with_unverifiable_volume_is_refused(self):
        with self.assertRaises(SystemExit):
            self._guard(True, container=self.LEGACY, volume="error")
        with self.assertRaises(SystemExit):
            self._guard(True, container=self.LEGACY, volume="present", probe=125)

    def test_legacy_container_without_variable_is_refused_even_with_populated_volume(self):
        with self.assertRaises(SystemExit):
            self._guard(False, container=self.LEGACY, volume="present", probe=0)

    def test_step_five_passes_after_a_real_migration(self):
        self._guard(True, container=self.LEGACY, volume="present", probe=0)

    def test_fresh_install_without_container_passes_when_acknowledged(self):
        self._guard(True, container=None)
        with self.assertRaises(SystemExit) as raised:
            self._guard(False, container=None)
        self.assertIn("DB_PGDATA_MIGRATED=1", str(raised.exception))

    def test_migrated_container_passes(self):
        self._guard(True, container=self.MIGRATED)

    def test_container_inspection_distinguishes_missing_container_from_docker_error(self):
        with self._docker(container=None):
            self.assertFalse(home_lab.legacy_database_container())
        with self._docker(container=self.MIGRATED):
            self.assertFalse(home_lab.legacy_database_container())
        with self._docker(container=self.LEGACY):
            self.assertTrue(home_lab.legacy_database_container())
        with self._docker(inspect_error="Cannot connect to the Docker daemon"):
            with self.assertRaises(SystemExit) as raised:
                home_lab.legacy_database_container()
        self.assertIn("Cannot determine", str(raised.exception))
        with patch.object(
            home_lab.subprocess, "run", return_value=subprocess_completed(0, "not json")
        ):
            self.assertTrue(home_lab.legacy_database_container())  # fail closed

    def test_missing_docker_socket_is_not_treated_as_missing_container(self):
        socket_error = (
            "Cannot connect to the Docker daemon at unix:///var/run/docker.sock: "
            "connect: no such file or directory"
        )
        with self._docker(inspect_error=socket_error):
            with self.assertRaises(SystemExit) as raised:
                home_lab.database_container_state()
        self.assertIn("Cannot determine", str(raised.exception))
        self.assertFalse(home_lab.is_docker_not_found(socket_error, ("object", "container")))
        self.assertFalse(home_lab.is_docker_not_found(socket_error, ("volume",)))
        for message, kinds in (
            ("Error: No such object: 4velo_db", ("object", "container")),
            ("Error response from daemon: No such container: x", ("object", "container")),
            ("Error response from daemon: get x: no such volume: x", ("volume",)),
        ):
            self.assertTrue(home_lab.is_docker_not_found(message, kinds), message)
        # A volume probe that dies on a daemon error must refuse, not report "absent".
        with self._env(True), self._docker(container=self.LEGACY, volume="error"):
            with self.assertRaises(SystemExit):
                home_lab.guard_legacy_database()

    # --- Tailscale Serve hardening (all host names below are fictional) -------------------
    NODE = "rider-lab.example.test"

    def _good_serve_config(self):
        web = {}
        for hostport, handlers in home_lab.serve_expected(self.NODE).items():
            web[hostport] = {"Handlers": {path: {"Proxy": proxy} for path, proxy in handlers.items()}}
        return {
            "TCP": {"443": {"HTTPS": True}, "8443": {"HTTPS": True}},
            "Web": web,
            "AllowFunnel": {f"{self.NODE}:443": False},
        }

    def test_serve_allowlist_publishes_only_app_paths_on_443_and_8443(self):
        self.assertEqual(home_lab.SERVE_PORTS, (443, 8443))
        published = {p for _t, paths in home_lab.SERVE_ROUTES.values() for p in paths}
        for forbidden in ("/admin/", "/api/docs/", "/api/schema/", "/api/telemetry/docs", "/"):
            self.assertFalse(
                any(forbidden == p or (p.endswith("/") and forbidden.startswith(p)) for p in published),
                forbidden,
            )
        self.assertIn("/api/auth/token/", published)  # login + refresh
        self.assertIn("/api/activities/sessions/", published)  # route, finalize, telemetry token
        self.assertIn("/api/telemetry/ingest/batch", published)
        for target, _paths in home_lab.SERVE_ROUTES.values():
            self.assertTrue(target.startswith("http://127.0.0.1:"))

    def test_serve_commands_are_https_only_never_funnel_and_proxy_to_loopback(self):
        commands = home_lab.serve_on_commands(["tailscale"])
        self.assertTrue(commands)
        for command in commands:
            self.assertEqual(command[:3], ["tailscale", "serve", "--bg"])
            self.assertIn(command[3], ("--https=443", "--https=8443"))
            self.assertTrue(command[4].startswith("--set-path=/"))
            self.assertTrue(command[5].startswith("http://127.0.0.1:"))
            self.assertTrue(command[5].endswith(command[4].removeprefix("--set-path=")))
            self.assertNotIn("funnel", " ".join(command).lower())
        self.assertEqual(
            home_lab.serve_off_commands(["tailscale"]),
            [["tailscale", "serve", "--https=443", "off"], ["tailscale", "serve", "--https=8443", "off"]],
        )

    def test_verify_serve_config_accepts_the_exact_allowlist(self):
        self.assertEqual(home_lab.verify_serve_config(self._good_serve_config(), self.NODE), [])

    def test_verify_serve_config_rejects_funnel_extra_ports_root_and_forbidden_paths(self):
        config = self._good_serve_config()
        config["AllowFunnel"] = {f"{self.NODE}:443": True}
        config["TCP"]["10000"] = {"HTTPS": True}
        config["Web"][f"{self.NODE}:443"]["Handlers"]["/"] = {"Proxy": "http://127.0.0.1:8000"}
        config["Web"][f"{self.NODE}:443"]["Handlers"]["/admin/"] = {
            "Proxy": "http://127.0.0.1:8000/admin/"
        }
        config["Web"][f"{self.NODE}:8443"]["Handlers"]["/api/telemetry/ingest/batch"] = {
            "Proxy": "http://10.0.0.5:8001/api/telemetry/ingest/batch"
        }
        config["Web"][f"{self.NODE}:9999"] = {"Handlers": {"/": {"Proxy": "http://127.0.0.1:5432"}}}
        problems = "\n".join(home_lab.verify_serve_config(config, self.NODE))
        for needle in ("Funnel", "port 10000", "unexpected published path /", "/admin/",
                       "Proxy to http://127.0.0.1:8001", "unexpected Serve listener"):
            self.assertIn(needle, problems)
        self.assertNotIn(self.NODE, problems)  # host names are masked in output

    def test_verify_serve_config_flags_missing_paths_unless_enabling(self):
        config = self._good_serve_config()
        del config["Web"][f"{self.NODE}:8443"]
        self.assertTrue(home_lab.verify_serve_config(config, self.NODE))
        self.assertEqual(home_lab.verify_serve_config(config, self.NODE, require_all=False), [])

    def test_forbidden_paths_must_be_denied_on_both_ports(self):
        calls = []

        def denied(url):
            calls.append(url)
            return 404

        self.assertEqual(home_lab.forbidden_path_problems(self.NODE, probe=denied), [])
        for port in (443, 8443):
            for path in ("/admin/", "/api/docs/", "/api/schema/"):
                self.assertIn(f"https://{self.NODE}:{port}{path}", calls)
        leak = lambda url: 200 if url.split(":")[-1] in ("443/admin/", "8443/admin/") else 404  # noqa: E731
        problems = home_lab.forbidden_path_problems(self.NODE, probe=leak)
        self.assertEqual(len(problems), 2)
        self.assertIn("/admin/", problems[0])
        redirect = lambda url: 302  # noqa: E731
        self.assertTrue(home_lab.forbidden_path_problems(self.NODE, probe=redirect))

        def down(url):
            raise OSError("refused")

        self.assertTrue(home_lab.forbidden_path_problems(self.NODE, probe=down))

    def test_loopback_violations_flag_every_non_loopback_publisher(self):
        rows = [
            {"Service": "db", "Publishers": [{"URL": "127.0.0.1", "PublishedPort": 5432}]},
            {"Service": "redis", "Publishers": [{"URL": "0.0.0.0", "PublishedPort": 6379}]},
            {"Service": "backend", "Publishers": [{"URL": "", "PublishedPort": 0}]},
        ]
        problems = home_lab.loopback_violations(rows)
        self.assertEqual(len(problems), 1)
        self.assertIn("redis", problems[0])

    def test_serve_environment_requires_debug_off_and_exact_host(self):
        good = {"DEBUG": "0", "ALLOWED_HOSTS": f"localhost,127.0.0.1,backend,{self.NODE}"}
        home_lab.validate_serve_environment(good, self.NODE)
        for patch_values in (
            {"DEBUG": "1"},
            {"ALLOWED_HOSTS": "localhost,127.0.0.1,backend"},
            {"ALLOWED_HOSTS": f"*,{self.NODE},127.0.0.1"},
            {"ALLOWED_HOSTS": ""},
        ):
            with self.assertRaises(SystemExit):
                home_lab.validate_serve_environment({**good, **patch_values}, self.NODE)

    def test_allowed_hosts_validation_refuses_empty_wildcards_and_missing_loopback(self):
        self.assertEqual(
            home_lab.validate_allowed_hosts("localhost, 127.0.0.1 ,backend"),
            ["localhost", "127.0.0.1", "backend"],
        )
        for bad in ("", " , ", "*", "127.0.0.1,*", "127.0.0.1,.example.test", "localhost,backend"):
            with self.assertRaises(SystemExit, msg=bad):
                home_lab.validate_allowed_hosts(bad)

    def test_home_compose_forwards_allowed_hosts_without_default_and_exempts_health(self):
        home = home_lab.HOME_COMPOSE_FILE.read_text(encoding="utf-8")
        backend = home.split("\n  backend:\n", 1)[1].split("\n  telemetry:\n", 1)[0]
        self.assertIn("ALLOWED_HOSTS: ${ALLOWED_HOSTS:?", backend)
        self.assertNotIn("ALLOWED_HOSTS:-", backend)
        self.assertIn('SECURE_REDIRECT_EXEMPT_HEALTH: "1"', backend)
        base = home_lab.BASE_COMPOSE_FILE.read_text(encoding="utf-8")
        self.assertNotIn("SECURE_REDIRECT_EXEMPT_HEALTH", base)  # dev/prod unchanged

    def test_pilot_configuration_requires_valid_allowed_hosts(self):
        with patch.object(home_lab, "read_home_environment", return_value={"ALLOWED_HOSTS": ""}):
            with self.assertRaises(SystemExit):
                # missing T87 keys fail first; the dedicated validator is covered above
                home_lab.validate_pilot_configuration()
        self.assertIn("ALLOWED_HOSTS=localhost,127.0.0.1", home_lab.ENV_TEMPLATE.read_text(encoding="utf-8"))

    def test_test_account_is_bound_to_a_tenant_and_never_puts_the_password_on_a_command_line(self):
        with (
            patch.object(home_lab, "require_environment"),
            patch.object(home_lab.getpass, "getpass", return_value="correct horse battery staple"),
            patch.object(home_lab.subprocess, "run") as run_mock,
        ):
            home_lab.create_test_account("rider.one", "Test City")
        command = run_mock.call_args.args[0]
        self.assertNotIn("correct horse battery staple", " ".join(command))
        self.assertEqual(run_mock.call_args.kwargs["input"], "correct horse battery staple\n")
        self.assertIn("HOME_LAB_TEST_USER=rider.one", command)
        self.assertIn("HOME_LAB_TEST_TENANT=Test City", command)
        code = command[-1]
        self.assertIn("tenant=tenant", code)  # the account is created WITH its tenant
        self.assertIn("assert user.tenant_id == tenant.id", code)
        self.assertIn("active tenant not found", code)  # refuses instead of creating tenant-less
        with patch.object(home_lab, "require_environment"):
            with self.assertRaises(SystemExit):
                home_lab.create_test_account("Bad Name", "Test City")
            for missing in ("", "  "):
                with self.assertRaises(SystemExit) as raised:
                    home_lab.create_test_account("rider.one", missing)
                self.assertIn("tenant is required", str(raised.exception))

    def test_password_stdin_mode_reads_one_line_without_prompting(self):
        with (
            patch.object(home_lab, "require_environment"),
            patch.object(home_lab.getpass, "getpass") as prompt,
            patch.object(home_lab.sys, "stdin", io.StringIO("from-a-pipe\n")),
            patch.object(home_lab.subprocess, "run") as run_mock,
        ):
            home_lab.create_test_account("rider.one", "Test City", password_stdin=True)
        prompt.assert_not_called()
        self.assertEqual(run_mock.call_args.kwargs["input"], "from-a-pipe\n")

    def test_create_test_account_cli_requires_the_tenant_argument(self):
        with patch.object(home_lab.sys, "argv", ["home_lab.py", "create-test-account", "rider.one"]):
            with self.assertRaises(SystemExit) as raised:
                home_lab.parse_args()
        self.assertEqual(raised.exception.code, 2)
        with patch.object(
            home_lab.sys,
            "argv",
            ["home_lab.py", "create-test-account", "rider.one", "--tenant", "Test City"],
        ):
            self.assertEqual(home_lab.parse_args().tenant, "Test City")

    def test_create_tenant_is_idempotent_active_and_adds_no_demo_data(self):
        with (
            patch.object(home_lab, "require_environment"),
            patch.object(home_lab.subprocess, "run") as run_mock,
        ):
            home_lab.create_tenant("Test City")
            command = run_mock.call_args.args[0]
            self.assertIn("HOME_LAB_TENANT=Test City", command)
            code = command[-1]
            self.assertIn("Tenant.objects.filter(name=name)", code)  # lookup first: safe to repeat
            self.assertIn("is_active=True", code)
            self.assertNotIn("seed", code)
            with self.assertRaises(SystemExit):
                home_lab.create_tenant("x; DROP")

    RIDE_OK = ["7", "BIKE", "t0", "t1", "10.0", "f", "42", "42", "0"]

    def test_latest_ride_must_be_finalized_stored_and_fully_acknowledged(self):
        self.assertEqual(home_lab.evaluate_latest_ride([self.RIDE_OK]), [])
        old_good = ["3", "BIKE", "t0", "t1", "10.0", "f", "300", "300", "0"]
        # newest ride has 0 points although an older ride has 300: must NOT pass
        new_empty = ["8", "BIKE", "t0", "t1", "0.0", "f", "0", "0", "0"]
        self.assertTrue(home_lab.evaluate_latest_ride([new_empty, old_good]))
        # newest ride was never finalized
        not_finalized = ["8", "BIKE", "t0", "", "0.0", "f", "42", "42", "0"]
        self.assertIn(
            "no end_time", " ".join(home_lab.evaluate_latest_ride([not_finalized, old_good]))
        )
        # a stored point nobody confirmed and a confirmed batch that is not stored
        short = ["8", "BIKE", "t0", "t1", "1.0", "f", "1", "0", "1"]
        self.assertIn("!=", " ".join(home_lab.evaluate_latest_ride([short, old_good])))
        self.assertIn("not stored", " ".join(home_lab.evaluate_latest_ride([short, old_good])))
        self.assertTrue(home_lab.evaluate_latest_ride([]))

    def test_verify_ride_exits_nonzero_unless_the_latest_ride_is_good(self):
        env = {"POSTGRES_USER": "u", "POSTGRES_DB": "d"}
        old_good = "3|BIKE|t0|t1|10.0|f|300|300|0\n"
        cases = {
            "7|BIKE|t0|t1|10.0|f|42|42|0\n": True,
            "8|BIKE|t0|t1|0.0|f|0|0|0\n" + old_good: False,  # 0 points, older has 300
            "8|BIKE|t0||0.0|f|42|42|0\n" + old_good: False,  # no end_time
            "8|BIKE|t0|t1|1.0|f|1|1|1\n" + old_good: False,  # a confirmed batch is not stored
            "SET\n": False,
        }
        with (
            patch.object(home_lab, "require_environment"),
            patch.object(home_lab, "read_home_environment", return_value=env),
        ):
            for output, should_pass in cases.items():
                with patch.object(
                    home_lab.subprocess, "run", return_value=subprocess_completed(0, output)
                ):
                    if should_pass:
                        home_lab.verify_ride("rider.one")
                    else:
                        with self.assertRaises(SystemExit, msg=output):
                            home_lab.verify_ride("rider.one")
        self.assertIn("default_transaction_read_only = on", home_lab.RIDE_SQL)
        self.assertNotRegex(home_lab.RIDE_SQL.upper(), r"\b(INSERT|UPDATE|DELETE|DROP|ALTER)\b")

    def _open_rides(self, result):
        """What ``check`` prints about open rides when psql answers with ``result``."""
        env = {"POSTGRES_USER": "u", "POSTGRES_DB": "d"}
        with (
            patch.object(home_lab, "require_environment"),
            patch.object(home_lab, "read_home_environment", return_value=env),
            patch.object(home_lab, "check_health"),
            patch("home_backup.print_status"),
            patch.object(home_lab.sys, "argv", ["home_lab.py", "check"]),
            patch.object(home_lab.subprocess, "run", side_effect=[result]) as run,
            patch("sys.stdout", new_callable=io.StringIO) as shown,
        ):
            home_lab.main()
        return shown.getvalue(), run.call_args

    def test_check_warns_about_long_open_rides_by_number_and_age_only(self):
        shown, call = self._open_rides(subprocess_completed(0, "SET\nopen|29\nopen|21\n"))
        self.assertIn("WARNING: 2 rides open for more than 20 days; age in days: 29, 21.", shown)
        sql = call.kwargs["input"]
        self.assertIn("default_transaction_read_only = on", sql)
        self.assertNotRegex(sql.upper(), r"\b(INSERT|UPDATE|DELETE|DROP|ALTER)\b")
        self.assertNotIn("user", sql.lower())

    def test_check_says_nothing_without_long_open_rides_and_survives_a_broken_database(self):
        self.assertEqual(self._open_rides(subprocess_completed(0, "SET\n"))[0], "")
        failure = subprocess.CalledProcessError(1, "psql")
        self.assertIn("Open rides: not checked", self._open_rides(failure)[0])

    def _ride_delivery(self, output, *arguments):
        """What the command prints for ``output`` of psql, and the call it made."""
        env = {"POSTGRES_USER": "u", "POSTGRES_DB": "d"}
        with (
            patch.object(home_lab, "require_environment"),
            patch.object(home_lab, "read_home_environment", return_value=env),
            patch.object(home_lab.sys, "argv", ["home_lab.py", "ride-delivery", *arguments]),
            patch.object(
                home_lab.subprocess, "run", return_value=subprocess_completed(0, output)
            ) as run,
            patch("sys.stdout", new_callable=io.StringIO) as shown,
        ):
            home_lab.main()
        return shown.getvalue(), run.call_args

    def test_ride_delivery_counts_the_time_from_stop_to_the_last_batch(self):
        shown, _call = self._ride_delivery(
            "SET\n"
            "ride|9|2026-12-20 10:00:00|8\n"
            "ride|8|2026-12-20 09:00:00|70\n"
            "ride|7|2026-12-20 08:00:00|7260\n"
            "ride|6|2026-12-20 07:00:00|-40\n"
            "ride|5|2026-12-20 06:00:00|\n"
            "ride|4||\n"
        )
        lines = shown.splitlines()
        self.assertEqual(lines[1], "9 | 2026-12-20 10:00:00 | 8 s | received")
        self.assertIn("| 1 min 10 s |", lines[2])
        self.assertIn("| 2 h 1 min |", lines[3])
        self.assertIn("40 s BEFORE STOP, not counted", lines[4])
        self.assertIn("| no batch |", lines[5])
        self.assertEqual(lines[6], "4 | - | - | NOT received")
        self.assertEqual(lines[7], "Counted 3 of 6 rides: median 1 min 10 s, longest 2 h 1 min")
        self.assertIn("phone clock is ahead", lines[8])
        self.assertIn("Counted 0 of 0 rides", self._ride_delivery("SET\n")[0])

    def test_ride_delivery_chooses_accounts_and_does_not_show_them(self):
        ride = "SET\nride|9|2026-12-20 10:00:00|8\n"
        for arguments, only, skip in (
            ((), "", ""),
            (("--user", "Rider.One"), "Rider.One", ""),
            (("--skip-user", "emulator", "--skip-user", "test2"), "", "emulator,test2"),
        ):
            shown, call = self._ride_delivery(ride, *arguments)
            for variable in (f"only={only}", f"skip={skip}", "last=20"):
                self.assertIn(variable, call.args[0])
            for name in ("Rider.One", "emulator", "test2"):
                self.assertNotIn(name, shown)
        with self.assertRaisesRegex(SystemExit, "No such account"):
            self._ride_delivery("SET\nunknown|emulatr||\n" + ride, "--skip-user", "emulatr")
        for wrong in (("--user", "a,b"), ("--user", "a'b"), ("--last", "0")):
            with self.assertRaises(SystemExit):
                self._ride_delivery(ride, *wrong)

    def test_ride_delivery_only_reads_and_takes_no_position_or_name(self):
        sql = home_lab.DELIVERY_SQL
        self.assertIn("default_transaction_read_only = on", sql)
        self.assertNotRegex(sql.upper(), r"\b(INSERT|UPDATE|DELETE|DROP|ALTER)\b")
        self.assertNotRegex(sql, r"\b(gps_points|route_path|lat|lon|email|first_name)\b")
        help_text = " ".join(home_lab.DELIVERY_HELP.split())
        self.assertIn("includes any lack of coverage", help_text)
        self.assertIn("no time of arrival of its own", help_text)

    def test_serve_check_revalidates_debug_and_allowed_hosts(self):
        bad_env = {"DEBUG": "1", "ALLOWED_HOSTS": f"127.0.0.1,{self.NODE}"}
        with (
            patch.object(home_lab, "require_environment"),
            patch.object(home_lab, "tailscale_dns_name", return_value=self.NODE),
            patch.object(home_lab, "read_home_environment", return_value=bad_env),
            patch.object(home_lab, "tailscale_serve_config", return_value=self._good_serve_config()),
        ):
            with self.assertRaises(SystemExit) as raised:
                home_lab.serve_check()
        self.assertIn("DEBUG=0", str(raised.exception))

    def test_path_bypass_attempts_are_probed_on_both_ports(self):
        for needle in (
            "/api/auth/token/../../admin/",
            "/api/auth/token/%2e%2e/%2e%2e/admin/",
            "//admin/",
        ):
            self.assertIn(needle, home_lab.SERVE_FORBIDDEN_PATHS)
        calls = []
        home_lab.forbidden_path_problems(self.NODE, probe=lambda url: calls.append(url) or 404)
        self.assertIn(f"https://{self.NODE}:443//admin/", calls)
        self.assertIn(f"https://{self.NODE}:8443/api/auth/token/%2e%2e/%2e%2e/admin/", calls)

    def test_prefix_mounts_do_not_expose_other_telemetry_routes(self):
        """Every Serve mount is a prefix mount: nothing else may share a published prefix."""
        routes = set()
        for name in ("routes.py", "durable_routes.py"):
            text = (home_lab.ROOT / "telemetry" / name).read_text(encoding="utf-8")
            routes |= set(re.findall(r'@router\.(?:get|post|put|delete|websocket)\("([^"]+)"', text))
        self.assertIn("/api/telemetry/ingest/queue/stats", routes)  # sanity: regex works
        published = home_lab.SERVE_ROUTES[8443][1]
        for route in routes:
            matching = [m for m in published if route.startswith(m)]
            if matching:
                self.assertIn(route, published, f"{route} is exposed by prefix {matching}")

    def test_feedback_prefix_exposes_exactly_three_routes(self):
        """list/ and resolve/ are published knowingly; a new route there needs a decision."""
        prefix = "/api/activities/beta-feedback/"
        published = home_lab.SERVE_ROUTES[443][1]
        self.assertIn(prefix, published)
        self.assertFalse([p for p in published if p != prefix and prefix.startswith(p.rstrip("/") + "/")])
        urls = (home_lab.ROOT / "backend" / "activities" / "urls.py").read_text(encoding="utf-8")
        self.assertEqual(
            sorted(re.findall(r'["\'](\^?beta-feedback[^"\']*/[^"\']*)["\']', urls)),
            ["beta-feedback/", "beta-feedback/<int:feedback_id>/resolve/", "beta-feedback/list/"],
        )
        for path in (
            "list/",
            "1/resolve/",
            "../../../admin/",
            "%2e%2e/%2e%2e/%2e%2e/admin/",
        ):
            self.assertIn(prefix + path, home_lab.SERVE_FORBIDDEN_PATHS)

    def test_departments_are_published_only_as_the_tree(self):
        """The whole viewset would expose changes and member lists."""
        published = home_lab.SERVE_ROUTES[443][1]
        self.assertEqual(
            [p for p in published if p.startswith("/api/users/departments")],
            ["/api/users/departments/tree/"],
        )

    def test_updates_prefix_exposes_exactly_two_routes(self):
        """Only reading: the manifest and the files of a fix (#560)."""
        prefix = "/api/mobile-updates/"
        self.assertIn(prefix, home_lab.SERVE_ROUTES[443][1])
        urls = (home_lab.ROOT / "backend" / "core" / "urls.py").read_text(encoding="utf-8")
        self.assertEqual(
            sorted(re.findall(r'"(api/mobile-updates[^"]*)"', urls)),
            [
                "api/mobile-updates/<str:channel>/assets/<str:digest>/",
                "api/mobile-updates/<str:channel>/manifest/",
            ],
        )
        self.assertTrue([p for p in home_lab.SERVE_FORBIDDEN_PATHS if p.startswith(prefix)])

    def test_compose_keeps_updates_off_and_the_folder_read_only(self):
        home = home_lab.HOME_COMPOSE_FILE.read_text(encoding="utf-8")
        backend = home.split("\n  backend:\n", 1)[1].split("\n  telemetry:\n", 1)[0]
        self.assertIn("MOBILE_UPDATES_ENABLED: ${MOBILE_UPDATES_ENABLED:-false}\n", backend)
        self.assertIn("MOBILE_UPDATES_DIR: /srv/mobile-updates/releases\n", backend)
        self.assertIn("MOBILE_UPDATES_CERTIFICATE: /srv/mobile-updates/certificate.pem\n", backend)
        # Only the backend gets the folder, once, and cannot write there.
        mounts = [line.strip() for line in home.splitlines() if ":/srv/mobile-updates" in line]
        self.assertEqual(
            mounts, ["- ${MOBILE_UPDATES_HOST_DIR:-mobile_updates_none}:/srv/mobile-updates:ro"]
        )
        self.assertIn(mounts[0], backend)
        # Without the setting it is a volume, and Compose refuses one that is not declared.
        self.assertIn("\nvolumes:\n  mobile_updates_none:\n", home)
        template = home_lab.ENV_TEMPLATE.read_text(encoding="utf-8")
        self.assertRegex(template, r"(?m)^MOBILE_UPDATES_ENABLED=false$")
        self.assertNotRegex(template, r"(?m)^MOBILE_UPDATES_HOST_DIR=")

    def test_updates_folder_is_unset_or_a_folder_of_its_own_in_srv(self):
        for good in ("", "/srv/4velo-updates", "/srv/4velo/updates/"):
            home_lab.validate_updates_dir(good)
        for bad in (
            "/", "//", "/srv", "/srv/", "/srv/.", "/srv/../etc", "/srv/a/../..",  # too much
            "/etc", "/usr/share/x", "/var/lib/docker", "/run/x", "/tmp/x", "/proc", "/opt",
            "/home", "/home/rider", "/home/rider/updates", "/root", "/root/updates",
            "/mnt/d", "/mnt/d/updates",
            "updates", "./updates", "~/updates", "C:/updates",
            # Compose reads these in another way than this script.
            "/srv/a:b", "/srv/$NAME", "/srv/${NAME:-x}", "/srv/x # note",
        ):
            with self.assertRaisesRegex(SystemExit, "MOBILE_UPDATES_HOST_DIR", msg=bad):
                home_lab.validate_updates_dir(bad)
        with patch("posixpath.realpath", return_value="/mnt/c/updates"):
            with self.assertRaises(SystemExit):
                home_lab.validate_updates_dir("/srv/link-to-windows")

    def test_updates_folder_is_apart_from_the_repository(self):
        with patch.object(home_lab, "ROOT", Path("/srv/4velo/repo")):
            home_lab.validate_updates_dir("/srv/4velo/updates")
            home_lab.validate_updates_dir("/srv/4velo/repo-updates")
            for bad in ("/srv/4velo", "/srv/4velo/repo", "/srv/4velo/repo/updates"):
                with self.assertRaisesRegex(SystemExit, "repository", msg=bad):
                    home_lab.validate_updates_dir(bad)

    def _up(self, text, environ=()):
        """`home_lab.py up` with this .env.home: commands with the shell they get, and the error."""
        _, patched = self._home_file(text)
        seen = []
        names = ("MOBILE_UPDATES_ENABLED", "MOBILE_UPDATES_HOST_DIR")

        def run(command):
            seen.append((command, [name for name in names if name in os.environ]))

        args = argparse.Namespace(
            action="up", routing=False, simulation=False, tracking=False, all_admin=False
        )
        error, out = None, io.StringIO()
        with (
            patched,
            patch.dict(os.environ, dict(environ)),
            patch.object(home_lab, "parse_args", return_value=args),
            patch.object(home_lab, "guard_legacy_database"),
            patch.object(home_lab, "check_health"),
            patch.object(home_lab, "run", side_effect=run),
            patch("sys.stdout", out),
        ):
            try:
                home_lab.main()
            except SystemExit as exc:
                error = str(exc)
        return seen, error, out.getvalue()

    def test_up_refuses_ambiguous_updates_settings_before_touching_compose(self):
        for name, value in (
            ("MOBILE_UPDATES_ENABLED", "true"), ("MOBILE_UPDATES_HOST_DIR", "/srv/4velo-updates")
        ):
            for lines in (
                f"export {name}={value}", f"{name}={value}\n{name}={value}",
                f"{name}={value}\nexport {name}={value}", f"{name} = {value}", f"{name}: {value}",
                name,
            ):
                seen, error, _ = self._up(f"ALLOWED_HOSTS=127.0.0.1\n{lines}\n")
                self.assertIn(name, error or "", lines)
                self.assertIn(".env.home", error)
                self.assertEqual(seen, [], lines)
        seen, error, _ = self._up("ALLOWED_HOSTS=127.0.0.1\nMOBILE_UPDATES_HOST_DIR=/etc\n")
        self.assertIn("/srv", error)
        self.assertEqual(seen, [])

    def test_up_works_as_before_without_updates_settings_and_with_plain_ones(self):
        # The other settings may still be written with export or twice.
        old = "export X=1\nY=1\nY=2\nALLOWED_HOSTS=127.0.0.1\n"
        plain = "MOBILE_UPDATES_ENABLED=true\nMOBILE_UPDATES_HOST_DIR=/srv/4velo-updates\n"
        note = "# MOBILE_UPDATES_ENABLED=true\n# MOBILE_UPDATES_HOST_DIR=\n"
        for text in (old, old + plain, old + note, old + note + plain):
            seen, error, out = self._up(text)
            self.assertIsNone(error)
            self.assertEqual(len(seen), 4)
            self.assertEqual(seen[-1][0][-4:], ["up", "-d", "--build", "--wait"])
            self.assertNotIn("shell", out)

    def test_updates_settings_of_the_shell_never_reach_compose(self):
        shell = {"MOBILE_UPDATES_ENABLED": "true", "MOBILE_UPDATES_HOST_DIR": "/etc"}
        seen, error, out = self._up("ALLOWED_HOSTS=127.0.0.1\n", shell)
        self.assertIsNone(error)
        self.assertEqual([names for _, names in seen], [[]] * 4)
        for name in shell:
            self.assertIn(name, out)  # Said, not done silently.

    def _home_file(self, text):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        env = Path(folder.name) / ".env.home"
        env.write_bytes(text.encode())
        return env, patch.object(home_lab, "ENV_FILE", env)

    def test_one_setting_changes_and_the_rest_of_the_file_stays(self):
        name = "MOBILE_UPDATES_ENABLED"
        for before, after in (
            ("A=1\nMOBILE_UPDATES_ENABLED=true\nB=x=y\n", "A=1\nMOBILE_UPDATES_ENABLED=false\nB=x=y\n"),
            ("A=1", "A=1\nMOBILE_UPDATES_ENABLED=false\n"),
            ("", "MOBILE_UPDATES_ENABLED=false\n"),
            # Compose takes the last one, so a second line would switch it on again.
            (
                "MOBILE_UPDATES_ENABLED=false\nA=1\n export MOBILE_UPDATES_ENABLED = true",
                "MOBILE_UPDATES_ENABLED=false\nA=1\n",
            ),
            # Other forms Compose reads; a bare name takes the value of the shell.
            ("MOBILE_UPDATES_ENABLED: true\nMOBILE_UPDATES_ENABLED\n", "MOBILE_UPDATES_ENABLED=false\n"),
            (
                "# MOBILE_UPDATES_ENABLED=true\nMOBILE_UPDATES_ENABLED_X=1\n",
                "# MOBILE_UPDATES_ENABLED=true\nMOBILE_UPDATES_ENABLED_X=1\nMOBILE_UPDATES_ENABLED=false\n",
            ),
        ):
            env, patched = self._home_file(before)
            with patched:
                home_lab.set_home_value(name, "false")
            self.assertEqual(env.read_bytes().decode(), after)
            self.assertEqual([path.name for path in env.parent.iterdir()], [".env.home"])
            if os.name == "posix":
                self.assertEqual(env.stat().st_mode & 0o777, 0o600)

    def test_a_failed_write_leaves_the_old_settings_whole(self):
        env, patched = self._home_file("SECRET_KEY=keep\n")
        with patched, patch.object(home_lab.os, "replace", side_effect=OSError("disk")):
            with self.assertRaises(OSError):
                home_lab.set_home_value("MOBILE_UPDATES_ENABLED", "false")
        self.assertEqual(env.read_text(), "SECRET_KEY=keep\n")
        self.assertEqual([path.name for path in env.parent.iterdir()], [".env.home"])

    def _updates_off(self, *, status=404, run_error=None):
        """Order of what `updates-off` does, its output, and the file it leaves."""
        env, patched = self._home_file("MOBILE_UPDATES_ENABLED=true\n")
        seen = []

        def run(command):
            seen.append((command, env.read_text(), os.environ.get("MOBILE_UPDATES_ENABLED")))
            if run_error:
                raise run_error

        def ask():
            seen.append("asked")
            return status, b""

        out = io.StringIO()
        with (
            patched,
            patch.dict(os.environ, {"MOBILE_UPDATES_ENABLED": "true"}),
            patch.object(
                home_lab, "parse_args", return_value=argparse.Namespace(action="updates-off")
            ),
            patch.object(home_lab, "run", side_effect=run),
            patch.object(home_lab, "ask_updates", side_effect=ask),
            patch("sys.stdout", out),
        ):
            try:
                home_lab.main()
                error = None
            except SystemExit as exc:
                error = str(exc)
        self.assertEqual(env.read_text(), "MOBILE_UPDATES_ENABLED=false\n")
        return seen, out.getvalue(), error

    def test_updates_off_saves_recreates_only_the_backend_and_then_asks(self):
        seen, out, error = self._updates_off()
        self.assertIsNone(error)
        self.assertIn("answers 404", out)
        (command, saved, shell), asked = seen
        self.assertEqual(asked, "asked")
        self.assertEqual(saved, "MOBILE_UPDATES_ENABLED=false\n")
        self.assertIsNone(shell)  # Compose would put it before the file.
        self.assertEqual(
            command[-7:],
            ["up", "-d", "--no-deps", "--no-build", "--force-recreate", "--wait", "backend"],
        )

    def test_updates_off_never_claims_success_without_404(self):
        for status in (200, 204, 301, 503):
            _, out, error = self._updates_off(status=status)
            self.assertIn("NOT confirmed off", error)
            self.assertIn("docker stop -t 60 4velo_backend", error)
            self.assertNotIn("answers 404", out)
        failed = subprocess.CalledProcessError(1, ["docker"])
        seen, out, error = self._updates_off(run_error=failed)
        self.assertIn("NOT confirmed that fixes are off", error)
        self.assertNotIn("asked", seen)
        self.assertIn("docker stop -t 60 4velo_backend", error)
        self.assertNotIn("answers 404", out)

    def test_updates_off_says_what_to_do_when_the_setting_cannot_be_saved(self):
        env, patched = self._home_file("MOBILE_UPDATES_ENABLED=true\n")
        full = OSError(28, "No space left on device")
        with (
            patched,
            patch.object(home_lab.tempfile, "mkstemp", side_effect=full),
            patch.object(home_lab, "run") as run,
        ):
            with self.assertRaises(SystemExit) as caught:
                home_lab.updates_off()
        message = str(caught.exception)  # A text, so the exit code is 1.
        for part in ("NOT saved", "still", "No space left", "docker stop -t 60 4velo_backend"):
            self.assertIn(part, message)
        run.assert_not_called()
        self.assertEqual(env.read_text(), "MOBILE_UPDATES_ENABLED=true\n")

    def test_every_address_of_the_app_is_published_or_a_known_exception(self):
        self.assertEqual(app_server_paths.serve_routes(), home_lab.SERVE_ROUTES)
        self.assertEqual(app_server_paths.problems(), [])

    def test_migrate_action_runs_the_guard_before_touching_compose(self):
        order = []
        with (
            patch.object(home_lab, "require_environment"),
            patch.object(home_lab, "guard_legacy_database", side_effect=lambda: order.append("g")),
            patch.object(home_lab, "apply_migrations", side_effect=lambda: order.append("m")),
            patch.object(
                home_lab, "parse_args", return_value=home_lab.argparse.Namespace(action="migrate")
            ),
        ):
            home_lab.main()
        self.assertEqual(order, ["g", "m"])

    def test_compose_requires_migration_ack_and_templates_provide_it(self):
        base = home_lab.BASE_COMPOSE_FILE.read_text(encoding="utf-8")
        self.assertIn("${DB_PGDATA_MIGRATED:?", base)
        self.assertIn("HOME_LAB.md", base.split("${DB_PGDATA_MIGRATED:?", 1)[1].split("}", 1)[0])
        for template in (home_lab.ENV_TEMPLATE, home_lab.ROOT / ".env.example"):
            self.assertRegex(template.read_text(encoding="utf-8"), r"(?m)^DB_PGDATA_MIGRATED=1$")
        rendered = home_lab.render_environment(home_lab.ENV_TEMPLATE.read_text(encoding="utf-8"))
        self.assertRegex(rendered, r"(?m)^DB_PGDATA_MIGRATED=1$")

    def test_compose_mounts_volume_exactly_at_image_pgdata_with_pinned_digest(self):
        base = home_lab.BASE_COMPOSE_FILE.read_text(encoding="utf-8")
        self.assertIn(f"pgdata_ha:{home_lab.DB_DATA_PATH}", base)
        self.assertNotIn("/var/lib/postgresql/data", base)
        for path in (home_lab.BASE_COMPOSE_FILE, home_lab.HOME_COMPOSE_FILE):
            for line in path.read_text(encoding="utf-8").splitlines():
                if "timescale/timescaledb-ha" in line and "image:" in line:
                    self.assertRegex(line, r":pg15-[\w.-]+@sha256:[0-9a-f]{64}$")

    def test_render_environment_replaces_all_secret_placeholders(self):
        rendered = home_lab.render_environment(home_lab.ENV_TEMPLATE.read_text())
        self.assertNotIn("GENERATE_WITH_HOME_LAB_INIT", rendered)
        self.assertIn("TELEMETRY_INGEST_JWT_REQUIRED=1", rendered)
        self.assertIn("TELEMETRY_INGEST_AUDIENCE_REQUIRED=1", rendered)
        self.assertIn("TELEMETRY_INGEST_QUEUE=0", rendered)
        self.assertIn("APP_DB_USER=4velo_runtime", rendered)
        self.assertIn("RLS_RUNTIME_ROLE_GUARD=1", rendered)
        values = dict(
            line.split("=", 1)
            for line in rendered.splitlines()
            if line and not line.startswith("#")
        )
        self.assertGreaterEqual(len(values["SECRET_KEY"]), 64)
        self.assertGreaterEqual(len(values["ADMIN_PASSWORD"]), 20)
        self.assertNotEqual(values["ADMIN_PASSWORD"], values["DB_PASSWORD"])
        self.assertNotEqual(values["SECRET_KEY"], values["TELEMETRY_INGEST_JWT_SECRET"])
        self.assertEqual(len(decode_key(values["BACKUP_ENCRYPTION_KEY"])), 32)
        self.assertNotEqual(values["BACKUP_ENCRYPTION_KEY"], values["SECRET_KEY"])
        self.assertNotEqual(
            values["BACKUP_ENCRYPTION_KEY"], values["TELEMETRY_INGEST_JWT_SECRET"]
        )

    def test_home_override_enforces_pilot_ack_shared_signing_key_and_runtime_db_role(self):
        content = home_lab.HOME_COMPOSE_FILE.read_text(encoding="utf-8")
        self.assertIn('TELEMETRY_INGEST_QUEUE: "0"', content)
        self.assertIn('TELEMETRY_INGEST_AUDIENCE_REQUIRED: "1"', content)
        self.assertIn('TELEMETRY_INGEST_JWT_REQUIRED: "1"', content)
        self.assertIn(
            "TELEMETRY_INGEST_JWT_SECRET: ${TELEMETRY_INGEST_JWT_SECRET:?err_TELEMETRY_INGEST_JWT_SECRET_not_set}",
            content,
        )
        self.assertIn(
            "ADMIN_PASSWORD: ${ADMIN_PASSWORD:?err_ADMIN_PASSWORD_not_set}",
            content,
        )
        self.assertIn("db_runtime_role_init:", content)
        self.assertIn("NOSUPERUSER NOBYPASSRLS", content)
        self.assertIn('RLS_RUNTIME_ROLE_GUARD: "1"', content)
        self.assertIn("backend_migrate:", content)
        self.assertNotIn("MIGRATION_DATABASE_URL:", content)
        self.assertIn("APP_DB_USER:-4velo_runtime", content)

    def test_privileged_bootstrap_owns_postgis_extension_before_runtime_role(self):
        home = home_lab.HOME_COMPOSE_FILE.read_text(encoding="utf-8")
        extension = "CREATE EXTENSION IF NOT EXISTS postgis;"
        role = "CREATE ROLE %I LOGIN PASSWORD %L NOSUPERUSER NOBYPASSRLS NOREPLICATION"
        self.assertIn(extension, home)
        self.assertIn(role, home)
        self.assertLess(home.index(extension), home.index(role))

        # Compose must defer these variables to /bin/bash inside the init
        # container. A single dollar is interpolated by Compose before the
        # service-level environment exists, which can silently blank PGUSER
        # or APP_DB_PASSWORD on a fresh bootstrap.
        self.assertIn('--set=app_user="$$APP_DB_USER"', home)
        self.assertIn('--set=app_password="$$APP_DB_PASSWORD"', home)
        self.assertIn('--set=admin_user="$$PGUSER"', home)

        telemetry_lifecycle = (
            home_lab.ROOT / "telemetry" / "lifecycle.py"
        ).read_text(encoding="utf-8")
        self.assertIn("assert_schema_ready", telemetry_lifecycle)
        for ddl_token in ("CREATE TABLE", "ALTER TABLE", "CREATE INDEX", "create_hypertable"):
            self.assertNotIn(ddl_token, telemetry_lifecycle)

        telemetry_bootstrap = (
            home_lab.ROOT / "telemetry" / "schema_bootstrap.py"
        ).read_text(encoding="utf-8")
        self.assertIn("bootstrap_schema", telemetry_bootstrap)

    def test_pilot_core_ports_replace_base_bindings_with_loopback_only(self):
        content = home_lab.HOME_COMPOSE_FILE.read_text(encoding="utf-8")
        self.assertEqual(content.count("ports: !override"), 5)
        for port in (5432, 6379, 8000, 8001, 3001):
            self.assertIn(f'127.0.0.1:{port}:', content)

    def test_production_django_transport_hardening_is_fail_closed(self):
        settings = (home_lab.ROOT / "backend" / "core" / "settings.py").read_text(encoding="utf-8")
        self.assertIn('SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")', settings)
        self.assertIn("SECURE_SSL_REDIRECT = not DEBUG", settings)
        self.assertIn("SECURE_HSTS_INCLUDE_SUBDOMAINS = not DEBUG", settings)
        self.assertIn("SESSION_COOKIE_SECURE = not DEBUG", settings)
        self.assertIn("CSRF_COOKIE_SECURE = not DEBUG", settings)

    def test_initialize_creates_private_environment_file(self):
        with tempfile.TemporaryDirectory() as folder:
            env = Path(folder) / ".env.home"
            with patch.object(home_lab, "ENV_FILE", env):
                home_lab.initialize()

            self.assertTrue(env.is_file())
            if os.name == "posix":
                self.assertEqual(env.stat().st_mode & 0o777, 0o600)

    def test_initialize_refuses_to_overwrite_environment(self):
        with tempfile.TemporaryDirectory() as folder:
            env = Path(folder) / ".env.home"
            env.write_text("existing")
            with patch.object(home_lab, "ENV_FILE", env), self.assertRaises(SystemExit):
                home_lab.initialize()
            self.assertEqual(env.read_text(), "existing")

    def test_validate_pilot_configuration_accepts_initialized_fail_closed_env(self):
        with tempfile.TemporaryDirectory() as folder:
            env = Path(folder) / ".env.home"
            env.write_text(
                home_lab.render_environment(home_lab.ENV_TEMPLATE.read_text()),
                encoding="utf-8",
            )
            with patch.object(home_lab, "ENV_FILE", env):
                result = home_lab.validate_pilot_configuration()

        self.assertTrue(result["telemetry_jwt_required"])
        self.assertTrue(result["telemetry_audience_required"])
        self.assertEqual(result["telemetry_ack_mode"], "direct-db")
        self.assertTrue(result["runtime_db_role_separated"])
        self.assertTrue(result["admin_password_configured"])
        self.assertTrue(result["backup_encryption_key_valid"])

    def test_validate_pilot_configuration_rejects_unsafe_queue_mode(self):
        with tempfile.TemporaryDirectory() as folder:
            env = Path(folder) / ".env.home"
            rendered = home_lab.render_environment(home_lab.ENV_TEMPLATE.read_text())
            env.write_text(
                rendered.replace("TELEMETRY_INGEST_QUEUE=0", "TELEMETRY_INGEST_QUEUE=1"),
                encoding="utf-8",
            )
            with patch.object(home_lab, "ENV_FILE", env), self.assertRaises(SystemExit):
                home_lab.validate_pilot_configuration()

    def test_validate_pilot_configuration_rejects_uninitialized_secrets(self):
        with tempfile.TemporaryDirectory() as folder:
            env = Path(folder) / ".env.home"
            env.write_text(home_lab.ENV_TEMPLATE.read_text(), encoding="utf-8")
            with patch.object(home_lab, "ENV_FILE", env), self.assertRaises(SystemExit):
                home_lab.validate_pilot_configuration()

    def test_checked_out_commit_rejects_dirty_checkout(self):
        with patch.object(
            home_lab,
            "run_capture",
            side_effect=["a" * 40 + "\n", " M scripts/home_lab.py\n"],
        ), self.assertRaises(SystemExit):
            home_lab.checked_out_commit()

    def test_apply_migrations_uses_dedicated_bootstrap_services(self):
        with patch.object(home_lab, "require_environment"), patch.object(
            home_lab, "run"
        ) as run_mock:
            home_lab.apply_migrations()

        commands = [call.args[0] for call in run_mock.call_args_list]
        self.assertEqual(len(commands), 2)
        for command in commands:
            self.assertIn("--profile", command)
            self.assertIn("bootstrap", command)
        self.assertEqual(commands[0][-4:], ["run", "--rm", "--build", "backend_migrate"])
        self.assertEqual(commands[1][-4:], ["run", "--rm", "--build", "telemetry_migrate"])

    def test_check_migrations_uses_django_non_mutating_check(self):
        with patch.object(home_lab, "require_environment"), patch.object(
            home_lab, "run"
        ) as run_mock:
            home_lab.check_migrations()

        self.assertEqual(
            run_mock.call_args.args[0][-5:],
            ["python", "manage.py", "migrate", "--check", "--no-input"],
        )

    def test_home_panel_asks_its_own_address_for_the_api(self):
        home = home_lab.HOME_COMPOSE_FILE.read_text(encoding="utf-8")
        panel = home.split("\n  global_admin:\n", 1)[1]
        self.assertIn("\n        - VITE_API_URL=/api\n", panel)
        template = "infrastructure/home/admin-nginx.conf.template"
        self.assertIn(f"./{template}:/etc/nginx/conf.d/default.conf.template:ro", panel)
        self.assertIn('\n      - "127.0.0.1:3001:80"', panel)

        nginx = (home_lab.ROOT / template).read_text(encoding="utf-8")
        api = nginx.split("location /api/ {", 1)[1].split("}", 1)[0]
        # Looked up again after the backend is recreated; no path, so the request is unchanged.
        self.assertIn("resolver 127.0.0.11 valid=10s;", api)
        self.assertIn("set $backend http://backend:8000;", api)
        self.assertIn("proxy_pass $backend;", api)
        self.assertIn("proxy_set_header X-Forwarded-Proto https;", api)
        self.assertIn("proxy_set_header Host 127.0.0.1;", api)
        # Only the API: the Django admin and the rest of the backend stay unreachable.
        locations = re.findall(r"location\s+(?:=\s+)?(\S+)\s*\{", nginx)
        self.assertEqual(
            locations,
            ["/api/docs/", "/api/schema/", "/api/", "/assets/", "/index.html", "/", "/50x.html"],
        )
        for path in home_lab.PANEL_CLOSED_PATHS:
            closed = nginx.split(f"location {path} {{", 1)[1].split("}", 1)[0]
            self.assertEqual(closed.strip(), "return 404;")
        self.assertEqual(nginx.count("proxy_pass "), 1)
        # The image itself (Railway, main compose file) does not pass anything on.
        image = (home_lab.ROOT / "admin" / "nginx.conf.template").read_text(encoding="utf-8")
        self.assertNotIn("proxy_pass", image)

    def test_home_panel_answers_only_to_the_names_of_this_computer(self):
        nginx = (home_lab.ROOT / "infrastructure/home/admin-nginx.conf.template").read_text(
            encoding="utf-8"
        )
        other, panel = nginx.split("\nserver {\n")[1:]
        self.assertEqual(
            [line.strip() for line in other.split("}\n", 1)[0].splitlines() if line.strip()],
            [
                "listen ${PORT} default_server;",
                "server_name _;",
                "access_log /var/log/nginx/access.log path_only;",
                "return 444;",
            ],
        )
        self.assertIn("server_name localhost 127.0.0.1;", panel)
        self.assertNotIn("default_server", panel)

    def test_home_panel_logs_no_query(self):
        nginx = (home_lab.ROOT / "infrastructure/home/admin-nginx.conf.template").read_text(
            encoding="utf-8"
        )
        # One format, used by every server; none of its variables holds the query.
        (name, form), = re.findall(r"log_format (\S+) '([^']*)';", nginx)
        self.assertEqual(
            set(re.findall(r"\$(\w+)", form)),
            {"remote_addr", "time_local", "request_method", "uri", "status", "body_bytes_sent"},
        )
        logs = re.findall(r"access_log ([^;]+);", nginx)
        self.assertEqual(logs, [f"/var/log/nginx/access.log {name}"] * 2)
        for server in nginx.split("\nserver {\n")[1:]:
            self.assertIn("access_log ", server.split("location", 1)[0])
        # A message about a backend that does not answer would hold the whole address.
        api = nginx.split("location /api/ {", 1)[1].split("}", 1)[0]
        self.assertIn("error_log /var/log/nginx/error.log crit;", api)

    @staticmethod
    def _panel(**changed):
        """A panel that answers as it should, apart from the given answers."""

        def ask(path, host):
            if host not in home_lab.PANEL_HOSTS:
                return changed.get("foreign")
            if path in home_lab.PANEL_CLOSED_PATHS:
                return changed.get("closed", (404, "text/html", ""))
            if "?" in path:
                return changed.get("query", (301, "text/html", path.replace("?", "/?")))
            return changed.get(host, (200, "application/json", ""))

        return patch.object(home_lab, "ask_panel", side_effect=ask)

    def test_check_of_the_panel(self):
        with self._panel():
            home_lab.check_panel_api()
        page = (200, "text/html", "")
        for changed, message in (
            ({"127.0.0.1:3001": page}, "does not reach the API"),
            ({"localhost:3001": None}, "does not reach the API"),
            ({"query": (301, "text/html", "/api/users/tenants/public/")}, "changes the address"),
            ({"closed": page}, "must answer 404"),
            ({"foreign": page}, "answers a foreign host name"),
        ):
            with self.subTest(changed=changed), self._panel(**changed):
                with self.assertRaises(SystemExit) as refused:
                    home_lab.check_panel_api()
                self.assertIn(message, str(refused.exception))

    def test_health_contract_includes_global_admin_http_surface(self):
        self.assertIn(
            ("global_admin", "http://127.0.0.1:3001/"),
            home_lab.HEALTH_ENDPOINTS,
        )

    def test_runtime_dependency_check_proves_postgres_redis_and_celery(self):
        outputs = [
            "/var/run/postgresql:5432 - accepting connections\n",
            "PONG\n",
            "->  celery@worker: OK\n        pong\n",
        ]
        with patch.object(home_lab, "require_environment"), patch.object(
            home_lab, "run_capture", side_effect=outputs
        ) as capture:
            result = home_lab.check_runtime_dependencies()

        self.assertEqual(
            result,
            {
                "postgres": "accepting_connections",
                "redis": "PONG",
                "celery_worker": "pong",
            },
        )
        commands = [call.args[0] for call in capture.call_args_list]
        self.assertIn("pg_isready", " ".join(commands[0]))
        self.assertEqual(commands[1][-2:], ["redis-cli", "ping"])
        self.assertIn("celery_worker", commands[2])
        self.assertIn("inspect", commands[2])
        self.assertIn("ping", commands[2])

    def test_runtime_dependency_check_fails_closed_without_celery_pong(self):
        outputs = [
            "/var/run/postgresql:5432 - accepting connections\n",
            "PONG\n",
            "Error: No nodes replied within time constraint\n",
        ]
        with patch.object(home_lab, "require_environment"), patch.object(
            home_lab, "run_capture", side_effect=outputs
        ), self.assertRaises(SystemExit):
            home_lab.check_runtime_dependencies()

    def test_cold_start_smoke_prints_bounded_diagnostics_on_compose_failure(self):
        failure = home_lab.subprocess.CalledProcessError(1, ["docker", "compose", "up"])
        with (
            patch.object(home_lab, "require_environment"),
            patch.object(home_lab, "guard_legacy_database"),
            patch.object(home_lab, "checked_out_commit", return_value="e" * 40),
            patch.object(home_lab, "validate_pilot_configuration", return_value={}),
            patch.object(home_lab, "run", side_effect=[None, None, None, None, failure]),
            patch.object(home_lab, "print_startup_diagnostics") as diagnostics,
            self.assertRaises(home_lab.subprocess.CalledProcessError),
        ):
            home_lab.cold_start_smoke()

        diagnostics.assert_called_once_with()

    def test_startup_diagnostics_are_bounded_to_status_and_telemetry_logs(self):
        with patch.object(home_lab, "run") as run_mock:
            home_lab.print_startup_diagnostics()

        commands = [call.args[0] for call in run_mock.call_args_list]
        self.assertEqual(commands[0][-1], "ps")
        self.assertEqual(
            commands[1][-5:],
            ["logs", "--no-color", "--tail", "120", "telemetry"],
        )
        self.assertTrue(all(call.kwargs["check"] is False for call in run_mock.call_args_list))

    def test_cold_start_smoke_writes_exact_sha_secret_free_evidence(self):
        with tempfile.TemporaryDirectory() as folder:
            evidence_dir = Path(folder) / "evidence"
            configuration = {
                "telemetry_jwt_required": True,
                "telemetry_audience_required": True,
                "telemetry_ack_mode": "direct-db",
                "rls_runtime_role_guard": True,
                "demo_seed": False,
                "runtime_db_role_separated": True,
                "admin_password_configured": True,
                "backup_encryption_key_valid": True,
            }
            dependencies = {
                "postgres": "accepting_connections",
                "redis": "PONG",
                "celery_worker": "pong",
            }
            with (
                patch.object(home_lab, "require_environment"),
                patch.object(home_lab, "guard_legacy_database"),
                patch.object(home_lab, "checked_out_commit", return_value="d" * 40),
                patch.object(
                    home_lab,
                    "validate_pilot_configuration",
                    return_value=configuration,
                ),
                patch.object(home_lab, "run") as run_mock,
                patch.object(home_lab, "check_health"),
                patch.object(home_lab, "check_migrations"),
                patch.object(
                    home_lab,
                    "check_runtime_dependencies",
                    return_value=dependencies,
                ),
                patch.object(home_lab, "EVIDENCE_DIR", evidence_dir),
                patch("builtins.print") as print_mock,
            ):
                report_path = home_lab.cold_start_smoke()

            report = json.loads(report_path.read_text(encoding="utf-8"))
            self.assertEqual(report["overall_status"], "PASS")
            self.assertEqual(report["gate"], "t90-dev-env-ready")
            self.assertEqual(report["git_commit"], "d" * 40)
            self.assertEqual(report["migrations"], "no_pending")
            self.assertEqual(report["runtime_dependencies"], dependencies)
            self.assertFalse(report["persistent_volumes_deleted"])

            commands = [call.args[0] for call in run_mock.call_args_list]
            self.assertEqual(commands[0][-2:], ["down", "--remove-orphans"])
            self.assertNotIn("-v", commands[0])
            self.assertEqual(commands[1][-2:], ["config", "--quiet"])
            self.assertEqual(commands[2][-4:], ["run", "--rm", "--build", "backend_migrate"])
            self.assertIn("bootstrap", commands[2])
            self.assertEqual(commands[3][-4:], ["run", "--rm", "--build", "telemetry_migrate"])
            self.assertIn("bootstrap", commands[3])
            self.assertEqual(commands[4][-4:], ["up", "-d", "--build", "--wait"])
            printed = [call.args[0] for call in print_mock.call_args_list]
            self.assertEqual(printed[-1], "DEV ENV READY")

            serialized = report_path.read_text(encoding="utf-8")
            self.assertNotIn("SECRET_KEY", serialized)
            self.assertNotIn("ADMIN_PASSWORD", serialized)
            self.assertNotIn("TELEMETRY_INGEST_JWT_SECRET", serialized)

    def test_operator_gate_writes_commit_bound_secret_free_evidence(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            backup_path = root / "4velo-home-test.dump.enc"
            backup_path.write_bytes(b"encrypted")
            evidence_dir = root / "evidence"
            configuration = {
                "telemetry_jwt_required": True,
                "telemetry_audience_required": True,
                "telemetry_ack_mode": "direct-db",
                "rls_runtime_role_guard": True,
                "demo_seed": False,
                "runtime_db_role_separated": True,
                "admin_password_configured": True,
                "backup_encryption_key_valid": True,
            }
            with (
                patch.object(home_lab, "require_environment"),
                patch.object(home_lab, "checked_out_commit", return_value="b" * 40),
                patch.object(home_lab, "validate_pilot_configuration", return_value=configuration),
                patch.object(home_lab, "run"),
                patch.object(home_lab, "check_health"),
                patch.object(home_lab, "check_migrations"),
                patch.object(home_lab, "backup", return_value=backup_path),
                patch.object(home_lab, "file_sha256", return_value="c" * 64),
                patch.object(home_lab, "verify_restore"),
                patch.object(home_lab, "EVIDENCE_DIR", evidence_dir),
            ):
                report_path = home_lab.operator_gate()

            report = json.loads(report_path.read_text(encoding="utf-8"))
            self.assertEqual(report["overall_status"], "PASS")
            self.assertEqual(report["git_commit"], "b" * 40)
            self.assertEqual(report["backup_sha256"], "c" * 64)
            self.assertTrue(report["isolated_restore_verified"])
            serialized = report_path.read_text(encoding="utf-8")
            self.assertNotIn("SECRET_KEY", serialized)
            self.assertNotIn("ADMIN_PASSWORD", serialized)
            self.assertNotIn("TELEMETRY_INGEST_JWT_SECRET", serialized)

    def test_grant_runtime_role_reapplies_acl_free_restore_permissions(self):
        with patch.object(home_lab, "home_env_value", return_value="4velo_runtime"), patch.object(
            home_lab, "run"
        ) as run_mock:
            home_lab.grant_runtime_role("4velo_restore_check")

        command = run_mock.call_args.args[0]
        self.assertEqual(command[-2:], ["4velo_restore_check", "4velo_runtime"])
        grant_script = command[-4]
        self.assertIn("GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES", grant_script)
        self.assertIn("ALTER DEFAULT PRIVILEGES", grant_script)

    def test_restore_backup_reapplies_runtime_grants_after_success(self):
        class FakeProcess:
            def __init__(self):
                self.stdin = io.BytesIO()

            def wait(self):
                return 0

            def poll(self):
                return 0

            def terminate(self):
                pass

            def kill(self):
                pass

        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder) / "backup.dump.enc"
            source.write_bytes(b"encrypted")
            with (
                patch.object(home_lab, "require_environment"),
                patch.object(home_lab, "validate_backup", return_value=source),
                patch.object(home_lab, "home_env_value", return_value="test-key"),
                patch.object(home_lab.subprocess, "Popen", return_value=FakeProcess()),
                patch.object(home_lab, "decrypt_file_to_stream"),
                patch.object(home_lab, "verify_file"),
                patch.object(home_lab, "create_restore_database"),
                patch.object(home_lab, "grant_runtime_role") as grant_mock,
            ):
                home_lab.restore_backup(source)

        grant_mock.assert_called_once_with(home_lab.RECOVERY_DATABASE)

    def test_backup_and_prune_without_confirmation_remove_nothing(self):
        @contextmanager
        def snapshot(database):
            yield "snapshot", []

        with tempfile.TemporaryDirectory() as folder:
            old = [self._stamped(folder, days) for days in (90, 80, 70, 60)]
            for path in old:
                path.write_bytes(b"encrypted")
            with (
                patch.object(home_lab, "BACKUP_DIR", Path(folder)),
                patch.object(home_lab, "require_environment"),
                patch.object(home_lab, "held_snapshot", snapshot),
                patch.object(
                    home_lab, "dump_database", side_effect=lambda path, _: path.write_bytes(b"new")
                ),
                patch.object(home_lab, "check_artifact"),
                patch.object(
                    home_lab, "write_manifest", side_effect=lambda path, *_: path.write_bytes(b"m")
                ),
                patch.object(home_lab, "manifest_records", return_value={"ride 1 x"}),
            ):
                home_lab.backup()
                self.assertEqual(len(home_lab.prune_backups()), 2)
            self.assertTrue(all(path.exists() for path in old))

    def test_a_copy_that_does_not_match_its_manifest_cannot_be_checked(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "4velo-home-a.dump.enc"
            path.write_bytes(b"changed since")
            manifest = {"sha256": "of the original", "lines": ["ride 1 x", "receipts 1 y"]}
            with patch.object(home_lab, "read_manifest", return_value=manifest):
                self.assertIsNone(home_lab.manifest_records(path))
                manifest["sha256"] = home_lab.file_sha256(path)
                self.assertEqual(home_lab.manifest_records(path), {"ride 1 x"})
            # An unreadable file, or a record in an earlier format, is not an error.
            with patch.object(home_lab, "read_manifest", return_value=["ride 1 x"]):
                self.assertIsNone(home_lab.manifest_records(path))
            with (
                patch.object(home_lab, "read_manifest", return_value=manifest),
                patch.object(home_lab, "file_sha256", side_effect=OSError("unreadable")),
            ):
                self.assertIsNone(home_lab.manifest_records(path))

    def test_restore_command_refuses_the_verification_database(self):
        args = argparse.Namespace(
            action="restore", path=Path("b.dump.enc"), database=home_lab.RECOVERY_DATABASE
        )
        with (
            patch.object(home_lab, "parse_args", return_value=args),
            patch.object(home_lab, "restore_backup") as restore,
            self.assertRaises(SystemExit),
        ):
            home_lab.main()
        restore.assert_not_called()

    def test_drop_database_compares_with_the_live_database(self):
        with patch.object(home_lab, "run") as run:
            home_lab.drop_database("4velo_restore_check")
        self.assertIn('[ "$1" != "$POSTGRES_DB" ]', run.call_args.args[0][-3])

    def test_failed_backup_removes_only_what_it_wrote(self):
        with tempfile.TemporaryDirectory() as folder:
            backup_dir = Path(folder)
            old = backup_dir / "4velo-home-old.dump.enc"
            old.write_bytes(b"encrypted")
            os.utime(old, (0, 0))

            @contextmanager
            def snapshot(database):
                yield "snapshot", []

            with (
                patch.object(home_lab, "require_environment"),
                patch.object(home_lab, "home_env_value", return_value="value"),
                patch.object(home_lab, "BACKUP_DIR", backup_dir),
                patch.object(home_lab, "held_snapshot", snapshot),
                patch.object(
                    home_lab, "dump_database", side_effect=lambda path, _: path.write_bytes(b"new")
                ),
                patch.object(home_lab, "check_artifact", side_effect=RuntimeError("damaged")),
                self.assertRaises(RuntimeError),
            ):
                home_lab.backup()

            # The lock file of the backup stays; it holds nothing.
            self.assertEqual([p for p in backup_dir.iterdir() if p.name != ".backup.lock"], [old])

    def test_data_differences_names_changed_missing_and_lagging_rows(self):
        recorded = ["ride 1 aa", "points 1 n=3 x", "receipts 1 n=1 y", "sequence public.s 5"]
        self.assertEqual(home_lab.data_differences(recorded, recorded), [])
        self.assertEqual(
            home_lab.data_differences(recorded, recorded[:3] + ["sequence public.s 9"]), []
        )
        self.assertEqual(
            home_lab.data_differences(recorded, ["ride 1 bb", recorded[2], "sequence public.s 4"]),
            ["points 1", "ride 1", "sequence public.s"],
        )

    def test_verify_restore_passes_only_matching_rides_of_the_same_file(self):
        cases = (
            (["ride 1 restored"], {"sha256": "s", "lines": ["ride 1 recorded"]}, "ride 1"),
            (["ride 1 restored"], None, "NOT VERIFIED"),
            (["ride 1 restored"], {"sha256": "other", "lines": []}, "another file"),
            ([], {"sha256": "s", "lines": []}, "0 rides"),
        )
        for restored, manifest, message in cases:

            @contextmanager
            def snapshot(database, restored=restored):
                yield "snapshot", restored

            with (
                patch.object(home_lab, "require_environment"),
                patch.object(home_lab, "validate_backup", return_value=Path("b.dump.enc")),
                patch.object(home_lab, "read_manifest", return_value=manifest),
                patch.object(home_lab, "file_sha256", return_value="s"),
                patch.object(home_lab, "restore_backup"),
                patch.object(home_lab, "held_snapshot", snapshot),
                patch.object(home_lab, "drop_database"),
                self.assertRaises(SystemExit) as failure,
            ):
                home_lab.verify_restore(Path("b.dump.enc"))
            self.assertIn(message, str(failure.exception))

    def test_restore_checks_the_file_before_it_touches_any_database(self):
        with (
            patch.object(home_lab, "require_environment"),
            patch.object(home_lab, "validate_backup", return_value=Path("b.dump.enc")),
            patch.object(home_lab, "home_env_value", return_value="key"),
            patch.object(home_lab, "verify_file", side_effect=ValueError("damaged")),
            patch.object(home_lab, "create_restore_database") as create,
            patch.object(home_lab, "drop_database") as drop,
            self.assertRaises(ValueError),
        ):
            home_lab.restore_backup(Path("b.dump.enc"), "kept")
        create.assert_not_called()
        drop.assert_not_called()

    def test_restore_that_cannot_create_its_database_removes_nothing(self):
        refused = home_lab.subprocess.CalledProcessError(1, "createdb")
        with (
            patch.object(home_lab, "require_environment"),
            patch.object(home_lab, "validate_backup", return_value=Path("b.dump.enc")),
            patch.object(home_lab, "home_env_value", return_value="key"),
            patch.object(home_lab, "verify_file"),
            patch.object(home_lab, "run", side_effect=refused) as run,
            patch.object(home_lab, "drop_database") as drop,
        ):
            for name in ("4velo_home_after_deploy", "postgres", "x; drop"):
                with self.assertRaises(SystemExit):
                    home_lab.restore_backup(Path("b.dump.enc"), name)
        drop.assert_not_called()
        run.assert_called_once()
        # The live name is compared where Compose set it, not with the text of .env.home.
        command = run.call_args.args[0]
        self.assertIn('[ "$1" != "$POSTGRES_DB" ]', command[-4])
        self.assertEqual(command[-2:], ["4velo_home_after_deploy", "new"])

    def test_validate_backup_accepts_encrypted_artifact_only(self):
        with tempfile.TemporaryDirectory() as folder:
            folder_path = Path(folder)
            with self.assertRaises(SystemExit):
                home_lab.validate_backup(folder_path / "missing.dump.enc")

            plaintext = folder_path / "backup.dump"
            plaintext.write_bytes(b"plaintext")
            with self.assertRaises(SystemExit):
                home_lab.validate_backup(plaintext)

            encrypted = folder_path / "backup.dump.enc"
            encrypted.write_bytes(b"encrypted")
            self.assertEqual(home_lab.validate_backup(encrypted), encrypted.resolve())

    @staticmethod
    def _stamped(folder, days, second=0):
        taken = time.gmtime(time.time() - days * 24 * 60 * 60 - second)
        return Path(folder) / f"4velo-home-{time.strftime('%Y%m%d-%H%M%S', taken)}.dump.enc"

    def _prune(self, backups, **options):
        """backups: (label, age in days, rides or records or None). Returns the labels kept."""
        with tempfile.TemporaryDirectory() as folder:
            backup_dir = Path(folder)
            paths, records = {}, {}
            for position, (label, days, held) in enumerate(backups):
                # Listed later means newer among equal ages; the file date says nothing.
                path = self._stamped(folder, days, second=len(backups) - position)
                path.write_bytes(b"encrypted")
                paths[label] = path
                if isinstance(held, int):
                    held = {f"ride {number} same" for number in range(held)}
                records[path.name] = held
            unrelated = backup_dir / "manual.dump.enc"
            unnamed = backup_dir / "4velo-home-copy.dump.enc"
            for path in (unrelated, unnamed):
                path.write_bytes(b"encrypted")
                os.utime(path, (0, 0))
            with (
                patch.object(home_lab, "BACKUP_DIR", backup_dir),
                patch.object(home_lab, "manifest_records", lambda path: records[path.name]),
            ):
                home_lab.prune_backups(delete=True, **options)
            self.assertTrue(unrelated.exists())
            self.assertTrue(unnamed.exists())
            return {label for label, path in paths.items() if path.exists()}

    def test_prune_removes_only_old_checked_backups_beyond_the_last_three(self):
        backups = [("legacy", 99, None), ("a", 90, 5), ("b", 80, 5), ("c", 70, 5), ("d", 60, 6)]
        self.assertEqual(self._prune(backups), {"b", "c", "d", "legacy"})
        self.assertEqual(self._prune(backups[1:4]), {"a", "b", "c"})

    def test_prune_keeps_everything_after_an_empty_or_smaller_backup(self):
        old = [("a", 90, 5), ("b", 80, 5), ("c", 70, 5), ("d", 60, 5)]
        for rides in (0, 4):
            self.assertEqual(self._prune([*old, ("new", 0, rides)]), {"a", "b", "c", "d", "new"})
        self.assertEqual(self._prune([("legacy", 99, None), ("new", 0, 0)]), {"legacy", "new"})

    def test_prune_keeps_a_copy_with_rides_the_newest_does_not_hold(self):
        poor = [("p1", 0, 2), ("p2", 0, 2), ("p3", 0, 2)]
        self.assertIn("full", self._prune([("full", 31, 5), *poor]))
        # As many rides, but one of them is another one or is written differently.
        for changed in ("ride 9 same", "ride 1 other"):
            later = [(name, 0, {"ride 0 same", changed}) for name in ("p1", "p2", "p3")]
            self.assertIn("full", self._prune([("full", 31, 2), *later]))

    def test_prune_compares_points_only_while_the_live_database_keeps_them(self):
        full = {"ride 1 same", "points 1 n=9 all"}
        poor = [(name, 0, {"ride 1 same", "points 1 n=2 less"}) for name in ("p1", "p2", "p3")]
        self.assertIn("full", self._prune([("full", 5, full), *poor], retention_days=1))
        self.assertNotIn("full", self._prune([("full", 31, full), *poor]))

    def test_prune_never_removes_a_backup_without_a_manifest(self):
        backups = [("legacy", 99, None), ("a", 0, 5), ("b", 0, 5), ("c", 0, 5), ("d", 0, 5)]
        self.assertIn("legacy", self._prune(backups))

    def test_parse_compose_ps_accepts_json_array(self):
        output = '[{"Service":"db","State":"running"},{"Service":"redis","State":"running"}]'
        self.assertEqual(
            [row["Service"] for row in home_lab.parse_compose_ps(output)], ["db", "redis"]
        )

    def test_parse_compose_ps_accepts_json_lines(self):
        output = '{"Service":"db","State":"running"}\n{"Service":"redis","State":"running"}'
        self.assertEqual(
            [row["Service"] for row in home_lab.parse_compose_ps(output)], ["db", "redis"]
        )

    @staticmethod
    def _valid_recovery_snapshot():
        return {
            "tenants": [{"id": "a"}, {"id": "b"}],
            "users": [
                {"role": "TENANT_ADMIN"},
                {"role": "ATHLETE"},
                {"role": "TENANT_ADMIN"},
                {"role": "ATHLETE"},
            ],
            "departments": [{"name": "a"}, {"name": "b"}],
            "memberships": [{}, {}, {}, {}],
            "activities": [
                {"route_path": "SRID=4326;LINESTRING(1 1,2 2)", "route_fingerprint": "a" * 64},
                {"route_path": "SRID=4326;LINESTRING(3 3,4 4)", "route_fingerprint": "b" * 64},
            ],
            "audit_logs": [{}, {}],
            "gps_points": [
                {"external_id": "P3-RECOVERY-A", "seq": 1},
                {"external_id": "P3-RECOVERY-A", "seq": 2},
                {"external_id": "P3-RECOVERY-A", "seq": 3},
                {"external_id": "P3-RECOVERY-B", "seq": 1},
                {"external_id": "P3-RECOVERY-B", "seq": 2},
                {"external_id": "P3-RECOVERY-B", "seq": 3},
            ],
            "telemetry_receipts": [
                {
                    "point_count": 3,
                    "persisted_count": 3,
                    "dropped_privacy": 0,
                    "max_seq": 3,
                    "payload_fingerprint": "c" * 64,
                },
                {
                    "point_count": 3,
                    "persisted_count": 3,
                    "dropped_privacy": 0,
                    "max_seq": 3,
                    "payload_fingerprint": "d" * 64,
                },
            ],
            "newest_gps_epoch": 1_800_000_000.0,
        }

    def test_validate_recovery_snapshot_accepts_complete_fixture(self):
        snapshot = self._valid_recovery_snapshot()
        self.assertEqual(
            home_lab.validate_recovery_snapshot(snapshot),
            home_lab.P3_RECOVERY_EXPECTED_COUNTS,
        )

    def test_validate_recovery_snapshot_fails_closed_on_missing_business_data(self):
        snapshot = self._valid_recovery_snapshot()
        snapshot["gps_points"] = snapshot["gps_points"][:-1]
        with self.assertRaises(SystemExit):
            home_lab.validate_recovery_snapshot(snapshot)

    def test_validate_recovery_snapshot_fails_closed_on_sequence_gap(self):
        snapshot = self._valid_recovery_snapshot()
        snapshot["gps_points"][2]["seq"] = 4
        with self.assertRaises(SystemExit):
            home_lab.validate_recovery_snapshot(snapshot)

    def test_canonical_snapshot_digest_is_key_order_independent(self):
        left = {"a": 1, "b": {"c": 2}}
        right = {"b": {"c": 2}, "a": 1}
        self.assertEqual(
            home_lab.canonical_snapshot_digest(left),
            home_lab.canonical_snapshot_digest(right),
        )

    def test_home_env_value_can_use_explicit_default_for_legacy_env(self):
        with tempfile.TemporaryDirectory() as folder:
            env = Path(folder) / ".env.home"
            env.write_text("POSTGRES_DB=4velo_home\n", encoding="utf-8")
            with patch.object(home_lab, "ENV_FILE", env):
                self.assertEqual(
                    home_lab.home_env_value("APP_DB_USER", "4velo_runtime"),
                    "4velo_runtime",
                )

    def test_home_env_value_reads_requested_setting_only(self):
        with tempfile.TemporaryDirectory() as folder:
            env = Path(folder) / ".env.home"
            env.write_text("POSTGRES_DB=4velo_home\nSECRET_KEY=do-not-print\n", encoding="utf-8")
            with patch.object(home_lab, "ENV_FILE", env):
                self.assertEqual(home_lab.home_env_value("POSTGRES_DB"), "4velo_home")


class DeploymentPageTests(unittest.TestCase):
    """The rollback drill runs the Polish blocks, so the English page has to hold the same ones."""

    def _blocks(self, language):
        page = home_lab.ROOT / "docs" / language / "operations" / "HOME_LAB.md"
        return {
            name: re.sub(r"<[^<>\n]*>", "<>", script)
            for name, script in db_rollback_drill.doc_blocks(page.read_text(encoding="utf-8")).items()
        }

    def test_both_languages_hold_the_same_commands(self):
        polish = self._blocks("pl")
        self.assertEqual(
            sorted(polish),
            ["existing-clone", "existing-clone-backup", "step10", "step11", "step8", "step8-back",
             "step8-verify", "step9", "volume-restore", "volume-save"],
        )
        self.assertEqual(polish, self._blocks("en"))

    def test_the_rollback_drill_runs_for_what_it_uses_and_skips_the_rest(self):
        workflow = (home_lab.ROOT / ".github" / "workflows" / "db-rollback.yml").read_text(encoding="utf-8")
        listed = workflow[workflow.index("paths: &paths"):workflow.index("  push:")]
        patterns = re.findall(r"- '([^']+)'", listed)

        def runs(path):
            return any(
                path.startswith(pattern[:-2]) if pattern.endswith("/**") else path == pattern
                for pattern in patterns
            )

        for used in ("scripts/db_rollback_drill.py", "scripts/db_restore_drill.py", "scripts/home_lab.py",
                     "scripts/backup_crypto.py", "scripts/home_lab_ride_e2e.py", "scripts/home_backup.py",
                     "infrastructure/home/admin-nginx.conf.template", "docs/pl/operations/HOME_LAB.md",
                     "backend/users/migrations/0024_user_tokens_revoked_at.py", "docker-compose.home.yml"):
            self.assertTrue(runs(used), used)
        for unrelated in ("mobile/App.tsx", "admin/src/main.tsx", "docs/README.md"):
            self.assertFalse(runs(unrelated), unrelated)


if __name__ == "__main__":
    unittest.main()
