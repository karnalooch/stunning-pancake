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
