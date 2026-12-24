/**
 * JavaScript licence scan of the REAL pnpm workspace tree (pnpm-workspace.yaml +
 * pnpm-lock.yaml), used by generate-third-party-notices.mjs.
 *
 * Fail-closed contract (same spirit as the Python side):
 *  - every workspace is scanned individually (`pnpm --filter ./<dir> licenses list --json`);
 *  - a workspace with declared dependencies and an empty scan is a problem;
 *  - the union of the per-workspace scans must equal the recursive scan (`pnpm -r`);
 *  - workspaces known to pnpm, to pnpm-workspace.yaml and to pnpm-lock.yaml must agree;
 *  - malformed / empty / contradictory pnpm output is a problem, never "0 packages";
 *  - the key of a package is name@version (one name may legally have many versions);
 *  - no fallback maps, no substring matching in --check: licences are parsed as SPDX
 *    expressions (OR passes if at least one option is allowed, AND only if all are).
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

/** SPDX ids accepted as permissive. Anything else is "unknown" and is refused. */
export const PERMISSIVE_SPDX = new Set([
  '0BSD',
  'Apache-2.0',
  'BlueOak-1.0.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'CC0-1.0',
  'ISC',
  'MIT',
  'MIT-0',
  'Python-2.0',
  'Unlicense',
]);

/**
 * Closed lists of EXACT, case-sensitive SPDX ids (no prefix, fragment or case-insensitive
 * matching). Copyleft ids that pass with a legal-review warning:
 */
const COPYLEFT_REVIEW_IDS = new Set([
  'LGPL-2.0-only',
  'LGPL-2.0-or-later',
  'LGPL-2.1-only',
  'LGPL-2.1-or-later',
  'LGPL-3.0-only',
  'LGPL-3.0-or-later',
  'LGPL-2.0',
  'LGPL-2.1',
  'LGPL-3.0',
  'MPL-2.0',
]);
/** Strong copyleft ids (known, refused). Anything not listed anywhere is "unknown", also refused. */
const DISALLOWED_IDS = new Set(
  ['GPL-1.0', 'GPL-2.0', 'GPL-3.0', 'AGPL-1.0', 'AGPL-3.0'].flatMap((id) => [id, `${id}-only`, `${id}-or-later`]),
);

/**
 * Owner-approved exceptions for EXACT name@version AND EXACT license expression.
 * They never extend PERMISSIVE_SPDX: another version, another expression or another
 * package carrying the same license (OFL-1.1, CC-BY-4.0, WTFPL) is still refused.
 * `notice` lists files (relative to the installed package) whose text is copied verbatim
 * into THIRD_PARTY_NOTICES.md because the license requires notices/attribution.
 */
const APPROVED_ON = '2026-12-18';
const APPROVED_BY = 'zatwierdzone przez właściciela';
export const VERIFIED_NPM_PACKAGES = {
  '@expo-google-fonts/press-start-2p@0.4.1': {
    license: 'MIT AND OFL-1.1',
    reason: 'Czcionka Press Start 2P (SIL OFL-1.1) dołączana do aplikacji mobilnej; OFL pozwala na osadzanie i redystrybucję przy zachowaniu noty autorskiej i tekstu licencji.',
    approvedOn: APPROVED_ON,
    approvedBy: APPROVED_BY,
    notice: { title: 'Press Start 2P font (@expo-google-fonts/press-start-2p)', files: ['LICENSE_FONT'] },
  },
  '@expo-google-fonts/silkscreen@0.4.2': {
    license: 'MIT AND OFL-1.1',
    reason: 'Czcionka Silkscreen (SIL OFL-1.1) dołączana do aplikacji mobilnej; OFL pozwala na osadzanie i redystrybucję przy zachowaniu noty autorskiej i tekstu licencji.',
    approvedOn: APPROVED_ON,
    approvedBy: APPROVED_BY,
    notice: { title: 'Silkscreen font (@expo-google-fonts/silkscreen)', files: ['LICENSE_FONT'] },
  },
  '@expo-google-fonts/vt323@0.4.1': {
    license: 'MIT AND OFL-1.1',
    reason: 'Czcionka VT323 (SIL OFL-1.1) dołączana do aplikacji mobilnej; OFL pozwala na osadzanie i redystrybucję przy zachowaniu noty autorskiej i tekstu licencji.',
    approvedOn: APPROVED_ON,
    approvedBy: APPROVED_BY,
    notice: { title: 'VT323 font (@expo-google-fonts/vt323)', files: ['LICENSE_FONT'] },
  },
  'caniuse-lite@1.0.30001810': {
    license: 'CC-BY-4.0',
    reason: 'Dane o wsparciu przeglądarek używane wyłącznie w narzędziach budowania (browserslist/babel); CC-BY-4.0 wymaga atrybucji, która jest w THIRD_PARTY_NOTICES.md.',
    approvedOn: APPROVED_ON,
    approvedBy: APPROVED_BY,
    notice: { title: 'caniuse-lite (build tooling, not shipped in the app bundle)', files: [], attribution: true },
  },
  'truncate-utf8-bytes@1.0.2': {
    license: 'WTFPL',
    reason: 'Permisywna licencja WTFPL; tranzytywna zależność deweloperska admin (electron-builder → sanitize-filename), nie trafia do aplikacji mobilnej.',
    approvedOn: APPROVED_ON,
    approvedBy: APPROVED_BY,
    notice: null,
  },
};

