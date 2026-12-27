import type { ImageSourcePropType } from 'react-native';

/**
 * ALPINE IVORY icons and logo (Issue #424, PR-03). PNG only, approved style B
 * (single-colour 1.5 px line): files are byte-identical copies of
 * `docs/design/prototypes/e5-10/assets/icons/{day,night}` and `logo.png`
 * (design/423-first-run bfe41e24). 24 px grid at 1x / 48 px at 2x / 72 px at 3x;
 * each `require` resolves the @2x/@3x files automatically through Metro.
 *
 * Icons are decorative: the
 * accessible name belongs to the control that hosts them. No SVG, by design.
 */

export type AlpineIconTheme = 'day' | 'night';

export const ALPINE_ICON_NAMES = [
  'nav-today',
  'nav-activity',
  'nav-pillars',
  'nav-teams',
  'nav-account',
  'nav-map',
  'ui-play',
  'ui-explore',
  'ui-progress',
  'ui-check',
  'ui-arrow-left',
  'ui-arrow-right',
] as const;

export type AlpineIconName = (typeof ALPINE_ICON_NAMES)[number];

// Static require() so Metro bundles the 1x/2x/3x variants.
export const ALPINE_ICONS: Record<AlpineIconTheme, Record<AlpineIconName, ImageSourcePropType>> = {
  day: {
    'nav-today': require('../../../assets/ui/alpine/day/nav-today.png'),
    'nav-activity': require('../../../assets/ui/alpine/day/nav-activity.png'),
    'nav-pillars': require('../../../assets/ui/alpine/day/nav-pillars.png'),
    'nav-teams': require('../../../assets/ui/alpine/day/nav-teams.png'),
    'nav-account': require('../../../assets/ui/alpine/day/nav-account.png'),
    'nav-map': require('../../../assets/ui/alpine/day/nav-map.png'),
    'ui-play': require('../../../assets/ui/alpine/day/ui-play.png'),
    'ui-explore': require('../../../assets/ui/alpine/day/ui-explore.png'),
    'ui-progress': require('../../../assets/ui/alpine/day/ui-progress.png'),
    'ui-check': require('../../../assets/ui/alpine/day/ui-check.png'),
    'ui-arrow-left': require('../../../assets/ui/alpine/day/ui-arrow-left.png'),
    'ui-arrow-right': require('../../../assets/ui/alpine/day/ui-arrow-right.png'),
  },
  night: {
    'nav-today': require('../../../assets/ui/alpine/night/nav-today.png'),
    'nav-activity': require('../../../assets/ui/alpine/night/nav-activity.png'),
    'nav-pillars': require('../../../assets/ui/alpine/night/nav-pillars.png'),
    'nav-teams': require('../../../assets/ui/alpine/night/nav-teams.png'),
    'nav-account': require('../../../assets/ui/alpine/night/nav-account.png'),
    'nav-map': require('../../../assets/ui/alpine/night/nav-map.png'),
    'ui-play': require('../../../assets/ui/alpine/night/ui-play.png'),
    'ui-explore': require('../../../assets/ui/alpine/night/ui-explore.png'),
    'ui-progress': require('../../../assets/ui/alpine/night/ui-progress.png'),
    'ui-check': require('../../../assets/ui/alpine/night/ui-check.png'),
    'ui-arrow-left': require('../../../assets/ui/alpine/night/ui-arrow-left.png'),
    'ui-arrow-right': require('../../../assets/ui/alpine/night/ui-arrow-right.png'),
  },
};

/**
 * Logo PNG from the prototype. Only a single 524x120 file exists in the approved
 * sources (no @2x/@3x), so none is generated here; callers should fall back to
 * the text brand if it fails to load.
 */
export const ALPINE_LOGO: ImageSourcePropType = require('../../../assets/ui/alpine/logo.png');

/**
 * Chainring for Settings, ZAKLADKI-01 (a93e4536, variant 1): 15 teeth, 5 arms, the same
 * grid, line and sizes as the icons above. Day only, like every screen that shows it.
 */
