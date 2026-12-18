# Instrument Sans (ALPINE IVORY, Issue #424 PR-02)

Static fonts, SIL Open Font License 1.1 (full text and copyright in `OFL.txt`).
Upstream: https://github.com/Instrument/instrument-sans (Copyright 2022 The Instrument Sans Project Authors).

| File | Family / style | Weight | Bytes | SHA-256 |
|---|---|---|---|---|
| `InstrumentSans-Regular.ttf` | Instrument Sans Regular (`InstrumentSans-Regular`) | 400 | 68028 | `a22cb26e48fd79bcb01bf2fc92d36785474dce36d9c544ab0a8868c2657c4a87` |
| `InstrumentSans-Bold.ttf` | Instrument Sans Bold (`InstrumentSans-Bold`) | 700 | 68084 | `444f85bf1c4b0e1ce1ca624f6be54bcd832207714ccaf4ea99ee531341683bdf` |

Provenance: byte-identical copies of the approved prototype files
`docs/design/prototypes/e5-10/assets/Regular.ttf` and `InstrumentSans.ttf`
(design branch `design/423-first-run`, commit `bfe41e24`; the prototype maps them
to family `IS` regular / bold). Both are static instances (no `fvar` table), so
Android can load them; font name tables report "Version 1.000;gftools[0.9.28]".
Do not edit, subset or rename the files without updating the checks in
`mobile/__tests__/assets/alpineFonts.test.ts`.