/** Evaluate one installed npm package: verified exact entry first, SPDX policy otherwise. */
export function evaluateNpmPackage(name, version, license) {
  const key = `${name}@${version}`;
  const verified = Object.hasOwn(VERIFIED_NPM_PACKAGES, key) ? VERIFIED_NPM_PACKAGES[key] : null;
  if (verified && license === verified.license) {
    return { verdict: 'allow', kind: null, reason: `verified exception (${verified.approvedOn}, ${verified.approvedBy})` };
  }
  return evaluateSpdx(license);
}

/**
 * Files in the mobile app that no pnpm package reports: they are in the repository or come
 * with an Android library. `file` has the text of the licence.
 */
export const BUNDLED_FONTS = [
  {
    title: 'Instrument Sans font — `mobile/assets/fonts` (OFL-1.1)',
    note: 'Source: https://github.com/Instrument/instrument-sans. The copyright notice is the first line of the text.',
    file: 'mobile/assets/fonts/OFL.txt',
  },
  {
    title: 'Roboto Medium font, digits only — `androidx.media3:media3-ui@1.8.0` (Apache-2.0)',
    note: 'Copyright 2011 Google Inc. All Rights Reserved. In the Android app only, as `res/font/roboto_medium_numbers.ttf` of the library used by `expo-audio`.',
    file: 'scripts/compliance/licences/Apache-2.0.txt',
  },
];

/** Trailing whitespace is not part of the license text; trimming it keeps the file diff-clean. */
function licenseBlock(path) {
  const text = readFileSync(path, 'utf8').replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trimEnd();
  return ['```text', text.replace(/^\n+/, ''), '```', ''];
}

export function buildBundledFontNotices(root) {
  return [
    '## Bundled fonts outside pnpm packages',
    '',
    'Texts below are copied verbatim from the files in the repository.',
    '',
    ...BUNDLED_FONTS.flatMap(({ title, note, file }) => [`### ${title}`, '', note, '', ...licenseBlock(join(root, file))]),
  ].join('\n');
}

