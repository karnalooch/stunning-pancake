import os
import tempfile
import unittest
import zipfile
from pathlib import Path

import driving_apk_bundle as b

API = "https://api.example.com"
TEL = "https://tel.example.com:8443"

# Shape copied from `hermesc -b -dump-bytecode` of a real release bundle built from
# mobile/ (Metro + Hermes -O): the probe strings are folded and listed in full.
DUMP = f"""Bytecode File Information:
  Bytecode version number: 96
Global String Table:
s0[ASCII, 0..-1]:
s1356[ASCII, 52169..52221]: 4velo-endpoint:telemetry={TEL}
s1357[ASCII, 52194..52221]: {TEL}
i8[ASCII, 49..51] #1C35E808: log
s2272[ASCII, 71436..71477]: 4velo-endpoint:api={API}
s2273[ASCII, 71455..71477]: {API}
Array Buffer:
[int 2]
Function<global>(1 params, 19 registers, 0 symbols):
    LoadConstString   r1, "4velo-endpoint:ap"...
"""


class RoleCheckTests(unittest.TestCase):
    def strings(self, dump=DUMP):
        return b.parse_string_table(dump)

    def test_parses_only_the_global_string_table_with_full_strings(self):
        strings = self.strings()
        self.assertIn(f"4velo-endpoint:api={API}", strings)
        self.assertIn(TEL, strings)
        self.assertNotIn("4velo-endpoint:ap", strings)

    def test_correct_roles_pass(self):
        self.assertEqual(b.check_roles(self.strings(), API, TEL), [])

    def test_swapped_endpoints_are_rejected_even_when_both_are_in_the_bundle(self):
        # Backend address handed to the telemetry client and vice versa.
        swapped = DUMP.replace(f"telemetry={TEL}", f"telemetry={API}").replace(
            f"api={API}", f"api={TEL}"
        )
        errors = b.check_roles(self.strings(swapped), API, TEL)
        self.assertEqual(len(errors), 2)
        self.assertTrue(all("does not carry" in e for e in errors))

    def test_missing_duplicate_or_foreign_probes_are_rejected(self):
        self.assertTrue(b.check_roles(self.strings("Global String Table:\n"), API, TEL))
        duplicate = DUMP.replace(
            "Array Buffer:",
            "s9[ASCII, 1..2]: 4velo-endpoint:api=https://x.example.com\nArray Buffer:",
        )
        self.assertTrue(b.check_roles(self.strings(duplicate), API, TEL))
        no_bare = DUMP.replace(f"s2273[ASCII, 71455..71477]: {API}\n", "")
        self.assertTrue(b.check_roles(self.strings(no_bare), API, TEL))

    def test_errors_never_contain_the_endpoints(self):
        swapped = DUMP.replace(f"api={API}", f"api={TEL}")
        for error in b.check_roles(self.strings(swapped), API, TEL):
            self.assertNotIn("example", error)


class ExtractBundleTests(unittest.TestCase):
    def make_apk(self, tmp, payload):
        apk = Path(tmp) / "a.apk"
        with zipfile.ZipFile(apk, "w") as z:
            z.writestr("assets/index.android.bundle", payload)
        return apk

    def test_extracts_hermes_bytecode_and_rejects_plain_javascript(self):
        with tempfile.TemporaryDirectory() as tmp:
            good = self.make_apk(tmp, b.HBC_MAGIC + b"rest")
            self.assertEqual(
                b.extract_bundle(good, Path(tmp) / "out").read_bytes()[:4], b.HBC_MAGIC
            )
            bad = self.make_apk(tmp, b"__d(function(){})")
            with self.assertRaises(ValueError):
                b.extract_bundle(bad, Path(tmp) / "out2")


@unittest.skipUnless(
    os.environ.get("HERMESC") and Path(os.environ.get("HERMESC", "")).exists(), "HERMESC not set"
)
class RealHermesTests(unittest.TestCase):
    def test_real_hermes_folds_the_probe_into_one_full_string(self):
        import subprocess

        hermesc = Path(os.environ["HERMESC"])
        with tempfile.TemporaryDirectory() as tmp:
            src, out = Path(tmp) / "s.js", Path(tmp) / "s.hbc"
            src.write_text(
                f'__d(function(g,r,i,a,m,e,d){{e.P="4velo-endpoint:api="+"{API}";}},1,[],"x");',
                encoding="utf-8",
            )
            subprocess.run(
                [str(hermesc), "-emit-binary", "-O", "-out", str(out), str(src)], check=True
            )
            strings = b.parse_string_table(b.disassemble(hermesc, out))
        self.assertIn(f"4velo-endpoint:api={API}", strings)


if __name__ == "__main__":
    unittest.main()
