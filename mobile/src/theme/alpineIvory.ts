/**
 * ALPINE IVORY, Assembly 01: the first daylight chrome tokens.
 * Source: frozen 07E E3 reference and editable Start / Dzisiaj controls.
 * Keep night chrome and the recording HUD outside this first migration.
 */
export const ALPINE_IVORY = {
  shell: '#F5F1E9',
  shellEdge: '#C7A77D',
  ink: '#201B14',
  mutedInk: '#584A33',
  selected: ['#FFF8E9', '#EAD8BC', '#C7A77D'],
  pressed: ['#EAD8BC', '#DBC4A3', '#C7A77D'],
  disabledFace: '#E7D7C2',
} as const;

export const isAlpineIvoryDaylight = (colors: {
  background: string;
  chromeNightBg: string;
}) => colors.background !== colors.chromeNightBg;