/** Markdown section with the license texts / attributions that verified entries require. */
export function buildVerifiedNotices(entries) {
  const lines = [
    '## Bundled font licenses and required attributions',
    '',
    'Texts below are copied verbatim from the installed packages (pnpm tree). Exceptions are owner-approved for the exact name@version and license expression only.',
    '',
  ];
  const byKey = new Map(entries.map((e) => [`${e.name}@${e.version}`, e]));
  for (const [key, v] of Object.entries(VERIFIED_NPM_PACKAGES)) {
    const e = byKey.get(key);
    if (!e || e.license !== v.license || !v.notice) continue;
    lines.push(`### ${v.notice.title} — \`${key}\` (${v.license})`, '', `Approved ${v.approvedOn} (${v.approvedBy}): ${v.reason}`, '');
    if (!e.path) throw new Error(`${key}: installed package path unknown, cannot read notice files`);
    for (const file of v.notice.files) {
      const full = join(e.path, file);
      if (!existsSync(full)) throw new Error(`${key}: ${file} not found in installed package`);
      lines.push(...licenseBlock(full));
    }
    if (v.notice.attribution) {
      const pkg = JSON.parse(readFileSync(join(e.path, 'package.json'), 'utf8'));
      lines.push(
        `caniuse-lite ${pkg.version} — ${pkg.description}`,
        `Author: ${pkg.author?.name ?? 'unknown'}; repository: ${typeof pkg.repository === 'string' ? `https://github.com/${pkg.repository}` : pkg.repository?.url ?? 'unknown'}.`,
        'Licensed under Creative Commons Attribution 4.0 International (CC-BY-4.0): https://creativecommons.org/licenses/by/4.0/',
        'Full license text: the `LICENSE` file shipped in the package.',
        '',
      );
    }
  }
  return lines.join('\n');
}

const RANK = { allow: 0, warn: 1, deny: 2 };

/** Tokenise an SPDX expression; returns null for empty input. */
function tokenize(expr) {
  const tokens = String(expr).match(/\(|\)|[^\s()]+/g);
  return tokens && tokens.length ? tokens : null;
}

function classifyId(id) {
  if (PERMISSIVE_SPDX.has(id)) return { verdict: 'allow', kind: null, id };
  if (COPYLEFT_REVIEW_IDS.has(id)) return { verdict: 'warn', kind: 'copyleft', id };
  if (DISALLOWED_IDS.has(id)) return { verdict: 'deny', kind: 'disallowed', id };
  return { verdict: 'deny', kind: 'unknown', id };
}

function combineOr(parts) {
  if (parts.some((p) => p.verdict === 'allow')) return { verdict: 'allow', kind: null };
  // No fully allowed option: unknown outranks a warning, a warning outranks disallowed.
  const unknown = parts.find((p) => p.kind === 'unknown');
  if (unknown) return unknown;
  const warn = parts.find((p) => p.verdict === 'warn');
  if (warn) return warn;
  return parts[0];
}

function combineAnd(parts) {
  const unknown = parts.find((p) => p.kind === 'unknown');
  if (unknown) return unknown;
  return parts.reduce((worst, p) => (RANK[p.verdict] > RANK[worst.verdict] ? p : worst));
}

/**
 * Evaluate an SPDX licence expression.
 * @returns {{verdict:'allow'|'warn'|'deny', kind:null|'copyleft'|'disallowed'|'unknown', reason:string}}
 */
export function evaluateSpdx(expression) {
  const unknown = (reason) => ({ verdict: 'deny', kind: 'unknown', reason });
  if (typeof expression !== 'string') return unknown('licence is not a string');
  const tokens = tokenize(expression);
  if (!tokens) return unknown('empty licence');
  let pos = 0;
  const peek = () => tokens[pos];

  function parseAtom() {
    const t = tokens[pos++];
    if (t === undefined) throw new Error('unexpected end of expression');
    if (t === '(') {
      const inner = parseOr();
      if (tokens[pos++] !== ')') throw new Error('missing closing parenthesis');
      return inner;
    }
    if (t === ')' || t === 'AND' || t === 'OR' || t === 'WITH') throw new Error(`unexpected "${t}"`);
    return classifyId(t);
  }
  function parseAnd() {
    const parts = [parseAtom()];
    while (peek() === 'AND') {
      pos++;
      parts.push(parseAtom());
    }
    return parts.length === 1 ? parts[0] : combineAnd(parts);
  }
  function parseOr() {
    const parts = [parseAnd()];
    while (peek() === 'OR') {
      pos++;
      parts.push(parseAnd());
    }
    return parts.length === 1 ? parts[0] : combineOr(parts);
  }

  let result;
  try {
    result = parseOr();
    if (pos !== tokens.length) throw new Error(`unexpected "${tokens[pos]}"`);
  } catch (err) {
    return unknown(`unparseable SPDX expression (${err.message})`);
  }
  const reasons = {
    allow: 'allowed',
    warn: 'copyleft — legal review required',
    deny: result.kind === 'disallowed' ? 'disallowed license' : 'unknown license',
  };
  return { verdict: result.verdict, kind: result.kind, reason: reasons[result.verdict] };
}

