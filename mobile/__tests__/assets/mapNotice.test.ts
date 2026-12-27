import fs from 'fs';
import path from 'path';
import { MAP_NOTICE, MAP_SOURCES } from '../../src/map/mapSources';

const read = (file: string) => fs.readFileSync(path.resolve(__dirname, '../../assets/map', file), 'utf8');

test('Settings has the whole notice of the map style', () => {
  expect(MAP_NOTICE).toEqual(read('NOTICE.md').split(/\r?\n/).filter((line) => line.trim()));
  expect(new Set(MAP_NOTICE).size).toBe(MAP_NOTICE.length); // the lines are keys on the screen
});

test('the notice names the font of the map style', () => {
  const fonts = ['4velo-ride-v1.json', '4velo-ride-night-v1.json']
    .flatMap((file) => read(file).match(/"text-font":\s*\[[^\]]*\]/g) ?? []);
  expect(fonts.length).toBeGreaterThan(0);
  for (const font of fonts) expect(font).toMatch(/\[\s*"Noto Sans (Regular|Italic|Bold)"\s*\]/);
  expect(MAP_NOTICE.filter((line) => line.startsWith('- Noto Sans fonts: Copyright'))).toHaveLength(1);
});

test('everyone the map style names is written on the map', () => {
  const style = JSON.parse(read('4velo-ride-v1.json')) as { sources: Record<string, { attribution?: string }> };
  const credits = Object.values(style.sources).map(({ attribution }) => attribution ?? '').join(' ');
  expect(credits.match(/©\s*\w+/g)).toEqual(MAP_SOURCES.map(({ name }) => `© ${name}`));
});
