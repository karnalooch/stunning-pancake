# DS04-T02 · zakres SVG w repozytorium poza prototypami (tylko odczyt)

18 grudnia 2026 · design/423-first-run · #423 · podstawa: decyzja DS04-D06 ([DS-04_DECYZJE.md](../DS-04_DECYZJE.md)), `decyzja Adama przekazana przez Doradcę`.

**Bez zmian aplikacji.** Spis wykonano przez `git grep` / `git ls-files` na stanie `3b840cb9` (poza `docs/design/prototypes`, `docs/design/4velo`, lockfile'ami, `.kilo/`, `CHANGELOG.md`, `THIRD_PARTY_NOTICES.md`). Zakres prototypów: lista zamrożona w [svg_frozen.json](../../../prototypes/e5-10/shared/svg_frozen.json) (po T02 1 użycie w 1 pliku: szablon `<svg>` w `shared/icons.js`; przed T02 9 miejsc w 5 plikach). **Aktualizacja DS04-D08:** prototypy mają 0 użyć SVG, lista jest pusta, CI uruchamia `--post-migration`.

## Aplikacja mobilna (`mobile/`, Expo / React Native)

| Pozycja | Stan | Uwaga |
|---|---|---|
| `mobile/src/navigation/ProductTabIcon.tsx` | **jedyny kod z SVG**: `import Svg, { Circle, Line, Path } from 'react-native-svg'`, 13 elementów rysujących; używany przez `ProductTabBar.tsx` | ikony paska zakładek; do zastąpienia PNG 24/48/72 px po D06 |
| `mobile/package.json` | zależność `react-native-svg` ^15.15.3; devDependency `react-native-svg-transformer` ^1.5.3 | transformer bez śladu w `metro.config.js` (brak `svg` w pliku) |
| pliki `.svg` w `mobile/` | 0 | |
| `ChromeIcon`, `CrestIcon`, `DepartmentIcon`, `PixelIcon` (`src/components/ui`) | 0 odwołań do SVG | |
| biblioteki ikon (`@expo/vector-icons`, `react-native-vector-icons`, lucide-react-native) | brak | |
| `mobile/__tests__/assets/approvedAssetContract.test.ts`, `assetGovernance.test.ts` | już dziś wymagają braku `.svg` w katalogu zasobów i w rejestrze | zgodne z D06; ProductTabIcon jest rysowany w kodzie, nie z pliku |

Ikony aplikacji (`icon.png`, `adaptive-icon.png`, `favicon.png`, `splash-icon.png`) to PNG.

## Panel administracyjny (`admin/`, React + Vite)

| Pozycja | Skala |
|---|---|
| `lucide-react` | 68 plików importuje, zależność `lucide-react` ^1.11.0 |
| `@tabler/icons-react` | 3 pliki (`package.json`, `departments/Departments.tsx`, `DepartmentUsers.tsx`) |
| pliki `.svg` | `admin/public/favicon.svg`, `admin/public/icons.svg`; `index.html` odwołuje się do `/favicon.svg` |
| inline `<svg` w kodzie | `core/auth/LoginPage.tsx` (2: loga logowania, w tym `fill="#1877F2"`), `analytics/live-map/engine/liveMapMarkers.ts` (szablony `BIKE_SVG`, `RUN_SVG` dla znaczników mapy) |

Admin jest poza UI 4VELO opisanym w D06 (UI prototypów i aplikacji); czy D06 obejmuje panel administracyjny, wymaga potwierdzenia Adama.

## Zasoby i narzędzia

| Pozycja | Skala |
|---|---|
| `assets/branding/` | 4 pliki: `logo_full_dark.svg`, `logo_full_light.svg`, `logo_icon.svg`, `logo_minimal.svg` |
| `assets/admin/icons_admin.svg` | 1 plik |
| `scripts/generate_assets.py`, `scripts/generators/deepseek_client.py` | generują i walidują SVG (`<svg` w odpowiedzi modelu) |
| `scripts/bundle_mobile_assets.py` (`COPY_EXTENSIONS` zawiera `.svg`), `scripts/validate_mobile_asset_governance.py` (`VISUAL_EXTENSIONS` zawiera `.svg`) | listy rozszerzeń, nie użycia |
| `backend/`, `telemetry/`, `packages/`, `infrastructure/`, `celery-worker*` | 0 trafień |
| `docs/` poza `design/prototypes` i `design/4velo` | trafienia `<svg` / `image/svg+xml` to binarne PNG zrzutów (`docs/design/screenshots/**`, fałszywe trafienia), 1 plik w `docs/archive/plans`; brak plików `.svg` |

## Do decyzji (nie robione)

1. Czy D06 obejmuje `admin/` i `assets/branding/` (logo SVG) oraz generatory zasobów, czy tylko UI prototypów i aplikacji mobilnej.
2. Zamiennik `ProductTabIcon.tsx` (osobny wykonawca PNG): po nim usunięcie zależności `react-native-svg` i `react-native-svg-transformer` (zmiana manifestów: wymaga osobnej transzy i nie kwalifikuje się do auto-merge).
3. ~~Po migracji prototypów: `svg_frozen.json` pusty i `svg_freeze_check.py --post-migration` w CI.~~ Wykonane (DS04-D08).
