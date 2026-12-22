import fs from 'fs';
import path from 'path';
import { ANDROID_FONT_LICENCE, APACHE_LICENCE, FONT_LICENCES, OPEN_FONT_LICENCE } from '../../src/services/fontLicences';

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

test('the font from the Android library has its author and licence, also in the notices', () => {
  const [terms = ''] = read('../scripts/compliance/licences/Apache-2.0.txt').split('APPENDIX:');
  expect(words(APACHE_LICENCE.join(' '))).toBe(words(terms));
  // The library that brings the font. Once it is gone, so can be the entry.
  expect(read('node_modules/expo-audio/android/build.gradle')).toContain('androidx.media3:media3-ui:');
  const notices = read('../THIRD_PARTY_NOTICES.md');
  for (const { copyright } of [...FONT_LICENCES, ANDROID_FONT_LICENCE]) expect(notices).toContain(copyright);
  expect(words(notices)).toContain(words(terms));
});

test('each entry is under the name of its font', () => {
  for (const { name, copyright } of FONT_LICENCES) expect(copyright).toContain(`The ${name} Project Authors`);
});
