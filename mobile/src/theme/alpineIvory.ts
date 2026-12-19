/**
 * ALPINE IVORY — design tokens (Issue #424, PR-01).
 *
 * Values are copied 1:1 from the approved prototype source
 * `docs/design/prototypes/e5-10/shared/tokens.css` (design branch
 * `design/423-first-run`, commit bfe41e24), tiers BASE → SEMANTIC → COMPONENT.
 * Nothing was invented or re-tuned here: when a value must change, change it
 * in the design source first, then here.
 *
 * NOT WIRED: no screen, theme provider or component imports this module yet.
 * It is a standalone subset needed by Today / Start / RIDE. Colours keep the
 * CSS notation (3/4/6/8-digit hex; alpha last, same order React Native uses).
 * `rem` values from the CSS are converted at 1rem = 16px (browser default).
 */

/** Font family names the approved prototype uses (`IS`: regular + bold). */
export const ALPINE_FONT_FAMILY = {
  regular: 'InstrumentSans-Regular',
  bold: 'InstrumentSans-Bold',
} as const;

/** A vertical gradient as RN-style colour list + stop locations (0..1). */
export interface AlpineGradient {
  readonly colors: readonly string[];
  readonly locations?: readonly number[];
}

/** One layer of a CSS box-shadow, normalised (inset flag, offsets, blur, colour). */
export interface AlpineShadow {
  readonly inset?: boolean;
  readonly x: number;
  readonly y: number;
  readonly blur: number;
  readonly spread?: number;
  readonly color: string;
}

/** Day palette (SEMANTIC tier). */
export const ALPINE_DAY = {
  bgTop: '#fffaf4',
  bgBottom: '#f7ecdd',
  cardTop: '#fffdf8',
  cardBottom: '#f1e2ce',
  field: '#fffdfa',
  edgeLight: '#fffdf9',
  ink: '#171d21',
  inkButton: '#28221c',
  label: '#854811',
  error: '#8e2921',
  line: '#d5c2ab',
  lineOps: '#d5c6b5',
  fieldBorder: '#876e55',
  check: '#784718',
  focus: '#073e61',
  compete: '#194d73',
  cooperate: '#456127',
  explore: '#80501e',
  progress: '#8d3e2f',
  disabledFace: '#e9e1d8',
  disabledInk: '#5e5550',
  disabledEdge: '#ede6dd',
} as const;

/** Day gradients and shadows (COMPONENT tier). */
export const ALPINE_DAY_COMPONENT = {
  /** `--av-screen-face` (PERSONAL screen): bg-top at 40% → bg-bottom. */
  screenFace: { colors: ['#fffaf4', '#fffaf4', '#f7ecdd'], locations: [0, 0.4, 1] },
  /** `--av-screen-face-flat` (RIDE and bridge screen). */
  screenFaceFlat: { colors: ['#fffaf4', '#f7ecdd'] },
  /** `--av-card-face`. */
  cardFace: { colors: ['#fffdf8', '#f1e2ce'] },
  /** `--av-btn-a-face` (primary button A). */
  btnAFace: { colors: ['#fff9ee', '#edd8bd', '#d1af84'], locations: [0, 0.47, 1] },
  /** `--av-btn-a-shadow`. */
  btnAShadow: [
    { inset: true, x: 0, y: 2, blur: 3, color: '#fff9' },
    { inset: true, x: 0, y: -3, blur: 4, color: '#b2834b50' },
    { x: 0, y: 2, blur: 1, color: '#b98550' },
    { x: 0, y: 6, blur: 7, color: '#54371744' },
  ],
  /** `--av-btn-secondary-face` / `--av-btn-secondary-shadow`. */
  btnSecondaryFace: { colors: ['#fffefa', '#f8ebd9'] },
  btnSecondaryShadow: [
    { x: 0, y: 2, blur: 1, color: '#b69770' },
    { x: 0, y: 4, blur: 6, color: '#54371733' },
  ],
  /** `--av-ride-end-face` (RIDE end, day). */
  rideEndFace: { colors: ['#fff9f3', '#e5b496'] },
  /** `--av-shadow-e2`, `--av-card-shadow`. */
  shadowE2: { x: 0, y: 2, blur: 3, color: '#55341655' },
  cardShadow: { x: 0, y: 3, blur: 4, color: '#58361850' },
  /** Chips (RIDE status), day. */
  chip: { ink: '#3e5425', face: '#e6ecd8', pausedInk: '#763f09', pausedFace: '#f4e3c9' },
} as const satisfies Record<string, unknown>;

/** Night RIDE palette (DS02-P03). Night applies to RIDE only. */
export const ALPINE_NIGHT_RIDE = {
  /** `.ride-shell[data-night=true]` background gradient. */
  screenFace: { colors: ['#22272c', '#14181b'] },
  ink: '#fff5e6',
  gridBorder: '#555c56',
  /** `.ride-speed` tile. */
  speedFace: '#272e33',
  speedBorder: '#4b514e',
  speedShadow: { x: 0, y: 3, blur: 4, color: '#0008' },
  focus: '#8ec5ec',
  actionFace: '#6a4f37',
  actionEdge: '#857459',
  actionInk: '#fff5e6',
  endFace: '#653224',
  endEdge: '#986953',
  endInk: '#ffe0cc',
  chip: { ink: '#def1bd', face: '#30412b', pausedInk: '#ffe0a6', pausedFace: '#4b3521' },
} as const;

/** Shape tokens in dp (rem → px at 16). */
export const ALPINE_RADIUS = {
  field: 12,
  card: 18,
  btnA: 48,
  btnCompact: 16,
  chip: 25.6,
  tile: 18,
} as const;

/** Check-box edge, `--av-check-size: 1.4rem`. */
export const ALPINE_CHECK_SIZE = 22.4;

/** Disabled-and-busy button opacity, `--av-btn-disabled-busy-opacity`. */
export const ALPINE_BUSY_OPACITY = 0.8;

/** Typography parameters. `clamp(minRem, Ncqw, maxRem)` is kept as data. */
export const ALPINE_TYPE = {
  /** `--av-tracking-display`: headings and large numbers (em). */
  trackingDisplay: -0.04,
  leadingBody: 1.35,
  leadingBodyOps: 1.45,
  /** RIDE speed: clamp(3rem, 23cqw, 6rem). */
  rideSpeed: { minRem: 3, cqw: 23, maxRem: 6 },
  /** RIDE metric value: clamp(1.16rem, 7.8cqw, 2.12rem). */
  rideMetric: { minRem: 1.16, cqw: 7.8, maxRem: 2.12 },
  /** Navigation label: clamp(.6rem, 3cqi, .78rem). */
  navLabel: { minRem: 0.6, cqi: 3, maxRem: 0.78 },
} as const;

export const ALPINE_IVORY = {
  day: ALPINE_DAY,
  dayComponent: ALPINE_DAY_COMPONENT,
  nightRide: ALPINE_NIGHT_RIDE,
  radius: ALPINE_RADIUS,
  type: ALPINE_TYPE,
  fontFamily: ALPINE_FONT_FAMILY,
} as const;
