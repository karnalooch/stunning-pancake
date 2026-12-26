#!/usr/bin/env node
/**
 * Open source notices of the mobile app: every production package of @4velo/mobile, the fonts and the
 * native libraries (licences/native), with the full text of their licences, for the screen "Open source licences". Written while the app is
 * built (mobile/metro.config.js: APK and over-the-air fix alike), never committed.
 *
 *   node scripts/compliance/generate-app-licences.mjs [--check]
 *
 * --check  only verifies, writes nothing.
 *
 * A package without a licence text, or with a licence that is not allowed, stops it.
 * A text is taken from, in this order:
 *  1. the licence and notice files of the installed package,
 *  2. licences/npm/sources.json: a copy of the file of its repository,
 *  3. the whole licence written out in its README.
 */

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nativeEntries } from './native-licences.mjs';
import { BUNDLED_FONTS, defaultRun, evaluateNpmPackage, parsePnpmLicensesJson } from './pnpm-licenses.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
export const SOURCES_DIR = join(HERE, 'licences/npm');
export const OUTPUT = join(ROOT, 'mobile/generated/licences.json');

const LICENCE_FILE = /^(licen[cs]e|copying|unlicense)/i;
const NOTICE_FILE = /^(notice|third.?party)/i;

const clean = (text) =>
  text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').replace(/^\n+/, '').trimEnd();

export const readSources = (dir = SOURCES_DIR) => JSON.parse(readFileSync(join(dir, 'sources.json'), 'utf8'));