/**
 * Validate and flatten the JSON printed by `pnpm licenses list --json`
 * ({ "<license>": [{ name, versions[], paths[], license, ... }] }).
 * Throws Error with a precise message on anything unexpected.
 * @returns {Map<string,{name:string,version:string,license:string,path:string}>} keyed by name@version
 */
export function parsePnpmLicensesJson(text, label = 'pnpm licenses') {
  let json;
  try {
    json = JSON.parse(text);
  } catch (err) {
    throw new Error(`${label}: output is not valid JSON (${err.message})`);
  }
  if (json === null || typeof json !== 'object' || Array.isArray(json)) {
    throw new Error(`${label}: unexpected JSON shape (expected an object keyed by license)`);
  }
  const out = new Map();
  for (const [group, items] of Object.entries(json)) {
    if (!Array.isArray(items)) throw new Error(`${label}: license group "${group}" is not an array`);
    for (const item of items) {
      if (item === null || typeof item !== 'object') throw new Error(`${label}: invalid entry in group "${group}"`);
      const { name, versions, paths, license } = item;
      if (typeof name !== 'string' || !name.trim()) throw new Error(`${label}: entry without name in group "${group}"`);
      if (!Array.isArray(versions) || versions.length === 0 || versions.some((v) => typeof v !== 'string' || !v.trim())) {
        throw new Error(`${label}: ${name} has no valid versions`);
      }
      if (!Array.isArray(paths) || paths.length !== versions.length) {
        throw new Error(`${label}: ${name} versions/paths mismatch`);
      }
      if (typeof license !== 'string') throw new Error(`${label}: ${name} has no license field`);
      if (license !== group) {
        throw new Error(`${label}: ${name} license "${license}" contradicts its group "${group}"`);
      }
      for (const version of versions) {
        const key = `${name}@${version}`;
        const prev = out.get(key);
        if (prev && prev.license !== license) {
          throw new Error(`${label}: conflicting licenses for ${key}: "${prev.license}" vs "${license}"`);
        }
        out.set(key, { name, version, license, path: paths[versions.indexOf(version)] });
      }
    }
  }
  return out;
}

/** Minimal reader for the `packages:` list of pnpm-workspace.yaml (no YAML dependency). */
export function parseWorkspacePatterns(yamlText) {
  const lines = yamlText.split(/\r?\n/);
  const start = lines.findIndex((l) => /^packages:\s*$/.test(l));
  if (start === -1) return [];
  const patterns = [];
  for (const line of lines.slice(start + 1)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const m = line.match(/^\s+-\s+(?:"([^"]+)"|'([^']+)'|(\S+))\s*(?:#.*)?$/);
    if (!m) break;
    patterns.push(m[1] ?? m[2] ?? m[3]);
  }
  return patterns;
}

/** Importer keys (relative workspace dirs) from the `importers:` block of pnpm-lock.yaml. */
export function parseLockImporters(lockText) {
  const lines = lockText.split(/\r?\n/);
  const start = lines.findIndex((l) => /^importers:\s*$/.test(l));
  if (start === -1) return null;
  const keys = [];
  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) break;
    const m = line.match(/^ {2}(?:'([^']+)'|"([^"]+)"|([^\s'"][^:]*)):\s*$/);
    if (m) keys.push(m[1] ?? m[2] ?? m[3]);
  }
  return keys;
}

function declaredDependencyCount(pkgJsonPath) {
  const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
  let n = 0;
  for (const field of ['dependencies', 'devDependencies', 'optionalDependencies']) {
    for (const spec of Object.values(pkg[field] ?? {})) {
      // workspace:/link: dependencies are links to workspaces, not scanned packages.
      if (!/^(workspace|link|file):/.test(String(spec))) n++;
    }
  }
  return n;
}

