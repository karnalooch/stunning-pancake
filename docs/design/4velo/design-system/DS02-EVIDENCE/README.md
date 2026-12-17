# DS02-EVIDENCE · trwałe dowody CI (#423)

Zarchiwizowano 2026-12-17 z artefaktów GitHub Actions (wygasają 2026-12-24) dla 7 runów workflow `4VELO DS-01`, wszystkie `success`.

| Run | Source SHA | Utworzony (UTC) | Exit kodów (`evidence/exits`) |
|---|---|---|---|
| 50082064464 | c1b7fe6602ecc51d22b7338242efbbf6e15b0c7c | 14:57 | 7 × 0 (bez `r1`) |
| 50083982726 | a78c762eba62e301378ebb4a4f5883ec71652003 | 15:06 | 7 × 0 (bez `r1`) |
| 50087874630 | 25797f0ce346070681155d498468bb31a75f26f7 | 15:24 | 7 × 0 (bez `r1`) |
| 50090196040 | 74617b6c2e2cff81a5eedd24ff1b95ebcb39a67c | 15:35 | 7 × 0 (bez `r1`) |
| 50096073124 | 1a095a1cb4ea78a73c690f0010da3cbc284d7631 | 16:05 | 7 × 0 (bez `r1`) |
| 50100795523 | a1e2eedfc3677f6e074b905446094a98f25de824 | 16:26 | 7 × 0 (bez `r1`) |
| 50104238949 | 7e2e2b40b33a9247288395c61c2a5b291978e634 | 16:42 | 8 × 0 (z `r1`) |

Dla każdego runu w `ci/<run-id>/`: `evidence/` (source.txt, exits, logi, `chrome-zoom/`), `results-chromium.json`, `results-firefox.json`.

## Manifesty

- `ci/<run-id>/MANIFEST.sha256`: SHA-256 plików zarchiwizowanych w repo, ścieżki względem korzenia repo, LF. Weryfikacja z korzenia repo: `sha256sum -c docs/design/4velo/design-system/DS02-EVIDENCE/ci/<run-id>/MANIFEST.sha256`.
- `ci/<run-id>/ARTIFACT_ALL_FILES.sha256`: SHA-256 wszystkich plików artefaktu (162–163), w tym niezarchiwizowanych `natural-*.png` i `normalized-*.png`; ścieżki względem korzenia artefaktu `ds01-<sha>/`. Obrazy są odtwarzalne z kodu na podanym SHA i nie są commitowane (rozmiar).

## Czego nie ma w artefaktach CI

Logi lokalne `states.log`, `screens-16.log`, `ds01-72.log`, `regressions-tail.log` (linkowane w README P01–P03) i wynik 6/6 nakładki (`DS02_RAPORT_ODBIOROWY.md:33`) powstały lokalnie i nie występują w żadnym z 7 artefaktów ani w git. Oznaczono je w README jako niedostępne; nie zostały odtworzone jako dowód historyczny.
