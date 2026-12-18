import unittest
from pathlib import Path

import driving_apk_sources as src

REPO = Path(__file__).resolve().parent.parent


class WiringTests(unittest.TestCase):
    def setUp(self):
        self.files = src.load_sources(REPO)

    def test_repository_sources_satisfy_the_contract(self):
        self.assertEqual(src.check_sources(self.files), [])

    def mutate(self, path, old, new):
        files = dict(self.files)
        self.assertIn(old, files[path], f"mutation target missing in {path}")
        files[path] = files[path].replace(old, new)
        return src.check_sources(files)

    def test_each_backend_client_reading_the_wrong_variable_is_detected(self):
        wrong = "process.env.EXPO_PUBLIC_TELEMETRY_URL"
        for client in src.API_CLIENTS:
            files = dict(self.files)
            files[client] += f"\nconst SWAPPED = {wrong} ?? '';\n"
            self.assertTrue(src.check_sources(files), client)

    def test_client_bypassing_the_shared_value_is_detected(self):
        for client in src.API_CLIENTS:
            files = dict(self.files)
            files[client] = files[client].replace("API_BASE_URL", "OTHER_URL")
            self.assertTrue(src.check_sources(files), client)

    def test_client_reading_the_api_variable_itself_is_detected(self):
        files = dict(self.files)
        files[src.API_CLIENTS[1]] += "\nconst OWN = process.env.EXPO_PUBLIC_API_URL;\n"
        self.assertTrue(src.check_sources(files))

    def test_swapped_value_or_probe_in_the_shared_modules_is_detected(self):
        self.assertTrue(
            self.mutate(
                src.API_MODULE,
                "API_BASE_URL = process.env.EXPO_PUBLIC_API_URL",
                "API_BASE_URL = process.env.EXPO_PUBLIC_TELEMETRY_URL",
            )
        )
        self.assertTrue(
            self.mutate(
                src.API_MODULE,
                "'4velo-endpoint:api=' + process.env.EXPO_PUBLIC_API_URL",
                "'4velo-endpoint:api=' + process.env.EXPO_PUBLIC_TELEMETRY_URL",
            )
        )
        self.assertTrue(
            self.mutate(
                src.TELEMETRY_MODULE,
                "TELEMETRY_URL = process.env.EXPO_PUBLIC_TELEMETRY_URL",
                "TELEMETRY_URL = process.env.EXPO_PUBLIC_API_URL",
            )
        )
        self.assertTrue(
            self.mutate(
                src.TELEMETRY_MODULE,
                "'4velo-endpoint:telemetry=' + process.env.EXPO_PUBLIC_TELEMETRY_URL",
                "'4velo-endpoint:telemetry=' + process.env.EXPO_PUBLIC_API_URL",
            )
        )

    def test_other_module_reading_an_endpoint_is_detected(self):
        files = dict(self.files)
        files["mobile/src/other.ts"] = "export const X = process.env['EXPO_PUBLIC_TELEMETRY_URL'];"
        self.assertTrue(src.check_sources(files))


if __name__ == "__main__":
    unittest.main()