/** `github.com/owner/name`, lower case, from any of the ways package.json writes it. */
export function repositoryOf(manifest) {
  const value = manifest.repository?.url ?? manifest.repository;
  if (typeof value !== 'string') return null;
  const found =
    value.match(/github(?:\.com)?[:/]+([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:[/#]|$)/i) ??
    value.match(/^()([\w.-]+\/[\w.-]+)$/);
  if (!found) return null;
  const path = found[1] ? `${found[1]}/${found[2]}` : found[2];
  return `github.com/${path}`.toLowerCase();
}

/** A licence written out in full, with who holds the copyright; a mere "MIT" is not one. */
export function licenceFromReadme(readme) {
  const text = clean(readme).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const heading = text.match(/^(#+ *Licen[cs]e *|Licen[cs]e\n-+)$/im);
  if (!heading) return null;
  const rest = text.slice(heading.index + heading[0].length);
  const section = clean(rest.split(/^(?:#+ |\[[^\]]+\]: )/m)[0]);
  return /copyright/i.test(section) && /Permission is hereby granted[\s\S]+AS IS/i.test(section) ? section : null;
}

/** The texts of one installed package, or null when there is none. */
export function textsOfPackage({ name, version, license, path }, sources, sourcesDir = SOURCES_DIR) {
  // An exception accepted for one version says nothing about another: it has to be looked at again.
  const pinned = sources.package[name]?.version;
  if (pinned && pinned !== version) return null;
  const files = readdirSync(path, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort();
  const read = (file) => clean(readFileSync(join(path, file), 'utf8'));
  const notices = files.filter((file) => NOTICE_FILE.test(file)).map(read);
  const own = files.filter((file) => LICENCE_FILE.test(file)).map(read).filter(Boolean);
  if (own.length) return [...own, ...notices];

  const manifest = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8'));
  const known = sources.package[name] ?? sources.repository[repositoryOf(manifest) ?? ''];
  // Another licence than the copy was made for: the copy says nothing about it.
  if (known && known.license === license) return [clean(readFileSync(join(sourcesDir, known.file), 'utf8')), ...notices];

  const readme = files.find((file) => /^readme/i.test(file));
  const written = readme ? licenceFromReadme(read(readme)) : null;
  return written ? [written, ...notices] : null;
}

/** `entries` from parsePnpmLicensesJson; `fonts` are what no package reports. */
export function buildAppLicences(entries, { sources = readSources(), sourcesDir = SOURCES_DIR, fonts = [], native = [] } = {}) {
  const problems = [];
  const texts = [];
  const index = (text) => (texts.includes(text) ? texts.indexOf(text) : texts.push(text) - 1);
  const packages = [];
  const sorted = [...entries].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.version < b.version ? -1 : 1));
  for (const entry of sorted) {
    const id = `${entry.name}@${entry.version}`;
    if (evaluateNpmPackage(entry.name, entry.version, entry.license).verdict === 'deny') {
      problems.push(`${id}: licence "${entry.license}" is not allowed`);
      continue;
    }
    const found = textsOfPackage(entry, sources, sourcesDir);
    if (!found) {
      const pinned = sources.package[entry.name]?.version;
      problems.push(
        pinned && pinned !== entry.version
          ? `${id}: the exception in sources.json is for ${pinned} only; check the licence of this version`
          : `${id}: no licence text (${entry.license}); add it to scripts/compliance/licences/npm/sources.json`,
      );
      continue;
    }
    packages.push({ name: entry.name, version: entry.version, license: entry.license, texts: found.map(index) });
  }
  if (!packages.length) problems.push('no package at all');
  for (const font of fonts) {
    packages.push({ name: font.name, version: '', license: font.license, texts: [index(clean(font.text))] });
  }
  for (const { texts: own, ...item } of native) packages.push({ ...item, texts: own.map(index) });
  return { licences: { packages, texts }, problems };
}

/** The fonts in the app that are no pnpm package. */
export const appFonts = (root = ROOT) =>
  BUNDLED_FONTS.map(({ title, note, file }) => ({
    name: title.split(' — ')[0].replace(/,.*$/, ''),
    license: title.match(/\(([^()]+)\)$/)[1],
    text: `${note}\n\n${readFileSync(join(root, file), 'utf8')}`,
  }));

/**
 * Where the install in `root` really put its virtual store. The Windows release build installs into a
 * short one and restores pnpm-workspace.yaml before the bundle; pnpm would then look in node_modules/.pnpm
 * and report "Unknown". Without node_modules/.modules.yaml pnpm is left to its own settings.
 */
export function virtualStoreSettings(root) {
  const file = join(root, 'node_modules/.modules.yaml');
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
  let modules;
  try {
    modules = JSON.parse(text);
  } catch (error) {
    throw new Error(`app licences: cannot read ${file} (not JSON): ${error.message}`);
  }
  const { virtualStoreDir: dir, virtualStoreDirMaxLength: length } = modules;
  return {
    ...(dir && { pnpm_config_virtual_store_dir: resolve(root, 'node_modules', dir) }),
    ...(length && { pnpm_config_virtual_store_dir_max_length: String(length) }),
  };
}

/** The licences of the production packages of the app, as pnpm reports them for the install in `root`. */
export function scanProduction(root = ROOT) {
  const args = ['--filter', '@4velo/mobile', 'licenses', 'list', '--prod', '--json'];
  const scan = defaultRun(args, root, virtualStoreSettings(root));
  return [...parsePnpmLicensesJson(scan, 'mobile production').values()];
}

/** What is written now; nothing when there is no file yet. */
function current() {
  try {
    return readFileSync(OUTPUT, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function main(argv) {
  const check = argv.includes('--check');
  const entries = scanProduction();
  const { licences, problems } = buildAppLicences(entries, { fonts: appFonts(), native: nativeEntries() });
  if (problems.length) {
    console.error(`app licences: FAIL\n  - ${problems.join('\n  - ')}`);
    return 1;
  }
  if (!check) {
    mkdirSync(dirname(OUTPUT), { recursive: true });
    const next = `${JSON.stringify(licences)}\n`;
    // Written only when it differs, so Metro does not see a change at every start.
    if (current() !== next) writeFileSync(OUTPUT, next);
  }
  console.log(`app licences: ${licences.packages.length} entries, ${licences.texts.length} texts`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
