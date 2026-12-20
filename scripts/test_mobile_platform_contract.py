"""Fail closed on 4VELO mobile platform configuration drift."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

import app_server_paths  # noqa: E402

MOBILE = ROOT / "mobile"


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


class MobilePlatformContractTests(unittest.TestCase):
    def test_mobile_is_the_only_eas_root(self):
        self.assertFalse((ROOT / "eas.json").exists(), "root eas.json is forbidden")
        self.assertFalse((ROOT / ".easignore").exists(), "root .easignore is forbidden")
        self.assertTrue((MOBILE / "eas.json").is_file())
        self.assertTrue((MOBILE / ".easignore").is_file())

    def test_eas_profiles_have_explicit_environment_and_release_provenance(self):
        eas = json.loads(read(MOBILE / "eas.json"))
        cli = eas.get("cli", {})
        self.assertIs(cli.get("requireCommit"), True)
        self.assertEqual(cli.get("appVersionSource"), "remote")
        self.assertEqual(cli.get("version"), "24.7.0")

        build = eas.get("build", {})
        expected_env = {
            "pilot-local": "development",
            "development": "development",
            "preview": "preview",
            "production": "production",
        }
        for profile, environment in expected_env.items():
            with self.subTest(profile=profile):
                self.assertIn(profile, build)
                self.assertEqual(build[profile].get("environment"), environment)

        production = build["production"]
        self.assertEqual(production.get("distribution"), "store")
        self.assertTrue(production.get("autoIncrement"))
        self.assertNotEqual(
            production.get("android", {}).get("buildType"),
            "apk",
            "production must not silently be an installable preview APK",
        )

    def test_remote_eas_profiles_do_not_inline_backend_endpoints(self):
        eas = json.loads(read(MOBILE / "eas.json"))
        for profile in ("development", "preview", "production"):
            with self.subTest(profile=profile):
                env = eas["build"][profile].get("env", {})
                self.assertNotIn("EXPO_PUBLIC_API_URL", env)
                self.assertNotIn("EXPO_PUBLIC_TELEMETRY_URL", env)
                self.assertEqual(env.get("EXPO_PUBLIC_ENABLE_FIREBASE"), "false")

        pilot = eas["build"]["pilot-local"].get("env", {})
        self.assertEqual(pilot.get("EXPO_PUBLIC_API_URL"), "http://localhost:8000")
        self.assertEqual(pilot.get("EXPO_PUBLIC_TELEMETRY_URL"), "http://localhost:8001")

    def test_sdk55_update_command_has_explicit_channel_and_environment(self):
        package = json.loads(read(MOBILE / "package.json"))
        deploy = package.get("scripts", {}).get("deploy:mobile", "")
        self.assertIn("eas-cli@24.7.0 update", deploy)
        self.assertIn("cross-env@7.0.3 EAS_BUILD_PROFILE=production", deploy)
        self.assertIn("--channel production", deploy)
        self.assertIn("--environment production", deploy)
        self.assertIn("--clear-cache", deploy)
        self.assertNotIn("--branch production", deploy)

    def test_eas_commands_use_pinned_eas_cli_package(self):
        package = json.loads(read(MOBILE / "package.json"))
        scripts = package.get("scripts", {})
        for name in (
            "android",
            "ios",
            "build:pilot-local:android",
            "build:dev:android",
            "build:dev:ios",
            "build:preview:android",
            "build:preview:ios",
            "build:prod:android",
            "build:prod:ios",
            "deploy:mobile",
        ):
            with self.subTest(script=name):
                command = scripts.get(name, "")
                self.assertIn("pnpm dlx eas-cli@24.7.0", command)
                self.assertNotIn("npx eas ", command)

        diagnostic = scripts.get("build:diagnostic:android:windows", "")
        self.assertIn("pnpm exec expo prebuild --clean -p android", diagnostic)
        self.assertIn("gradlew.bat assembleDebug --no-daemon", diagnostic)
        self.assertNotIn("reactNativeArchitectures", diagnostic)
        self.assertNotIn("assembleRelease", diagnostic)
        self.assertNotIn("npx expo ", diagnostic)

        legacy_alias = scripts.get("build:local:preview:android", "")
        self.assertIn("build:diagnostic:android:windows", legacy_alias)

    def test_eas_uses_default_monorepo_install_without_duplicate_hook(self):
        package = json.loads(read(MOBILE / "package.json"))
        scripts = package.get("scripts", {})
        self.assertNotIn("eas-build-pre-install", scripts)
        self.assertFalse((MOBILE / "eas-build-pre-install.sh").exists())

    def test_dev_server_script_is_explicitly_dev_client(self):
        package = json.loads(read(MOBILE / "package.json"))
        scripts = package.get("scripts", {})
        self.assertIn("--dev-client", scripts.get("start", ""))
        self.assertIn("--dev-client", scripts.get("start:dev-client", ""))

    def test_metro_uses_expo_sdk55_automatic_monorepo_resolution(self):
        metro = read(MOBILE / "metro.config.js")
        self.assertIn("expo/metro-config", metro)
        self.assertNotIn("nodeModulesPaths", metro)
        self.assertNotIn("extraNodeModules", metro)
        self.assertNotIn("disableHierarchicalLookup", metro)

        # Normal SDK 55 monorepo resolution stays automatic. The only explicit
        # watch-folder extension is a fail-closed, environment-gated exception
        # for the deliberately external short pnpm store used by Windows
        # release acceptance to avoid CMake/Ninja path limits.
        self.assertIn("process.env.EXPO_METRO_PNPM_VIRTUAL_STORE", metro)
        self.assertIn("if (externalPnpmVirtualStore)", metro)
        self.assertIn("fs.existsSync(resolvedVirtualStore)", metro)
        self.assertIn("config.watchFolders = Array.from(", metro)

    def test_firebase_is_explicit_opt_in(self):
        config = read(MOBILE / "app.config.js")
        self.assertIn("process.env.EXPO_PUBLIC_ENABLE_FIREBASE === 'true'", config)
        self.assertNotIn("process.env.EXPO_PUBLIC_ENABLE_FIREBASE !== 'false'", config)

    def test_runtime_acceptance_disables_ota_updates_without_changing_normal_builds(self):
        config = read(MOBILE / "app.config.js")
        self.assertIn("process.env.MOBILE_RUNTIME_ACCEPTANCE === 'true'", config)
        self.assertIn('"enabled": !isRuntimeAcceptanceBuild()', config)

    def test_app_config_does_not_claim_channel_or_legacy_new_arch_toggle(self):
        config = read(MOBILE / "app.config.js")
        self.assertNotIn('"channel": "production"', config)
        self.assertNotIn('"newArchEnabled"', config)
        self.assertIn("assertReleaseSafePublicEnv", config)

    def test_local_runtime_does_not_fall_back_to_production(self):
        sources = {
            "apiClient": read(MOBILE / "src/services/apiClient.ts"),
            "socialAuth": read(MOBILE / "src/services/socialAuth.ts"),
            "gpsTelemetryUrl": read(MOBILE / "src/services/gpsTelemetryUrl.ts"),
        }
        forbidden = (
            "DEV_FALLBACK_API_URL",
            "backend-production-55c7.up.railway.app",
            "docker-telemetry-production-123c.up.railway.app",
        )
        for name, source in sources.items():
            for token in forbidden:
                with self.subTest(source=name, token=token):
                    self.assertNotIn(token, source)

    def test_server_addresses_are_published_in_the_home_lab_or_listed_with_a_reason(self):
        # Runs with every change of the app: a missing address answers 404 on the phone.
        self.assertEqual(app_server_paths.problems(), [])
        self.assertTrue(all(len(why) > 10 for why in app_server_paths.NOT_PUBLISHED.values()))

    def test_the_address_check_sees_a_missing_address(self):
        paths = app_server_paths
        known = paths.catalogue()
        routes = paths.serve_routes()
        used = paths.app_addresses()
        without = {port: (to, tuple(p for p in ps if "beta-feedback" not in p)) for port, (to, ps) in routes.items()}
        self.assertEqual(len(paths.problems(used, without)), 1)
        self.assertIn("beta-feedback", paths.problems(used, without)[0])
        for code, address in (
            ("api.get(API_PATHS_FULL.usersProfile)", "/api/users/profile/"),
            ("api.get(mobileActivityPaths.sessionGpx(id))", "/api/activities/sessions/{}/gpx/"),
            ("api.post<{ a: string }>('/new/address/', x)", "/new/address/"),
            ("api.get(`/api/new/${id}/?full=1`)", "/api/new/{}/"),
            ("axios.post(`${TELEMETRY_URL}/api/telemetry/new`)", "/api/telemetry/new"),
        ):
            with self.subTest(code=code):
                self.assertEqual(paths.addresses_in(code, known), {address})
        self.assertFalse(paths.is_published("/api/activities/beta-feedback-new/", routes))
        self.assertFalse(paths.is_published("/api/telemetry/new", routes))
        for hidden in ("const p = API_PATHS_FULL;", "API_PATHS_FULL[name]", "use(mobileActivityPaths)"):
            with self.subTest(code=hidden), self.assertRaises(ValueError):
                paths.addresses_in(hidden, known)

    def test_mobile_does_not_bake_or_read_public_e2e_credentials(self):
        app_config = read(MOBILE / "app.config.js")
        e2e_config = read(MOBILE / "src/bootstrap/e2eConfig.ts")
        auth_session = read(MOBILE / "src/bootstrap/useAuthSession.ts")

        for key in ("EXPO_PUBLIC_E2E_EMAIL", "EXPO_PUBLIC_E2E_PASSWORD"):
            with self.subTest(key=key):
                self.assertNotIn(f"{key}: process.env", app_config)
                self.assertNotIn(key, e2e_config)

        self.assertNotIn("e2eConfig.email", auth_session)
        self.assertNotIn("e2eConfig.password", auth_session)

    def test_mobile_does_not_document_or_read_public_llm_secret(self):
        env_example = read(ROOT / ".env.example")
        llm = read(MOBILE / "src/services/LlmCoachService.ts")
        self.assertNotIn("EXPO_PUBLIC_LLM_API_KEY", env_example)
        self.assertNotIn("process.env.EXPO_PUBLIC_LLM_API_KEY", llm)
        self.assertNotIn("process.env.OPENAI_API_KEY", llm)

    def test_app_restarts_into_a_fix_only_in_the_update_module(self):
        calls = ("fetchUpdateAsync", "reloadAsync", "useUpdates")
        sources = [MOBILE / "App.tsx", MOBILE / "index.ts"]
        sources += [p for p in (MOBILE / "src").rglob("*") if p.suffix in (".ts", ".tsx")]
        using = {p.relative_to(MOBILE).as_posix() for p in sources if any(c in read(p) for c in calls)}
        self.assertEqual(using, {"src/updates/appUpdate.ts"})

    def test_the_ride_is_checked_right_before_the_restart(self):
        source = read(MOBILE / "src/updates/appUpdate.ts")
        self.assertEqual(source.count("reloadAsync("), 1)
        before = source[: source.index("reloadAsync(")]
        last_look = before[before.rindex("if (isRideInTheWay(") :]
        # The only "await" left is the one of the restart itself.
        self.assertEqual(last_look.count("await"), 1)
        self.assertTrue(last_look.rstrip().endswith("await Updates."))


if __name__ == "__main__":
    unittest.main()
