"""DS07-T01 motion check (CI, static, no browser): time and curve rules of DS07-P06 and the haptics boundary of DS07-P07.

  python e5-10/shared/motion_check.py [--root DIR]

1. motion.css defines --av-motion-fast / --av-motion-base (<= 200 ms) and --av-motion-ease (ease-out).
2. Every `transition` and `animation` declaration in prototype CSS (outside tokens.css) has a duration <= 200 ms (a literal) or uses a motion token;
   the only exception is the looping loading ring `av-spin` (DS06-P03 B), which must live in states.css.
3. Every @keyframes is on the allowlist; states.css has the prefers-reduced-motion: reduce switch; every page loads states.css and motion.css.
4. No navigator.vibrate in work screens (DS07-P07 A: haptics are rules only); it may appear only in the intro demo (demo.js, first.js).
5. No motion inside RIDE styles (ride.css has no transition/animation).
Exit 1 on any violation. Synthetic prototypes only.
"""
import re, sys, argparse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SKIP = {"tests", "previews", "assets", "evidence", "node_modules"}
KEYFRAMES_OK = {"appear": "e5-10/first.css", "av-spin": "e5-10/shared/states.css"}
VIBRATE_OK = {"e5-10/demo.js", "e5-10/first.js"}
LOOP_OK = ("av-spin", "e5-10/shared/states.css")


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--root", default=str(ROOT)); a = ap.parse_args()
    root = Path(a.root); errs = []
    def files(*suffix):
        for base in ("e5-10", "e5-operations", "e5-program-bridge"):
            for p in sorted((root / base).rglob("*")):
                if p.is_file() and p.suffix in suffix and not (set(p.relative_to(root).parts) & SKIP): yield p
    motion = (root / "e5-10/shared/motion.css").read_text(encoding="utf-8")
    for tok, rx in (("--av-motion-fast", r"(\d+)ms"), ("--av-motion-base", r"(\d+)ms")):
        m = re.search(tok + r":" + rx, motion)
        if not m: errs.append(f"{tok} missing in motion.css")
        elif int(m.group(1)) > 200: errs.append(f"{tok} = {m.group(1)} ms > 200 ms")
    if not re.search(r"--av-motion-ease:ease-out", motion): errs.append("--av-motion-ease must be ease-out")
    for p in files(".css"):
        rel = p.relative_to(root).as_posix(); text = p.read_text(encoding="utf-8")
        if rel.endswith("tokens.css"): continue
        for m in re.finditer(r"(?<![-\w])(transition|animation)\s*:\s*([^;}]*)", text):
            kind, val = m.group(1), m.group(2).strip()
            if val.startswith("none"): continue
            if LOOP_OK[0] in val:
                if rel != LOOP_OK[1]: errs.append(f"{rel}: looping {LOOP_OK[0]} outside {LOOP_OK[1]}")
                continue
            if "var(--av-motion-" in val: continue
            times = re.findall(r"(?<![\w.-])(\d*\.?\d+)(ms|s)\b", val)
            if not times: errs.append(f"{rel}: {kind} without a duration: {val}")
            for n, u in times:
                if float(n) * (1000 if u == "s" else 1) > 200: errs.append(f"{rel}: {kind} {n}{u} > 200 ms")
            if "ease-out" not in val and kind == "transition": errs.append(f"{rel}: transition not ease-out: {val}")
        for m in re.finditer(r"@keyframes\s+([\w-]+)", text):
            if KEYFRAMES_OK.get(m.group(1)) != rel: errs.append(f"{rel}: @keyframes {m.group(1)} not on the allowlist")
        if rel.endswith("ride-flow/ride.css") and re.search(r"transition|animation", text): errs.append(f"{rel}: motion in RIDE styles (RIDE is static)")
    states = (root / "e5-10/shared/states.css").read_text(encoding="utf-8")
    if not re.search(r"@media \(prefers-reduced-motion: reduce\)[^{]*\{\s*\*", states): errs.append("states.css lacks the prefers-reduced-motion: reduce switch")
    for p in files(".html"):
        if p.name != "index.html": continue
        t = p.read_text(encoding="utf-8")
        for need in ("states.css", "motion.css"):
            if need not in t: errs.append(f"{p.relative_to(root).as_posix()}: does not load {need}")
    for p in files(".js"):
        rel = p.relative_to(root).as_posix()
        if "vibrate" in p.read_text(encoding="utf-8") and rel not in VIBRATE_OK: errs.append(f"{rel}: navigator.vibrate in a work screen (haptics = rules only, DS07-P07)")
    for e in errs: print("FAIL", e)
    print(f"motion_check: {len(errs)} violation(s)")
    sys.exit(1 if errs else 0)


if __name__ == "__main__":
    main()
