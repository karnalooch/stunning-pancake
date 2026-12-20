import fs from 'fs';
import path from 'path';
import { MAP_NOTICE, MAP_SOURCES } from '../../src/map/mapSources';

const read = (file: string) => fs.readFileSync(path.resolve(__dirname, '../../assets/map', file), 'utf8');

test('Settings has the whole notice of the map style', () => {
  expect(MAP_NOTICE).toEqual(read('NOTICE.md').split(/\r?\n/).filter((line) => line.trim()));
  expect(new Set(MAP_NOTICE).size).toBe(MAP_NOTICE.length); // the lines are keys on the screen
});

test('everyone the map style names is written on the map', () => {
  const style = JSON.parse(read('4velo-ride-v1.json')) as { sources: Record<string, { attribution?: string }> };
  const credits = Object.values(style.sources).map(({ attribution }) => attribution ?? '').join(' ');
  expect(credits.match(/©\s*\w+/g)).toEqual(MAP_SOURCES.map(({ name }) => `© ${name}`));
});
