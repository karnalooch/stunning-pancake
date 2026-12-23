/**
 * ALPINE IVORY — component values missing from `alpineIvory.ts` (#424 PR-04).
 *
 * Copied 1:1 from `docs/design/prototypes/e5-10/shared/{tokens,components}.css`
 * (design branch `design/423-first-run`, commit bfe41e24). `alpineIvory.ts`
 * (PR-01) does not carry these; when PR-01 is extended, move them there.
 * rem → dp at 1rem = 16.
 */

/** Ink of the RIDE action buttons (`--av-graphite-362514`, `--av-terra-6f270f`), day. */
export const ALPINE_RIDE_ACTION_DAY = {
  ink: '#362514',
  endInk: '#6f270f',
} as const;

/** `.ride-speed` panel, day: `linear-gradient(#fffbf6, #efe2cf)`, 2px edge, 26 radius, `0 3px 4px #50391b65`. */
export const ALPINE_RIDE_SPEED_DAY = {
  face: { colors: ['#fffbf6', '#efe2cf'] },
  radius: 26,
  shadow: { x: 0, y: 3, blur: 4, color: '#50391b65' },
} as const;

/** `--av-tile-pad` (.65rem .6rem), `--av-chip-pad` (.45rem .7rem), `--av-field-pad-select-compact` (.45rem). */
export const ALPINE_PAD = {
  tile: { vertical: 10.4, horizontal: 9.6 },
  chip: { vertical: 7.2, horizontal: 11.2 },
  /** `.primary`/`.secondary`: `10px 32px`. */
  button: { vertical: 10, horizontal: 32 },
} as const;

/** `.ride-status` / `.notice` bar: 3px left border in `--av-label`, background `--av-bg-top`. */
export const ALPINE_NOTICE = {
  borderLeftWidth: 3,
  /** `.ride-status` padding .6rem. */
  padding: 9.6,
} as const;

/** Button metrics (`components.css`, profile app). */
export const ALPINE_BUTTON = {
  /** `min-height: max(52px, 14cqw)`. */
  minHeight: 52,
  cqwMinHeight: 0.14,
  /** `font-size: 1.15rem`. */
  fontSize: 18.4,
  lineHeight: 1.2,
  borderWidth: 2,
  /** `.ride-actions button`: min-height 54, `clamp(1rem, 4.7cqw, 1.3rem)`. */
  rideMinHeight: 54,
  rideFont: { minPx: 16, cqw: 0.047, maxPx: 20.8 },
  /** `button:active { filter: brightness(.91) }`. */
  pressedBrightness: 0.91,
} as const;

/** The widest column the prototype uses (`main { width: min(454px, 100%) }`). */
export const ALPINE_MAX_WIDTH = 454;
/** Horizontal padding of the screens (`5.5%`). */
export const ALPINE_SCREEN_PADDING = 0.055;

/** `--av-brown-ad752f`: the short rule under the heading (RIDE). */
export const ALPINE_RULE = { color: '#ad752f', width: 47, height: 4, radius: 2 } as const;

/** Night RIDE action button shadow: `0 3px 4px var(--av-shade-55341655)`. */
export const ALPINE_NIGHT_ACTION_SHADOW = { x: 0, y: 3, blur: 4, color: '#55341655' } as const;

/**
 * Values of the entry screens (WEJSCIE-01, #470) that the tokens above do not carry.
 * Source: `docs/design/4velo/design-system/WEJSCIE-01` (design branch, commit 56e8809f)
 * and the e5-10 `components.css` / `r1/style.css` it loads. rem → dp at 1rem = 16.
 */
export const ALPINE_ENTRY = {
  /** `.pad`: 6 % side padding. */
  sidePadding: 0.06,
  /** `h1`: clamp(1.75rem, 8.6cqw, 2.5rem). */
  title: { minPx: 28, cqw: 0.086, maxPx: 40 },
  /** `small`: .8rem, tracking .14em. */
  eyebrow: { fontSize: 12.8, letterSpacing: 1.792 },
  /** `.av-field--input`: .65rem .8rem. */
  fieldPad: { vertical: 10.4, horizontal: 12.8 },
  /** `[aria-invalid=true]`: 1px inner ring. */
  fieldInvalidRing: { inset: true, x: 0, y: 0, blur: 0, spread: 1, color: '#8e2921' },
  /** One focus ring: 3px, 2px gap. */
  focusRing: { width: 3, offset: 2 },
  /** Chosen tile: 2px inner ring in `--av-check`. */
  pickRing: { inset: true, x: 0, y: 0, blur: 0, spread: 2, color: '#784718' },
  /** `.sum dt`: `--av-brown-594a39`. */
  summaryLabel: '#594a39',
  /** Logo on the loading screen; equal to the widest logo the system splash can show. */
  splashLogoWidth: 200,
  /** Illustration fades into the page: transparent → 10 % … 85 % → transparent. */
  heroFade: {
    colors: ['#fffaf4', '#fffaf400', '#fffaf400', '#fffaf4'],
    locations: [0, 0.1, 0.85, 1],
  },
} as const;