/** Plain relative workspace dirs only: no quotes, spaces, shell metacharacters or `..` segments. */
const SAFE_WORKSPACE_DIR = /^(?!.*(?:^|\/)\.\.?(?:\/|$))[A-Za-z0-9_@][A-Za-z0-9_@.\-]*(?:\/[A-Za-z0-9_@][A-Za-z0-9_@.\-]*)*$/;

/**
 * Real path of a workspace directory: plain relative path (SAFE_WORKSPACE_DIR) whose
 * realpath stays inside the realpath of root (a link cannot lead out of the repo).
 */
function resolveWorkspaceDir(root, dir) {
  if (dir !== '.' && !SAFE_WORKSPACE_DIR.test(dir)) throw new Error(`unsafe workspace path "${dir}"`);
  const real = realpathSync(dir === '.' ? root : join(root, dir));
  const rel = relative(realpathSync(root), real);
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new Error(`workspace "${dir}" resolves outside the repository root`);
  }
  return real;
}

const toRel = (root, p) => relative(root, resolve(p)).replace(/\\/g, '/') || '.';

/**
 * Run `pnpm <args>` (no shell string is ever built) and return stdout.
 * On Windows pnpm is a .cmd shim, so it is launched through cmd.exe with an argument array.
 */
export function defaultRun(args, cwd, env = {}) {
  const [file, fileArgs] = process.platform === 'win32' ? ['cmd.exe', ['/d', '/s', '/c', 'pnpm', ...args]] : ['pnpm', args];
  const r = spawnSync(file, fileArgs, {
    cwd,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 300_000,
    maxBuffer: 512 * 1024 * 1024,
  });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`pnpm ${args.join(' ')} exited with ${r.status}: ${String(r.stderr).trim().slice(0, 300)}`);
  return r.stdout;
}

/**
 * Scan every pnpm workspace under `root`.
 * @param {string} root repository root
 * @param {(args:string[], cwd:string)=>string} [run] pnpm runner taking an argument array (test seam)
 * @returns {{entries:Array, workspaces:Array<{dir:string,name:string,packages:number,declared:number}>, problems:string[]}}
 */