export const ALPINE_SETTINGS_ICON: ImageSourcePropType = require('../../../assets/ui/alpine/ui-koronka.png');

/** Cyclist illustration of Today and "Ready" (provenance: `auth_welcome_hero_v1` in ASSET_GOVERNANCE_V1). */
export const ALPINE_HERO: ImageSourcePropType = require('../../../assets/ui/alpine/hero.png');

/** Two riders, Welcome only (provenance: `auth_welcome_hero_v2` in ASSET_GOVERNANCE_V1). */
export const ALPINE_WELCOME_HERO: ImageSourcePropType = require('../../../assets/ui/alpine/hero-welcome.png');

/** Who sees what, on the consent to an event (KLUB-01; the eye of PIERWSZA-JAZDA-01). Day only. */
export const ALPINE_EYE_ICON: ImageSourcePropType = require('../../../assets/ui/alpine/ui-eye.png');

/** Message icons from WEJSCIE-01, drawn in the error colour (day only). */
export const ALPINE_STATUS_ICONS = {
  alert: require('../../../assets/ui/alpine/status/ui-alert.png') as ImageSourcePropType,
  offline: require('../../../assets/ui/alpine/status/ui-offline.png') as ImageSourcePropType,
} as const;

/** Status bar of the ride screen (#502). Style B, one file for day and night: always tinted. */
export const RIDE_STATUS_ICONS = {
  'ride-recording': require('../../../assets/ui/alpine/status/ride-recording.png') as ImageSourcePropType,
  'ride-paused': require('../../../assets/ui/alpine/status/ride-paused.png') as ImageSourcePropType,
  'ride-ending': require('../../../assets/ui/alpine/status/ride-ending.png') as ImageSourcePropType,
  'gps-good': require('../../../assets/ui/alpine/status/gps-good.png') as ImageSourcePropType,
  'gps-searching': require('../../../assets/ui/alpine/status/gps-searching.png') as ImageSourcePropType,
  'gps-weak': require('../../../assets/ui/alpine/status/gps-weak.png') as ImageSourcePropType,
  'gps-none': require('../../../assets/ui/alpine/status/gps-none.png') as ImageSourcePropType,
  'send-ok': require('../../../assets/ui/alpine/status/send-ok.png') as ImageSourcePropType,
  'send-waiting': require('../../../assets/ui/alpine/status/send-waiting.png') as ImageSourcePropType,
  'send-busy': require('../../../assets/ui/alpine/status/send-busy.png') as ImageSourcePropType,
  'bluetooth-none': require('../../../assets/ui/alpine/status/bluetooth-none.png') as ImageSourcePropType,
  'battery-full': require('../../../assets/ui/alpine/status/battery-full.png') as ImageSourcePropType,
  'battery-half': require('../../../assets/ui/alpine/status/battery-half.png') as ImageSourcePropType,
  'battery-low': require('../../../assets/ui/alpine/status/battery-low.png') as ImageSourcePropType,
  'battery-unknown': require('../../../assets/ui/alpine/status/battery-unknown.png') as ImageSourcePropType,
} as const;
export type RideStatusIconName = keyof typeof RIDE_STATUS_ICONS;

/** Plan #424 section 3.2 mapping (decision P1 = A): the five existing tabs. */
export const ALPINE_TAB_ICON_NAMES = {
  Today: 'nav-today',
  Discover: 'nav-map',
  StartRide: 'ui-play',
  Club: 'nav-teams',
  You: 'nav-account',
} as const satisfies Record<string, AlpineIconName>;

export function getAlpineIcon(theme: AlpineIconTheme, name: AlpineIconName): ImageSourcePropType {
  return ALPINE_ICONS[theme][name];
}

/** Sun of the brightness button (UKLAD-JAZDY-01). One file for day and night: always tinted. */
export const RIDE_SUN_ICON: ImageSourcePropType = require('../../../assets/ui/alpine/status/ui-sun.png');