/**
 * One-word screen titles (36 px at 360 dp) grow up to this factor, so that a long word is
 * not split; they stay larger than the body text at 200 %.
 */
export const ALPINE_TITLE_MAX_SCALE = 1.3;
/** The same for a title with a 12-letter word ("Podsumowanie"), which at 1.3 is as wide as the screen. */
export const ALPINE_LONG_TITLE_MAX_SCALE = 1.2;

/**
 * Line height of titles. Android cuts what does not fit in the line: with Instrument Sans
 * the tails of p, y, g, j need 1.15 and the accents of capitals 1.18 of the font size.
 */
export const ALPINE_TITLE_LINE_HEIGHT = 1.2;

/** Today (#479), from e5-10 `r1-f/today.css`. */
export const ALPINE_TODAY = {
  heroHeight: 238,
  /** Left to right, so the text keeps its contrast over the picture. */
  heroShade: { colors: ['#fffbf6', '#fffaf3f3', '#fffaf394', '#fffaf300'], locations: [0.08, 0.27, 0.49, 0.73] },
  heroFade: { colors: ['#fffaf400', '#fffaf4'] },
  /** `h2`: 1.25rem. */
  heading: { fontSize: 20, lineHeight: 20 * ALPINE_TITLE_LINE_HEIGHT },
} as const;

/**
 * The way to start a ride: Start in the tab bar, "Rozpocznij zapis" and "Rozpocznij jazdę".
 * ZAKLADKI-01 `start-kolor`, variant 3 (design/zakladki-01, 22ac2282), chosen by the owner.
 */
export const ALPINE_START = {
  face: { colors: ['#e6ecd8', '#bccb94'] },
  /** Label, icons and the outline of the selected tab. */
  ink: '#3e5425',
  /** A little lighter than `ALPINE_BUTTON.pressedBrightness`: the label keeps 4.5:1. */
  pressedBrightness: 0.94,
  buttonShadow: [
    { x: 0, y: 2, blur: 1, color: '#576f34' },
    { x: 0, y: 6, blur: 7, color: '#54371744' },
  ],
  tabShadow: [
    { x: 0, y: 3, blur: 0, color: '#576f34' },
    { x: 0, y: 5, blur: 3, color: '#55341640' },
  ],
} as const;

/** Tab bar (#479), from e5-10 `tokens.css` (`--av-nav-*`) and `navigation.css`. */
export const ALPINE_NAV = {
  /** `--av-nav-label-size` at the 390 px reference width. */
  fontSize: 11.5,
  railFace: { colors: ['#fffaf3', '#e9daca'] },
  railShadow: [{ x: 0, y: 4, blur: 3, color: '#5534164d' }],
  selectedFace: { colors: ['#f9e7c4', '#bd996a'] },
  selectedShadow: [
    { inset: true, x: 0, y: 1, blur: 1, color: '#fff9e6' },
    { x: 0, y: 1, blur: 1, color: '#83552844' },
  ],
} as const;

/** Brightness belt of the ride screen (UKLAD-JAZDY-01, part B): day and night. */
export const ALPINE_BRIGHTNESS = {
  day: {
    ink: '#171d21',
    face: ['#fffbf6', '#efe2cf'],
    edge: '#fffdf9',
    mark: '#854811',
    markInk: '#fffbf6',
    rail: '#d5c2ab',
    knob: ['#fff9ee', '#edd8bd'],
    knobEdge: '#362514',
  },
  night: {
    ink: '#fff5e6',
    face: ['#272e33', '#272e33'],
    edge: '#4b514e',
    mark: '#ffe0a6',
    markInk: '#272e33',
    rail: '#555c56',
    knob: ['#6a4f37', '#6a4f37'],
    knobEdge: '#fff5e6',
  },
} as const;

/** Event of the Klub tab (KLUB-01, day): the own row of the ranking and the veil behind the sheet. */
export const ALPINE_CLUB = {
  mine: '#f4e3c9',
  scrim: '#171d2173',
} as const;
