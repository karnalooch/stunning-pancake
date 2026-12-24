import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { appFonts, buildAppLicences, licenceFromReadme, readSources, repositoryOf, scanProduction, SOURCES_DIR, virtualStoreSettings } from './generate-app-licences.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'app-licences-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

const MIT = 'Copyright (c) 2020 Someone\n\nPermission is hereby granted, free of charge.\nTHE SOFTWARE IS PROVIDED "AS IS".';
let made = 0;
function pkg(files, { name = 'a', license = 'MIT', repository } = {}) {
  const path = join(tmp, String((made += 1)));
  mkdirSync(path);
  writeFileSync(join(path, 'package.json'), JSON.stringify({ name, repository }));
  for (const [file, text] of Object.entries(files)) writeFileSync(join(path, file), text);
  return { name, version: '1.0.0', license, path };
}
const sources = { package: {}, repository: { 'github.com/o/r': { file: 'copy.txt', license: 'MIT' } } };
const sourcesDir = join(tmp, 'sources');
mkdirSync(sourcesDir);
writeFileSync(join(sourcesDir, 'copy.txt'), `the copy\n${MIT}`);
const build = (entries) => buildAppLicences(entries, { sources, sourcesDir });
const textsOf = ({ licences }, i = 0) => licences.packages[i].texts.map((t) => licences.texts[t]);

test('the licence and notice files of the package, equal texts once', () => {
  const made = build([pkg({ LICENSE: `${MIT}\r\n`, NOTICE: 'a notice' }), pkg({ 'LICENSE.md': MIT }, { name: 'b' })]);
  assert.deepEqual(made.problems, []);
  assert.deepEqual(textsOf(made, 0), [MIT, 'a notice']);
  assert.deepEqual(textsOf(made, 1), [MIT]);
  assert.equal(made.licences.texts.length, 2);
});

test('without a file: the copy of its repository, only for the licence it was made for', () => {
  const found = build([pkg({}, { repository: { url: 'git+https://github.com/O/R.git' } })]);
  assert.match(textsOf(found)[0], /^the copy/);
  const other = build([pkg({}, { repository: 'o/r', license: 'ISC' })]);
  assert.match(other.problems[0], /a@1\.0\.0: no licence text/);
});

test('without a file or copy: the whole licence in the README, not the mere name of it', () => {
  const readme = `# a\n\n## License\n\n${MIT}\n\n## Other\n\nno`;
  assert.equal(textsOf(build([pkg({ 'README.md': readme })]))[0], MIT);
  assert.equal(licenceFromReadme(`# a\n\nLicense\n-------\n\n${MIT}\n\n[x]: http://x`), MIT);
  assert.equal(licenceFromReadme('## License\n\nMIT\n'), null);
});

test('no text stops it, so does a licence that is not allowed and an empty list', () => {
  assert.match(build([pkg({ 'README.md': '## License\nMIT' })]).problems[0], /no licence text/);
  assert.match(build([pkg({ LICENSE: 'x' }, { license: 'GPL-3.0' })]).problems[0], /not allowed/);
  assert.match(build([]).problems[0], /no package/);
});

test('the repository of a package, however it is written', () => {
  for (const repository of ['github:o/r', 'o/r', 'ssh://git@github.com/o/r.git', { url: 'https://github.com/o/r#main' }]) {
    assert.equal(repositoryOf({ repository }), 'github.com/o/r', JSON.stringify(repository));
  }
  assert.equal(repositoryOf({}), null);
});

test('every listed copy is there, and the fonts have their texts', () => {
  const real = readSources();
  for (const { file, license } of [...Object.values(real.package), ...Object.values(real.repository)]) {
    assert.ok(license && readFileSync(join(SOURCES_DIR, file), 'utf8').length > 500, file);
  }
  const fonts = appFonts(join(dirname(fileURLToPath(import.meta.url)), '../..'));
  assert.deepEqual(fonts.map((f) => [f.name, f.license]), [['Instrument Sans font', 'OFL-1.1'], ['Roboto Medium font', 'Apache-2.0']]);
  assert.match(fonts[0].text, /SIL OPEN FONT LICENSE/);
});

test('an exception for one version stops at another, also with a licence file of its own', () => {
  const pinned = { package: { a: { file: 'copy.txt', license: 'MIT', version: '1.0.0' } }, repository: {} };
  const same = buildAppLicences([pkg({})], { sources: pinned, sourcesDir });
  assert.deepEqual(same.problems, []);
  for (const files of [{}, { LICENSE: MIT }]) {
    const next = buildAppLicences([{ ...pkg(files), version: '1.0.1' }], { sources: pinned, sourcesDir });
    assert.match(next.problems[0], /a@1\.0\.1: the exception in sources\.json is for 1\.0\.0 only/);
  }
  assert.equal(readSources().package['@expo/xcpretty'].version, '4.4.4');
});


// The Windows release build installs into a short virtual store and then puts the usual
// pnpm-workspace.yaml back, before Gradle and Metro run the generator.
test('a moved virtual store is still read (pnpm)', () => {
  const root = join(tmp, 'moved');
  const write = (file, text) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  };
  const name = 'a-dependency-with-a-name-longer-than-the-short-store-allows';
  const usual = `packages:\n  - mobile\nstoreDir: ${JSON.stringify(join(root, 'store'))}\nvirtualStoreDirMaxLength: 40\n`;
  write('package.json', JSON.stringify({ name: 'root', private: true }));
  write('mobile/package.json', JSON.stringify({ name: '@4velo/mobile', version: '1.0.0', dependencies: { [name]: 'file:../dep' } }));
  write('dep/package.json', JSON.stringify({ name, version: '1.0.0', license: 'MIT' }));
  write('dep/LICENSE', MIT);
  const short = usual.replace('Length: 40', 'Length: 16');
  write('pnpm-workspace.yaml', `${short}virtualStoreDir: ${JSON.stringify(join(root, 'v'))}\n`);
  execSync('pnpm install --offline --no-frozen-lockfile', { cwd: root, stdio: 'pipe', timeout: 300_000 });
  write('pnpm-workspace.yaml', usual);

  const found = scanProduction(root);
  assert.deepEqual(found.map((e) => [e.name, e.license]), [[name, 'MIT']]);
  assert.deepEqual(buildAppLicences(found, { sources, sourcesDir }).problems, []);
});

test('no .modules.yaml leaves pnpm alone, an unreadable one says so', () => {
  const root = join(tmp, 'modules');
  mkdirSync(join(root, 'node_modules'), { recursive: true });
  assert.deepEqual(virtualStoreSettings(root), {});
  writeFileSync(join(root, 'node_modules/.modules.yaml'), 'layoutVersion: 5');
  assert.throws(() => virtualStoreSettings(root), /cannot read .*\.modules\.yaml/);
});
