import {
  ALPINE_BUSY_OPACITY,
  ALPINE_CHECK_SIZE,
  ALPINE_DAY,
  ALPINE_DAY_COMPONENT,
  ALPINE_FONT_FAMILY,
  ALPINE_NIGHT_RIDE,
  ALPINE_RADIUS,
  ALPINE_TYPE,
} from '../../src/theme/alpineIvory';

/** Expected values transcribed from prototypes/e5-10/shared/tokens.css (bfe41e24). */
describe('ALPINE IVORY tokens match tokens.css', () => {
  it('day semantic colours', () => {
    expect(ALPINE_DAY).toEqual({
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
    });
  });

  it('primary button A gradient and shadow', () => {
    expect(ALPINE_DAY_COMPONENT.btnAFace).toEqual({
      colors: ['#fff9ee', '#edd8bd', '#d1af84'],
      locations: [0, 0.47, 1],
    });
    expect(ALPINE_DAY_COMPONENT.btnAShadow).toEqual([
      { inset: true, x: 0, y: 2, blur: 3, color: '#fff9' },
      { inset: true, x: 0, y: -3, blur: 4, color: '#b2834b50' },
      { x: 0, y: 2, blur: 1, color: '#b98550' },
      { x: 0, y: 6, blur: 7, color: '#54371744' },
    ]);
  });

  it('secondary button, card, screen and RIDE end faces', () => {
    expect(ALPINE_DAY_COMPONENT.btnSecondaryFace.colors).toEqual(['#fffefa', '#f8ebd9']);
    expect(ALPINE_DAY_COMPONENT.cardFace.colors).toEqual(['#fffdf8', '#f1e2ce']);
    expect(ALPINE_DAY_COMPONENT.screenFace).toEqual({
      colors: ['#fffaf4', '#fffaf4', '#f7ecdd'],
      locations: [0, 0.4, 1],
    });
    expect(ALPINE_DAY_COMPONENT.screenFaceFlat.colors).toEqual(['#fffaf4', '#f7ecdd']);
    expect(ALPINE_DAY_COMPONENT.rideEndFace.colors).toEqual(['#fff9f3', '#e5b496']);
  });

  it('chips (day and night)', () => {
    expect(ALPINE_DAY_COMPONENT.chip).toEqual({
      ink: '#3e5425',
      face: '#e6ecd8',
      pausedInk: '#763f09',
      pausedFace: '#f4e3c9',
    });
    expect(ALPINE_NIGHT_RIDE.chip).toEqual({
      ink: '#def1bd',
      face: '#30412b',
      pausedInk: '#ffe0a6',
      pausedFace: '#4b3521',
    });
  });

  it('night RIDE', () => {
    expect(ALPINE_NIGHT_RIDE).toMatchObject({
      screenFace: { colors: ['#22272c', '#14181b'] },
      ink: '#fff5e6',
      focus: '#8ec5ec',
      actionFace: '#6a4f37',
      actionEdge: '#857459',
      actionInk: '#fff5e6',
      endFace: '#653224',
      endEdge: '#986953',
      endInk: '#ffe0cc',
      speedFace: '#272e33',
      speedBorder: '#4b514e',
      gridBorder: '#555c56',
    });
  });

  it('shape, type and font family constants', () => {
    expect(ALPINE_RADIUS).toEqual({ field: 12, card: 18, btnA: 48, btnCompact: 16, chip: 25.6, tile: 18 });
    expect(ALPINE_CHECK_SIZE).toBeCloseTo(22.4);
    expect(ALPINE_BUSY_OPACITY).toBe(0.8);
    expect(ALPINE_TYPE.rideSpeed).toEqual({ minRem: 3, cqw: 23, maxRem: 6 });
    expect(ALPINE_TYPE.rideMetric).toEqual({ minRem: 1.16, cqw: 7.8, maxRem: 2.12 });
    expect(ALPINE_TYPE.trackingDisplay).toBe(-0.04);
    expect(ALPINE_FONT_FAMILY).toEqual({
      regular: 'InstrumentSans-Regular',
      bold: 'InstrumentSans-Bold',
    });
  });
});

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length !== 6) throw new Error(`opaque hex expected: ${hex}`);
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

describe('ALPINE IVORY WCAG contrast (computed from the token values)', () => {
  const D = ALPINE_DAY;
  const C = ALPINE_DAY_COMPONENT;
  const N = ALPINE_NIGHT_RIDE;

  const textPairs: Array<[string, string, string]> = [
    ['ink on bgTop', D.ink, D.bgTop],
    ['ink on bgBottom', D.ink, D.bgBottom],
    ['ink on cardTop', D.ink, D.cardTop],
    ['ink on cardBottom', D.ink, D.cardBottom],
    ['ink on field', D.ink, D.field],
    ['label on bgTop', D.label, D.bgTop],
    ['label on cardBottom', D.label, D.cardBottom],
    ['error on bgTop', D.error, D.bgTop],
    ['error on field', D.error, D.field],
    ['inkButton on btnA top', D.inkButton, C.btnAFace.colors[0]],
    ['inkButton on btnA mid', D.inkButton, C.btnAFace.colors[1]],
    ['inkButton on btnA bottom', D.inkButton, C.btnAFace.colors[2]],
    ['inkButton on secondary top', D.inkButton, C.btnSecondaryFace.colors[0]],
    ['inkButton on secondary bottom', D.inkButton, C.btnSecondaryFace.colors[1]],
    ['inkButton on ride end top', D.inkButton, C.rideEndFace.colors[0]],
    ['inkButton on ride end bottom', D.inkButton, C.rideEndFace.colors[1]],
    ['disabled ink on disabled face', D.disabledInk, D.disabledFace],
    ['chip ink on chip face', C.chip.ink, C.chip.face],
    ['chip paused ink on paused face', C.chip.pausedInk, C.chip.pausedFace],
    ['night ink on night top', N.ink, N.screenFace.colors[0]],
    ['night ink on night bottom', N.ink, N.screenFace.colors[1]],
    ['night ink on speed tile', N.ink, N.speedFace],
    ['night action ink on action face', N.actionInk, N.actionFace],
    ['night end ink on end face', N.endInk, N.endFace],
    ['night chip ink on chip face', N.chip.ink, N.chip.face],
    ['night chip paused ink on paused face', N.chip.pausedInk, N.chip.pausedFace],
  ];

  it.each(textPairs)('text >= 4.5:1 — %s', (_name, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  const uiPairs: Array<[string, string, string]> = [
    ['focus ring on bgTop', D.focus, D.bgTop],
    ['focus ring on bgBottom', D.focus, D.bgBottom],
    ['field border on field', D.fieldBorder, D.field],
    ['check on field', D.check, D.field],
    ['night focus on night top', N.focus, N.screenFace.colors[0]],
    ['night focus on night bottom', N.focus, N.screenFace.colors[1]],
    ['night action edge on night top', N.actionEdge, N.screenFace.colors[1]],
  ];

  it.each(uiPairs)('UI element >= 3:1 — %s', (_name, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(3);
  });
});