export function scanPnpmWorkspaces(root, run = defaultRun) {
  const problems = [];
  const fail = (msg) => problems.push(msg);
  const workspaces = [];
  const entries = new Map(); // name@version -> entry

  const wsFile = join(root, 'pnpm-workspace.yaml');
  const lockFile = join(root, 'pnpm-lock.yaml');
  let patterns = [];
  if (!existsSync(wsFile)) fail('pnpm-workspace.yaml not found');
  else {
    patterns = parseWorkspacePatterns(readFileSync(wsFile, 'utf8'));
    if (patterns.length === 0) fail('pnpm-workspace.yaml lists no packages');
  }
  let importers = null;
  if (!existsSync(lockFile)) fail('pnpm-lock.yaml not found');
  else {
    importers = parseLockImporters(readFileSync(lockFile, 'utf8'));
    if (!importers || importers.length === 0) fail('pnpm-lock.yaml has no importers');
  }

  // 1. Workspace list as pnpm sees it.
  let projects;
  try {
    const parsed = JSON.parse(run(['ls', '-r', '--depth', '-1', '--json'], root));
    if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('empty or non-array project list');
    projects = parsed.map((p) => {
      if (typeof p?.path !== 'string') throw new Error('project without path');
      return { name: String(p.name ?? p.path), dir: toRel(root, p.path) };
    });
  } catch (err) {
    fail(`cannot list pnpm workspaces: ${err.message}`);
    return { entries: [], workspaces, problems };
  }

  // 2. Cross-check against pnpm-workspace.yaml globs and pnpm-lock.yaml importers.
  const dirs = new Set(projects.map((p) => p.dir));
  if (!dirs.has('.')) fail('workspace root is missing from the pnpm project list');
  for (const pattern of patterns) {
    if (/^[\w@./-]+$/.test(pattern) && !pattern.includes('*')) {
      if (!dirs.has(pattern.replace(/^\.\//, ''))) fail(`workspace "${pattern}" from pnpm-workspace.yaml is not in the pnpm project list`);
    } else if (/^[\w@./-]+\/\*$/.test(pattern)) {
      const base = pattern.slice(0, -2);
      const baseAbs = join(root, base);
      if (existsSync(baseAbs) && statSync(baseAbs).isDirectory()) {
        for (const d of readdirSync(baseAbs)) {
          const full = join(baseAbs, d);
          if (statSync(full).isDirectory() && existsSync(join(full, 'package.json')) && !dirs.has(`${base}/${d}`)) {
            fail(`workspace "${base}/${d}" matches pnpm-workspace.yaml but is not in the pnpm project list`);
          }
        }
      }
    } else {
      fail(`unsupported pnpm-workspace.yaml pattern "${pattern}" (cannot verify it is fully scanned)`);
    }
  }
  const declaredByDir = new Map();
  for (const p of projects) {
    try {
      declaredByDir.set(p.dir, declaredDependencyCount(join(resolveWorkspaceDir(root, p.dir), 'package.json')));
    } catch (err) {
      fail(`cannot read ${p.dir}/package.json: ${err.message}`);
      declaredByDir.set(p.dir, 0);
    }
  }
  for (const imp of importers ?? []) {
    if (!dirs.has(imp)) fail(`pnpm-lock.yaml importer "${imp}" is not a scanned workspace`);
  }
  for (const p of projects) {
    if (importers && !importers.includes(p.dir) && declaredByDir.get(p.dir) > 0) {
      fail(`workspace "${p.dir}" has dependencies but no pnpm-lock.yaml importer`);
    }
  }

  // 3. Per-workspace scans.
  const merged = new Map();
  const absorb = (map, label, into, workspaceDir) => {
    for (const [key, e] of map) {
      const prev = into.get(key);
      if (prev && prev.license !== e.license) {
        fail(`${label}: conflicting licenses for ${key}: "${prev.license}" vs "${e.license}"`);
      } else if (!prev) {
        into.set(key, { ecosystem: 'npm', ...e, workspaces: workspaceDir ? [workspaceDir] : [] });
      } else if (workspaceDir && !prev.workspaces.includes(workspaceDir)) {
        prev.workspaces.push(workspaceDir);
      }
    }
  };
  for (const p of projects) {
    const label = `workspace ${p.dir}`;
    let map;
    try {
      const cwd = resolveWorkspaceDir(root, p.dir);
      // Constant arguments: `--filter .` selects the project in the cwd.
      map = parsePnpmLicensesJson(run(['--filter', '.', 'licenses', 'list', '--json'], cwd), label);
    } catch (err) {
      fail(`${label}: pnpm licenses failed: ${err.message}`);
      continue;
    }
    const declared = declaredByDir.get(p.dir) ?? 0;
    if (map.size === 0 && declared > 0) {
      fail(`${label}: pnpm licenses returned no packages although ${declared} dependencies are declared`);
    }
    workspaces.push({ dir: p.dir, name: p.name, packages: map.size, declared });
    absorb(map, label, merged, p.dir);
  }

  // 4. Union of per-workspace scans must equal the recursive scan.
  let recursive;
  try {
    recursive = parsePnpmLicensesJson(run(['-r', 'licenses', 'list', '--json'], root), 'recursive scan');
  } catch (err) {
    fail(`recursive scan: pnpm licenses failed: ${err.message}`);
  }
  if (recursive) {
    for (const [key, e] of recursive) {
      const m = merged.get(key);
      if (!m) fail(`${key} is in the recursive scan but in no workspace scan`);
      else if (m.license !== e.license) fail(`${key}: workspace scans say "${m.license}", recursive scan says "${e.license}"`);
    }
    for (const key of merged.keys()) {
      if (!recursive.has(key)) fail(`${key} is in a workspace scan but not in the recursive scan`);
    }
  }
  if (merged.size === 0) fail('pnpm scan found 0 packages');

  for (const [key, e] of merged) entries.set(key, e);
  const list = [...entries.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
  return { entries: list, workspaces, problems };
}
