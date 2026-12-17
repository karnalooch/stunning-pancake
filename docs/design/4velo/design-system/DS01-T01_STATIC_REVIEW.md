# DS01-T01 — static review / WIP
2026-12-17 · #423 · base f53c8b0613ff22d51564485668b708c457446d68

Read verified at base: E5-DS-01.md blob 8d5861a45fcc7c683c186895ff81429a5b958214; check-ds01.cjs blob 7f5b7c3450f5a318b4f203e6442c6466cd332204; navigation.css blob afe3c492d1c7482604ee4945cf81a58e34f297d3.

## Findings
- CSS active Map focus selector matches specificity of selected outline and appears later: static candidate correct, runtime NOT RUN.
- Script covers three contexts, six widths, two root font scales (36 geometry samples), eight activations per context (24). Root font scaling is not equivalent to browser zoom.
- Geometry uses client dimensions, not bounding rectangles; separate Map may fall below 48px; verify actual hit rectangles. Pixel comparison forces fixed positioning/background, so natural placement needs separate checks.
- Geometry/pixel failures only logged, not asserted; page errors only printed; font readiness does not establish successful project font loading. Partial logs lost if assertion fails before final write.
- Map focus probe injects rule already present in CSS; assert actual focus-visible outline without injection. Tab checks BUTTON only, not intended return label. Scale remains 200% for keyboard phase; explicitly test both scales.

## Next unit DS01-T02
Prepare fail-closed test harness with incremental evidence, font load checks, exact return labels, geometry assertions and natural layout checks. Then run Chromium and Firefox and existing three check.py scripts; retain logs and screenshots. No visual/product decisions, production code, PR, merge or DS-02. Preserve DS-00 and SOURCE VERIFICATION INCOMPLETE. CI and runtime NOT VERIFIED. Project library copy pending.
