import fs from 'fs';
import path from 'path';
import { FONT_LICENCES, OPEN_FONT_LICENCE } from '../../src/services/fontLicences';

const MOBILE = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(MOBILE, file), 'utf8').replace(/\r\n/g, '\n');
/** The same words: without the line breaks and the lines drawn with dashes. */
const words = (text: string) => text.replace(/^-{5,}$/gm, ' ').replace(/http:/g, 'https:').replace(/\s+/g, ' ').trim();

const packages = Object.keys(JSON.parse(read('package.json')).dependencies).filter((n) => n.startsWith('@expo-google-fonts/'));
const files = ['assets/fonts/OFL.txt', ...packages.map((name) => `node_modules/${name}/LICENSE_FONT`)];

test('every font in the app has its author and the whole licence in Settings (#529)', () => {
  expect(files).toHaveLength(FONT_LICENCES.length); // a new font needs an entry
  const shown = FONT_LICENCES.map(({ copyright }) => words(`${copyright} ${OPEN_FONT_LICENCE.join(' ')}`));
  expect(shown.sort()).toEqual(files.map((file) => words(read(file))).sort());
});

test('each entry is under the name of its font', () => {
  for (const { name, copyright } of FONT_LICENCES) expect(copyright).toContain(`The ${name} Project Authors`);
});
