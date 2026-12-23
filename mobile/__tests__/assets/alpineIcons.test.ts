import fs from 'fs';
import path from 'path';

import {
  ALPINE_ICON_NAMES,
  ALPINE_ICONS,
  ALPINE_LOGO,
  ALPINE_STATUS_ICONS,
  ALPINE_TAB_ICON_NAMES,
  RIDE_STATUS_ICONS,
  getAlpineIcon,
} from '../../src/presentation/alpine/icons';

const MOBILE = path.resolve(__dirname, '..', '..');
const DIR = path.join(MOBILE, 'assets/ui/alpine');
const SIZES: Array<[string, number]> = [
  ['', 24],
  ['@2x', 48],
  ['@3x', 72],
];

function pngInfo(file: string): { w: number; h: number; colorType: number } {
  const buf = fs.readFileSync(file);
  expect(buf.subarray(1, 4).toString()).toBe('PNG');
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), colorType: buf.readUInt8(25) };
}

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === '.expo') continue;
      walk(full, out);
    } else out.push(full);
  }
  return out;
}

describe('ALPINE icons (PNG, style B)', () => {
  it('has 12 names', () => {
    expect(ALPINE_ICON_NAMES).toHaveLength(12);
  });

  for (const theme of ['day', 'night'] as const) {
    it(`${theme}: every icon exists at 1x/2x/3x = 24/48/72 px RGBA`, () => {
      for (const name of ALPINE_ICON_NAMES) {
        for (const [suffix, px] of SIZES) {
          const info = pngInfo(path.join(DIR, theme, `${name}${suffix}.png`));
          expect([info.w, info.h]).toEqual([px, px]);
          expect(info.colorType).toBe(6); // RGBA, transparent background
        }
      }
    });

    it(`${theme}: directory holds exactly the declared files`, () => {
      const expected = ALPINE_ICON_NAMES.flatMap((n) => SIZES.map(([s]) => `${n}${s}.png`)).sort();
      expect(fs.readdirSync(path.join(DIR, theme)).sort()).toEqual(expected);
    });

    it(`${theme}: loader returns an asset for every name`, () => {
      for (const name of ALPINE_ICON_NAMES) {
        expect(ALPINE_ICONS[theme][name]).toBeDefined();
        expect(getAlpineIcon(theme, name)).toBe(ALPINE_ICONS[theme][name]);
      }
    });
  }

  it('status bar of the ride: one tinted set, every file used, 1x/2x/3x = 24/48/72 px RGBA', () => {
    const names = Object.keys(RIDE_STATUS_ICONS);
    // `ui-sun`: the brightness button of the ride screen, tinted like the bar.
    const used = [...names, ...Object.keys(ALPINE_STATUS_ICONS).map((n) => `ui-${n}`), 'ui-sun'];
    const files = used.flatMap((n) => SIZES.map(([s]) => `${n}${s}.png`)).sort();
    expect(fs.readdirSync(path.join(DIR, 'status')).sort()).toEqual(files);
    for (const name of names) {
      for (const [suffix, px] of SIZES) {
        expect(pngInfo(path.join(DIR, 'status', `${name}${suffix}.png`))).toEqual({ w: px, h: px, colorType: 6 });
      }
    }
  });

  it('the Settings icon: 1x/2x/3x = 24/48/72 px RGBA', () => {
    for (const [suffix, px] of SIZES) {
      expect(pngInfo(path.join(DIR, `ui-koronka${suffix}.png`))).toEqual({ w: px, h: px, colorType: 6 });
    }
  });

  it('the eye of the event consent: 1x/2x/3x = 24/48/72 px RGBA', () => {
    for (const [suffix, px] of SIZES) {
      expect(pngInfo(path.join(DIR, `ui-eye${suffix}.png`))).toEqual({ w: px, h: px, colorType: 6 });
    }
  });

  it('logo PNG exists (single approved file, no @2x/@3x available)', () => {
    const info = pngInfo(path.join(DIR, 'logo.png'));
    expect([info.w, info.h]).toEqual([524, 120]);
    expect(ALPINE_LOGO).toBeDefined();
  });

  it('maps the five existing tabs to approved icons (plan 3.2, P1=A)', () => {
    expect(ALPINE_TAB_ICON_NAMES).toEqual({
      Today: 'nav-today',
      Discover: 'nav-map',
      StartRide: 'ui-play',
      Club: 'nav-teams',
      You: 'nav-account',
    });
    for (const n of Object.values(ALPINE_TAB_ICON_NAMES)) expect(ALPINE_ICON_NAMES).toContain(n);
  });

  it('the loader sources contain no SVG and no react-native-svg', () => {
    const src = fs.readFileSync(path.join(MOBILE, 'src/presentation/alpine/icons.ts'), 'utf8');
    expect(src).not.toMatch(/\.svg|react-native-svg/);
  });
});

describe('no SVG in the mobile app', () => {
  it('mobile/assets and mobile/src contain no .svg files', () => {
    const svgs = [...walk(path.join(MOBILE, 'assets')), ...walk(path.join(MOBILE, 'src'))].filter((f) =>
      /\.svg$/i.test(f),
    );
    expect(svgs).toEqual([]);
  });

  it('mobile/src does not import react-native-svg', () => {
    const hits = walk(path.join(MOBILE, 'src'))
      .filter((f) => /\.(ts|tsx)$/.test(f))
      .filter((f) => /react-native-svg/.test(fs.readFileSync(f, 'utf8')))
      .filter((f) => !f.endsWith(`${path.sep}presentation${path.sep}alpine${path.sep}icons.ts`));
    expect(hits).toEqual([]);
  });
});
