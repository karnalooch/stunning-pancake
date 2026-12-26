import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

/** Build-time art and the governed illustration of the entry screens (WEJSCIE-01, #470). */
const MOBILE = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(MOBILE, file));
const png = (file: string) => {
  const buf = read(file);
  expect(buf.subarray(1, 4).toString()).toBe('PNG');
  return { size: [buf.readUInt32BE(16), buf.readUInt32BE(20)], alpha: buf.readUInt8(25) === 6 };
};

test('launcher icon layers and splash have the sizes the build expects', () => {
  expect(png('assets/icon.png')).toEqual({ size: [1024, 1024], alpha: false });
  expect(png('assets/adaptive-icon.png')).toEqual({ size: [432, 432], alpha: true });
  expect(png('assets/adaptive-icon-background.png')).toEqual({ size: [432, 432], alpha: false });
  expect(png('assets/splash-icon.png')).toEqual({ size: [1200, 1200], alpha: true });
});

test('app.config.js uses them; the splash background is the one of the loading screen', () => {
  const config = read('app.config.js').toString();
  for (const file of ['icon', 'splash-icon', 'adaptive-icon', 'adaptive-icon-background']) {
    expect(config).toContain(`"./assets/${file}.png"`);
  }
  expect(config.match(/"backgroundColor": "#fffaf4"/g)).toHaveLength(2);
});

test('message icons exist at 1x/2x/3x', () => {
  for (const name of ['ui-alert', 'ui-offline']) {
    for (const [suffix, px] of [['', 24], ['@2x', 48], ['@3x', 72]] as const) {
      expect(png(`assets/ui/alpine/status/${name}${suffix}.png`)).toEqual({ size: [px, px], alpha: true });
    }
  }
});

test.each([
  ['auth_welcome_hero_v1', 'assets/ui/alpine/hero.png'],
  ['auth_welcome_hero_v2', 'assets/ui/alpine/hero-welcome.png'],
])('the illustration %s is the governed file', (assetId, file) => {
  const policy = JSON.parse(read('../assets/ASSET_GOVERNANCE_V1.json').toString()) as {
    productionTargets: { id: string; provenance?: { sha256: string; sourceReference: string } }[];
  };
  const provenance = policy.productionTargets.find(({ id }) => id === assetId)?.provenance;
  expect(provenance?.sourceReference).toBe(`mobile/${file}`);
  const digest = crypto.createHash('sha256').update(read(file)).digest('hex');
  expect(provenance?.sha256).toBe(digest);
  expect(png(file).size).toEqual([908, 606]);
});

test('names of the old start of the app are gone', () => {
  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : [full];
    });
  const hits = walk(path.join(MOBILE, 'src')).filter((file) =>
    /cyklo-quest|siedlce gp|critical error/i.test(fs.readFileSync(file, 'utf8')),
  );
  expect(hits).toEqual([]);
});
