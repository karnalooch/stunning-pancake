import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, relative } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { pkgKey, requiredInputProblems, resolvePipLicense, runCheck } from './generate-third-party-notices.mjs';
import { BUNDLED_FONTS, VERIFIED_NPM_PACKAGES, buildBundledFontNotices, buildVerifiedNotices, evaluateNpmPackage, evaluateSpdx, parsePnpmLicensesJson, parseLockImporters, parseWorkspacePatterns, scanPnpmWorkspaces } from './pnpm-licenses.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(here, 'generate-third-party-notices.mjs');
const read = (n) => readFileSync(join(here, 'fixtures', n), 'utf8');
// Real pip-licenses `License` values (numpy: with the "BSD License; " trove classifier).
const NUMPY = read('numpy-1.26.4.pip-licenses.txt');
const H3 = read('h3-4.5.1.pip-licenses.txt');

const resolve = (name, version, text) => resolvePipLicense(name, version, text);
const errorsFor = (name, license) =>
  runCheck([], [{ name, license }]).filter((p) => p.level === 'error');
const assertRejected = (name, version, text) => {
  const lic = resolve(name, version, text);
  assert.notEqual(lic, 'BSD-3-Clause');
  assert.notEqual(lic, 'Apache-2.0');
  assert.ok(errorsFor(name, lic).length >= 1, `${name}@${version} must be an error, got: ${lic.slice(0, 80)}`);
};

test('verified numpy and h3 variants resolve to their SPDX id', () => {
  assert.equal(resolve('numpy', '1.26.4', NUMPY), 'BSD-3-Clause');
  assert.equal(resolve('h3', '4.5.1', H3), 'Apache-2.0');
  assertRejected('h3', '4.5.0', H3);
  assert.equal(errorsFor('numpy', 'BSD-3-Clause').length, 0);
});

test('whitespace-only differences (CRLF, indentation) are tolerated', () => {
  assert.equal(resolve('numpy', '1.26.4', NUMPY.replace(/\n/g, '\r\n')), 'BSD-3-Clause');
  assert.equal(resolve('h3', '4.5.1', `\n  ${H3.replace(/ {2,}/g, '   ')}  \n`), 'Apache-2.0');
});

for (const [name, version, text] of [
  ['numpy', '1.26.4', NUMPY],
  ['h3', '4.5.1', H3],
]) {
  const mid = Math.floor(text.length / 2);
  const cases = {
    'prepended GPL; UNKNOWN': `GPL-3.0; UNKNOWN ${text}`,
    'appended GPL; UNKNOWN': `${text} GPL-3.0; UNKNOWN`,
    'inserted GPL; UNKNOWN mid-text': `${text.slice(0, mid)} GPL-3.0; UNKNOWN ${text.slice(mid)}`,
    'prepended benign sentence': `Reviewed OK. ${text}`,
    'appended benign sentence': `${text} Reviewed OK.`,
    'inserted benign word mid-text': `${text.slice(0, mid)} extra ${text.slice(mid)}`,
    'proprietary mid-text': `${text.slice(0, mid)} proprietary ${text.slice(mid)}`,
    'one character changed': text.replace('e', 'E'),
  };
  for (const [label, mutated] of Object.entries(cases)) {
    test(`${name}: ${label} is rejected`, () => assertRejected(name, version, mutated));
  }
  test(`${name}: other version is rejected`, () => {
    assertRejected(name, '9.9.9', text);
    assertRejected(name, '', text);
  });
  test(`${name}: empty, missing and UNKNOWN data are rejected`, () => {
    for (const bad of ['', '   ', null, undefined, 'UNKNOWN']) assertRejected(name, version, bad);
  });
}

test('contradictory data (other package text) is rejected', () => {
  assertRejected('numpy', '1.26.4', H3);
  assertRejected('h3', '4.5.1', NUMPY);
  assertRejected('numpy', '1.26.4', 'GPL-3.0\nUNKNOWN');
});

test('other packages get no exception', () => {
  assertRejected('somepkg', '1.0.0', 'GPL-3.0\nUNKNOWN');
  assert.equal(errorsFor('somepkg', resolve('somepkg', '1.0.0', NUMPY)).length, 1);
  assert.equal(errorsFor('django', 'GNU General Public License v3').length, 1);
});

test('errors take precedence over copyleft warnings', () => {
  assert.equal(errorsFor('x', 'LGPL-3.0; UNKNOWN').length, 1);
  assert.equal(errorsFor('x', 'UNKNOWN').length, 1);
  assert.equal(errorsFor('x', 'MPL-2.0 OR GPL-3.0').length, 1);
  const lgpl = runCheck([], [{ name: 'psycopg2-binary', license: 'LGPL-3.0-or-later' }]);
  assert.deepEqual(lgpl.map((p) => p.level), ['warn']);
});

// ---- Full CLI path (--check) on fixture data ------------------------------
const tmpDirs = [];
after(() => tmpDirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

/** Build `pnpm licenses list --json` output ({license: [{name, versions, paths, license}]}). */
function licJson(triples) {
  const groups = {};
  const byName = new Map();
  for (const [name, version, license] of triples) {
    const k = `${license}\u0000${name}`;
    if (!byName.has(k)) {
      const item = { name, versions: [], paths: [], license };
      byName.set(k, item);
      (groups[license] ??= []).push(item);
    }
    const item = byName.get(k);
    if (!item.versions.includes(version)) {
      item.versions.push(version);
      item.paths.push(`/store/${name}@${version}`);
    }
  }
  return groups;
}

const DEFAULT_WORKSPACES = [
  { dir: '.', name: 'root', deps: { tsx: '1' }, pkgs: [['tsx', '4.0.0', 'MIT']] },
  {
    dir: 'admin',
    name: 'admin',
    deps: { react: '1', semver: '1' },
    pkgs: [['react', '19.0.0', 'MIT'], ['semver', '7.0.0', 'ISC'], ['dual', '1.0.0', '(MIT OR GPL-3.0)']],
  },
  {
    dir: 'mobile',
    name: 'mobile',
    deps: { react: '1', semver: '1' },
    // Same name, other version: legal; the key is name@version.
    pkgs: [['react', '18.0.0', 'MIT'], ['semver', '6.0.0', 'ISC'], ['both', '1.0.0', 'MIT AND Apache-2.0']],
  },
  { dir: 'packages/tsconfig', name: 'tsconfig', deps: {}, pkgs: [] },
];

/** Write a pnpm workspace fixture (+ data for the fake pnpm) under root. */
function writePnpmFixture(root, { workspaces = DEFAULT_WORKSPACES, ...over } = {}) {
  const scans = {};
  const all = [];
  for (const w of workspaces) {
    const dir = w.dir === '.' ? root : join(root, w.dir);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: w.name, dependencies: w.deps ?? {} }));
    scans[w.dir === '.' ? '.' : `./${w.dir}`] = licJson(w.pkgs);
    all.push(...w.pkgs);
  }
  const importers = workspaces.filter((w) => Object.keys(w.deps ?? {}).length).map((w) => w.dir);
  writeFileSync(join(root, 'pnpm-workspace.yaml'), over.wsYaml ?? 'packages:\n  - "admin"\n  - "mobile"\n  - "packages/*"\n');
  writeFileSync(
    join(root, 'pnpm-lock.yaml'),
    over.lock ?? `lockfileVersion: '9.0'\n\nimporters:\n${importers.map((d) => `  ${d}:\n    dependencies: {}\n`).join('\n')}\npackages:\n  x@1: {}\n`,
  );
  const data = {
    projects: over.projects ?? workspaces.map((w) => ({ name: w.name, path: w.dir === '.' ? root : join(root, w.dir) })),
    scans: { ...scans, ...(over.scans ?? {}) },
    recursive: over.recursive ?? licJson(all),
  };
  writeFileSync(join(root, 'pnpm-data.json'), JSON.stringify(data));
  return data;
}

const FAKE_PNPM = `import {readFileSync} from 'node:fs';
import path from 'node:path';
const d = JSON.parse(readFileSync(process.env.FAKE_PNPM, 'utf8'));
const a = process.argv.slice(2);
const out = (v) => {
  if (v && v.__exit) { process.stderr.write('ERR_PNPM_FAKE'); process.exit(v.__exit); }
  process.stdout.write(typeof v === 'string' ? v : JSON.stringify(v));
};
if (a[0] === 'ls') out(d.projects);
else if (a[0] === '--filter' && a[1] === '.') {
  // Like real pnpm: the project is selected by the cwd.
  const rel = path.relative(process.env.FAKE_ROOT, process.cwd()).split(path.sep).join('/');
  const key = rel === '' ? '.' : './' + rel;
  out(Object.hasOwn(d.scans, key) ? d.scans[key] : {});
}
else if (a[0] === '-r') out(d.recursive);
else { process.stderr.write('unexpected: ' + a.join(' ')); process.exit(2); }
`;

function runCli(rows, requirements, { writeRequirements = true, pnpm = {}, noPnpmFixture = false, mutate } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'notices-'));
  tmpDirs.push(root);
  mkdirSync(join(root, 'backend'), { recursive: true });
  if (writeRequirements) writeFileSync(join(root, 'backend', 'requirements.txt'), requirements.join('\n') + '\n');
  const bin = join(root, 'bin');
  mkdirSync(bin);
  writeFileSync(join(root, 'rows.json'), JSON.stringify(rows));
  if (!noPnpmFixture) writePnpmFixture(root, pnpm);
  mutate?.(root);
  writeFileSync(join(bin, 'fake-pnpm.mjs'), FAKE_PNPM);
  writeFileSync(join(bin, 'fake-pip-licenses.mjs'), "import {readFileSync} from 'node:fs'; process.stdout.write(readFileSync(process.env.FAKE_ROWS, 'utf8'));\n");
  if (process.platform === 'win32') {
    writeFileSync(join(bin, 'pip-licenses.cmd'), '@echo off\r\nnode "%~dp0fake-pip-licenses.mjs"\r\n');
    writeFileSync(join(bin, 'pnpm.cmd'), '@echo off\r\nnode "%~dp0fake-pnpm.mjs" %*\r\n');
  } else {
    writeFileSync(join(bin, 'pip-licenses'), '#!/bin/sh\nexec node "$(dirname "$0")/fake-pip-licenses.mjs"\n');
    chmodSync(join(bin, 'pip-licenses'), 0o755);
    writeFileSync(join(bin, 'pnpm'), '#!/bin/sh\nexec node "$(dirname "$0")/fake-pnpm.mjs" "$@"\n');
    chmodSync(join(bin, 'pnpm'), 0o755);
  }
  const env = { ...process.env, THIRD_PARTY_NOTICES_ROOT: root, FAKE_ROWS: join(root, 'rows.json'), FAKE_PNPM: join(root, 'pnpm-data.json'), FAKE_ROOT: realpathSync(root) };
  for (const k of Object.keys(env)) if (k.toLowerCase() === 'path') delete env[k];
  env.PATH = `${bin}${delimiter}${process.env.PATH ?? process.env.Path ?? ''}`;
  return spawnSync(process.execPath, [SCRIPT, '--check'], { env, encoding: 'utf8' });
}

const row = (Name, Version, License) => ({ Name, Version, License, URL: '' });
const REQS = ['numpy==1.26.4', 'h3>=3.7.0', 'requests==2.0.0'];
const good = () => [row('numpy', '1.26.4', NUMPY), row('h3', '4.5.1', H3), row('requests', '2.0.0', 'Apache-2.0')];

test('CLI --check: verified numpy/h3 + clean package exits 0', () => {
  const r = runCli(good(), REQS);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('CLI --check: LGPL alone exits 0 with a warning', () => {
  const r = runCli([...good().slice(0, 2), row('psycopg2-binary', '2.9', 'LGPL-3.0-or-later')], [...REQS.slice(0, 2), 'psycopg2-binary']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout + r.stderr, /copyleft/);
});

test('CLI --check: Milord counter-examples exit 1', () => {
  const bad = {
    'numpy + appended GPL-3.0; UNKNOWN': [row('numpy', '1.26.4', `${NUMPY} GPL-3.0; UNKNOWN`), good()[1]],
    'h3 + proprietary in the middle': [good()[0], row('h3', '4.5.1', H3.replace('Apache', 'proprietary Apache')) ],
    'numpy other version': [row('numpy', '2.0.0', NUMPY), good()[1]],
    'numpy empty License': [row('numpy', '1.26.4', ''), good()[1]],
    'numpy row missing': [good()[1]],
    'h3 row missing': [good()[0]],
    'LGPL + UNKNOWN': [...good().slice(0, 2), row('psycopg2-binary', '2.9', 'LGPL-3.0; UNKNOWN')],
    'plain UNKNOWN': [...good().slice(0, 2), row('foo', '1.0', 'UNKNOWN')],
  };
  for (const [label, rows] of Object.entries(bad)) {
    const reqs = [...REQS.slice(0, 2), ...rows.filter((x) => !['numpy', 'h3'].includes(x.Name)).map((x) => x.Name)];
    const r = runCli(rows, reqs);
    assert.equal(r.status, 1, `${label}: expected exit 1\n${r.stdout}${r.stderr}`);
  }
});

test('CLI --check: duplicate pip-licenses rows: contradictory = exit 1, identical = exit 0', () => {
  const [n, h, r] = good();
  // Contradictory duplicate: the clean row first or last must not matter.
  for (const rows of [
    [n, h, r, row('requests', '2.0.0', 'GPL-3.0; UNKNOWN')],
    [row('requests', '2.0.0', 'GPL-3.0; UNKNOWN'), n, h, r],
    [n, h, r, row('requests', '9.9.9', 'Apache-2.0')],
    [n, row('numpy', '1.26.4', 'BSD-3-Clause'), h, r],
  ]) {
    const res = runCli(rows, REQS);
    assert.equal(res.status, 1, `${JSON.stringify(rows.map((x) => x.Name + x.Version))}\n${res.stdout}${res.stderr}`);
    assert.match(res.stdout + res.stderr, /conflicting duplicate/);
  }
  const same = runCli([n, h, r, { ...r }], REQS);
  assert.equal(same.status, 0, same.stdout + same.stderr);
});

test('CLI --check: missing or empty required inputs exit 1', () => {
  const noReq = runCli(good(), REQS, { writeRequirements: false });
  assert.equal(noReq.status, 1, noReq.stdout + noReq.stderr);
  assert.match(noReq.stdout + noReq.stderr, /requirements\.txt not found/);
  const empty = runCli([], []);
  assert.equal(empty.status, 1, empty.stdout + empty.stderr);
  assert.match(empty.stdout + empty.stderr, /no requirements/);
});

test('requiredInputProblems: missing file, empty list, ok', () => {
  assert.equal(requiredInputProblems([], false).length, 1);
  assert.equal(requiredInputProblems([], true).length, 1);
  assert.equal(requiredInputProblems([{ name: 'a', spec: 'a' }], true).length, 0);
});

test('pkgKey is PEP 503 normalisation', () => {
  for (const n of ['django-cors-headers', 'Django_CORS.Headers', 'DJANGO--cors__headers']) {
    assert.equal(pkgKey(n), 'django-cors-headers');
  }
});

test('requiredInputProblems: unparsed requirement lines are reported', () => {
  const specs = [{ name: 'a', spec: 'a' }];
  specs.unparsed = ['-r other.txt'];
  assert.equal(requiredInputProblems(specs, true).length, 1);
});

test('CLI --check: scanner without real data cannot pass', () => {
  const cors = ['django-cors-headers==4.0'];
  const cases = {
    'empty array from scanner': [[], REQS],
    'one package row missing (requests)': [good().slice(0, 2), REQS],
    'missing row even though a fallback-map name': [good(), [...REQS, 'django']],
    'cors MIT first, cors UNKNOWN second (different spelling)': [
      [...good(), row('django-cors-headers', '4.0', 'MIT'), row('django_cors_headers', '4.0', 'UNKNOWN')],
      [...REQS, ...cors],
    ],
    'cors UNKNOWN first, cors MIT second (different spelling)': [
      [...good(), row('django_cors_headers', '4.0', 'UNKNOWN'), row('django-cors-headers', '4.0', 'MIT')],
      [...REQS, ...cors],
    ],
    'unscanned include line': [good(), [...REQS, '-r other.txt']],
  };
  for (const [label, [rows, reqs]] of Object.entries(cases)) {
    const r = runCli(rows, reqs);
    assert.equal(r.status, 1, `${label}: expected exit 1\n${r.stdout}${r.stderr}`);
  }
  const missing = runCli(good().slice(0, 2), REQS);
  assert.match(missing.stdout + missing.stderr, /requests/);
});

test('CLI --check: different spelling of the same name with real data exits 0', () => {
  const rows = [...good().slice(0, 2), row('requests', '2.0.0', 'Apache-2.0'), row('Django_CORS.Headers', '4.0', 'MIT')];
  const r = runCli(rows, ['numpy==1.26.4', 'h3>=3.7.0', 'Requests==2.0.0', 'django-cors-headers==4.0']);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  // Verified-package rows are matched by normalised key as well.
  const n = runCli([row('NumPy', '1.26.4', NUMPY), row('H3', '4.5.1', H3)], ['numpy==1.26.4', 'h3']);
  assert.equal(n.status, 0, n.stdout + n.stderr);
});

// ---- JavaScript (pnpm workspace tree) --------------------------------------
const verdict = (expr) => evaluateSpdx(expr).verdict;

test('SPDX: OR passes with at least one allowed option, AND needs all', () => {
  assert.equal(verdict('MIT'), 'allow');
  assert.equal(verdict('(MIT OR GPL-3.0)'), 'allow');
  assert.equal(verdict('GPL-3.0 OR MIT'), 'allow');
  assert.equal(verdict('WTFPL OR ISC'), 'allow');
  assert.equal(verdict('MIT AND Apache-2.0'), 'allow');
  assert.equal(verdict('MIT AND GPL-3.0'), 'deny');
  assert.equal(verdict('MIT AND OFL-1.1'), 'deny'); // OFL-1.1 is not on the permissive list
  assert.equal(verdict('GPL-3.0 OR AGPL-3.0'), 'deny');
  assert.equal(verdict('(MIT AND GPL-3.0) OR ISC'), 'allow');
  assert.equal(verdict('MIT AND (GPL-3.0 OR ISC)'), 'allow');
  assert.equal(verdict('MIT AND (GPL-3.0 OR AGPL-3.0)'), 'deny');
  // AND binds tighter than OR.
  assert.equal(verdict('GPL-3.0 AND MIT OR ISC'), 'allow');
  assert.equal(verdict('GPL-3.0 OR MIT AND GPL-2.0'), 'deny');
});

test('SPDX: unknown beats warning, disallowed is refused, copyleft only warns', () => {
  assert.equal(verdict('MPL-2.0'), 'warn');
  assert.equal(verdict('LGPL-3.0-or-later'), 'warn');
  assert.equal(verdict('MPL-2.0 AND UNKNOWN'), 'deny');
  assert.equal(evaluateSpdx('MPL-2.0 AND Foo').kind, 'unknown');
  assert.equal(evaluateSpdx('MPL-2.0 OR Foo').verdict, 'deny');
  assert.equal(evaluateSpdx('MPL-2.0 OR Foo').kind, 'unknown');
  assert.equal(verdict('MPL-2.0 OR GPL-3.0'), 'warn');
  assert.equal(evaluateSpdx('GPL-3.0').kind, 'disallowed');
  assert.equal(evaluateSpdx('GPL-3.0-only').kind, 'disallowed');
  assert.equal(evaluateSpdx('AGPL-3.0').kind, 'disallowed');
});

test('SPDX: unknown, empty, malformed or non-exact expressions are refused', () => {
  for (const bad of [
    '', '   ', 'UNKNOWN', 'Unknown', 'UNLICENSED', 'SEE LICENSE IN LICENSE.md', 'Foo-1.0', 'mit', 'MIT+',
    'MIT OR', 'OR MIT', 'MIT AND', '(MIT', 'MIT)', 'MIT MIT', 'MIT or ISC', 'Apache-2.0 WITH LLVM-exception',
    'MIT OR (ISC', '()', 'MIT AND OR ISC', null, undefined, 42, {}, ['MIT'],
  ]) {
    assert.equal(verdict(bad), 'deny', `expected deny for ${JSON.stringify(bad)}`);
    assert.equal(evaluateSpdx(bad).kind, 'unknown', `expected unknown for ${JSON.stringify(bad)}`);
  }
});

test('runCheck: npm entries use SPDX evaluation, keyed by name@version', () => {
  const npm = (name, version, license) => ({ ecosystem: 'npm', name, version, license });
  assert.deepEqual(runCheck([npm('a', '1', '(MIT OR GPL-3.0)'), npm('b', '1', 'MPL-2.0')], []).map((p) => p.level), ['warn']);
  const errs = runCheck([npm('a', '1.0.0', 'MIT'), npm('a', '2.0.0', 'GPL-3.0'), npm('c', '1', 'UNKNOWN')], []);
  assert.deepEqual(errs.map((p) => p.pkg), ['a@2.0.0', 'c@1']);
  assert.ok(errs.every((p) => p.level === 'error'));
});

test('parsePnpmLicensesJson: accepts real shape, rejects malformed and contradictory data', () => {
  const ok = parsePnpmLicensesJson(JSON.stringify(licJson([['a', '1', 'MIT'], ['a', '2', 'MIT'], ['b', '1', 'ISC']])));
  assert.deepEqual([...ok.keys()].sort(), ['a@1', 'a@2', 'b@1']);
  assert.equal(parsePnpmLicensesJson('{}').size, 0); // emptiness is judged by the scanner, per workspace
  const item = (over) => ({ name: 'a', versions: ['1'], paths: ['/p'], license: 'MIT', ...over });
  for (const [label, text] of Object.entries({
    'not json': 'oops',
    empty: '',
    array: '[]',
    null: 'null',
    'group not array': '{"MIT": {}}',
    'no name': JSON.stringify({ MIT: [item({ name: '' })] }),
    'no versions': JSON.stringify({ MIT: [item({ versions: [] })] }),
    'paths mismatch': JSON.stringify({ MIT: [item({ paths: [] })] }),
    'license missing': JSON.stringify({ MIT: [item({ license: undefined })] }),
    'license contradicts group': JSON.stringify({ MIT: [item({ license: 'GPL-3.0' })] }),
    'same name@version, two licenses': JSON.stringify({ MIT: [item()], ISC: [item({ license: 'ISC' })] }),
  })) {
    assert.throws(() => parsePnpmLicensesJson(text), undefined, label);
  }
});

test('workspace yaml / lockfile parsers', () => {
  assert.deepEqual(parseWorkspacePatterns('x: 1\n\npackages:\n  - "admin"\n  - mobile # c\n  - \'packages/*\'\n\nother: 1\n'), ['admin', 'mobile', 'packages/*']);
  assert.deepEqual(parseWorkspacePatterns('nothing: 1\n'), []);
  assert.deepEqual(parseLockImporters("importers:\n  .:\n    a: 1\n  'packages/x':\n    b: 1\n\npackages:\n  foo@1:\n"), ['.', 'packages/x']);
  assert.equal(parseLockImporters('packages: {}\n'), null);
});

// Full CLI path, JavaScript side. Every `bad` case must exit 1, every `good` case exit 0.
const cliJs = (pnpm, extra = {}) => runCli(good(), REQS, { pnpm, ...extra });
const W = (patch) => DEFAULT_WORKSPACES.map((w) => ({ ...w, ...(patch[w.dir] ?? {}) }));

test('CLI --check (pnpm): valid multi-workspace tree exits 0 and reports packages per workspace', () => {
  const r = cliJs({});
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const out = r.stdout + r.stderr;
  assert.match(out, /pnpm workspace \.: 1 packages scanned/);
  assert.match(out, /pnpm workspace admin: 3 packages scanned/);
  assert.match(out, /pnpm workspace mobile: 3 packages scanned/);
  assert.match(out, /pnpm workspace packages\/tsconfig: 0 packages scanned/);
  // react@19 + react@18 and semver@7 + semver@6 are distinct name@version keys; 7 in total.
  assert.match(out, /pnpm total: 7 unique name@version packages/);
});

test('CLI --check (pnpm): good cases exit 0', () => {
  const good = {
    'OR with one allowed option': W({ admin: { pkgs: [['x', '1', '(GPL-3.0 OR MIT)']] } }),
    'nested AND/OR all allowed': W({ admin: { pkgs: [['x', '1', 'MIT AND (ISC OR GPL-3.0)']] } }),
    'same name in many versions, all allowed': W({ admin: { pkgs: [['x', '1', 'MIT'], ['x', '2', 'ISC']] } }),
    'same name@version in two workspaces, same license': W({
      admin: { pkgs: [['x', '1', 'MIT']] },
      mobile: { pkgs: [['x', '1', 'MIT']] },
    }),
  };
  for (const [label, workspaces] of Object.entries(good)) {
    const r = cliJs({ workspaces });
    assert.equal(r.status, 0, `${label}\n${r.stdout}${r.stderr}`);
  }
  const mpl = cliJs({ workspaces: W({ admin: { pkgs: [['x', '1', 'MPL-2.0']] } }) });
  assert.equal(mpl.status, 0, mpl.stdout + mpl.stderr);
  assert.match(mpl.stdout + mpl.stderr, /x@1: MPL-2\.0/);
});

test('CLI --check (pnpm): refused licenses exit 1 and name package@version', () => {
  const lic = (license) => W({ admin: { pkgs: [['x', '1.2.3', license]] } });
  for (const license of [
    'GPL-3.0', 'AGPL-3.0-only', 'MIT AND GPL-3.0', 'GPL-3.0 OR AGPL-3.0', 'UNKNOWN', 'Unknown', 'UNLICENSED',
    'SEE LICENSE IN LICENSE', 'Foo-1.0', 'MIT OR', 'MIT OR (', 'mit', 'MIT AND OFL-1.1', 'LGPL-3.0; UNKNOWN',
    'MPL-2.0 AND UNKNOWN', 'MPL-2.0 OR Foo',
  ]) {
    const r = cliJs({ workspaces: lic(license) });
    assert.equal(r.status, 1, `${license}\n${r.stdout}${r.stderr}`);
    assert.match(r.stdout + r.stderr, /x@1\.2\.3/, license);
  }
});

test('CLI --check (pnpm): a bad version is not masked by a good version of the same name', () => {
  const r = cliJs({
    workspaces: W({ admin: { pkgs: [['x', '1.0.0', 'MIT'], ['x', '2.0.0', 'GPL-3.0']] }, mobile: { pkgs: [['x', '1.0.0', 'MIT']] } }),
  });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout + r.stderr, /x@2\.0\.0/);
  assert.doesNotMatch(r.stdout + r.stderr, /\[error\] x@1\.0\.0/);
});

test('CLI --check (pnpm): missing, empty, malformed or contradictory scans exit 1', () => {
  const adminKey = './admin';
  const cases = {
    'pnpm ls fails': { projects: { __exit: 1 } },
    'pnpm ls returns no projects': { projects: [] },
    'pnpm ls not an array': { projects: {} },
    'pnpm licenses fails for one workspace': { scans: { [adminKey]: { __exit: 1 } } },
    'empty output for one workspace': { scans: { [adminKey]: '' } },
    'invalid JSON for one workspace': { scans: { [adminKey]: '{not json' } },
    'array instead of object': { scans: { [adminKey]: [] } },
    'workspace with declared deps scans to 0 packages': { scans: { [adminKey]: {} } },
    'recursive scan fails': { recursive: { __exit: 1 } },
    'recursive scan empty': { recursive: {} },
    'recursive scan invalid': { recursive: 'oops' },
    'package silently missing from workspace scans': {
      recursive: licJson([['tsx', '4.0.0', 'MIT'], ['react', '19.0.0', 'MIT'], ['semver', '7.0.0', 'ISC'], ['dual', '1.0.0', '(MIT OR GPL-3.0)'],
        ['react', '18.0.0', 'MIT'], ['semver', '6.0.0', 'ISC'], ['both', '1.0.0', 'MIT AND Apache-2.0'], ['hidden', '1.0.0', 'MIT']]),
    },
    'package only in a workspace scan': {
      recursive: licJson([['tsx', '4.0.0', 'MIT'], ['react', '19.0.0', 'MIT']]),
    },
    'recursive license differs from workspace license': {
      recursive: licJson([['tsx', '4.0.0', 'MIT'], ['react', '19.0.0', 'ISC'], ['semver', '7.0.0', 'ISC'], ['dual', '1.0.0', '(MIT OR GPL-3.0)'],
        ['react', '18.0.0', 'MIT'], ['semver', '6.0.0', 'ISC'], ['both', '1.0.0', 'MIT AND Apache-2.0']]),
    },
    'workspace missing from pnpm project list': { projects: [{ name: 'root', path: '__ROOT__' }] },
    'pnpm-workspace.yaml missing from the project list (glob dir not listed)': {
      projects: 'drop-mobile',
    },
    'unsupported workspace pattern': { wsYaml: 'packages:\n  - "admin"\n  - "**"\n' },
    'workspace yaml without packages': { wsYaml: 'nodeLinker: isolated\n' },
    'lockfile importer is not a scanned workspace': {
      lock: "lockfileVersion: '9.0'\n\nimporters:\n  .:\n    a: 1\n  ghost:\n    a: 1\n\npackages: {}\n",
    },
    'lockfile without importers': { lock: "lockfileVersion: '9.0'\n\npackages: {}\n" },
    'workspace with deps lacks a lockfile importer': { lock: "lockfileVersion: '9.0'\n\nimporters:\n  .:\n    a: 1\n\npackages: {}\n" },
  };
  for (const [label, over] of Object.entries(cases)) {
    const r = runCli(good(), REQS, {
      pnpm: {},
      mutate: (root) => {
        const file = join(root, 'pnpm-data.json');
        const data = JSON.parse(readFileSync(file, 'utf8'));
        const o = { ...over };
        if (o.projects === 'drop-mobile') o.projects = data.projects.filter((p) => !/mobile$/.test(p.path));
        if (Array.isArray(o.projects)) o.projects = o.projects.map((p) => (p.path === '__ROOT__' ? { ...p, path: root } : p));
        if (o.wsYaml) writeFileSync(join(root, 'pnpm-workspace.yaml'), o.wsYaml);
        if (o.lock) writeFileSync(join(root, 'pnpm-lock.yaml'), o.lock);
        writeFileSync(file, JSON.stringify({ ...data, ...(o.projects !== undefined ? { projects: o.projects } : {}), ...(o.recursive !== undefined ? { recursive: o.recursive } : {}), scans: { ...data.scans, ...(o.scans ?? {}) } }));
      },
    });
    assert.equal(r.status, 1, `${label}: expected exit 1\n${r.stdout}${r.stderr}`);
    assert.match(r.stdout + r.stderr, /JavaScript license scan FAILED/, label);
  }
});

test('CLI --check (pnpm): an unlisted workspace directory under a packages/* glob exits 1', () => {
  const r = runCli(good(), REQS, {
    mutate: (root) => {
      mkdirSync(join(root, 'packages', 'sneaky'), { recursive: true });
      writeFileSync(join(root, 'packages', 'sneaky', 'package.json'), JSON.stringify({ name: 'sneaky' }));
    },
  });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout + r.stderr, /packages\/sneaky/);
});

test('CLI --check (pnpm): contradictory data across workspaces exits 1', () => {
  const r = cliJs({
    workspaces: W({ admin: { pkgs: [['x', '1', 'MIT']] }, mobile: { pkgs: [['x', '1', 'GPL-3.0']] } }),
  });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout + r.stderr, /conflicting licenses for x@1/);
});

test('CLI --check (pnpm): license contradicting its group exits 1', () => {
  const bad = { MIT: [{ name: 'x', versions: ['1'], paths: ['/p'], license: 'GPL-3.0' }] };
  const r = runCli(good(), REQS, { pnpm: { scans: { './admin': bad } } });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stdout + r.stderr, /contradicts its group/);
});

test('scanPnpmWorkspaces: injectable runner, no workspace is skipped silently', () => {
  const root = mkdtempSync(join(tmpdir(), 'notices-unit-'));
  tmpDirs.push(root);
  const data = writePnpmFixture(root);
  const calls = [];
  const run = (args, cwd) => {
    const cmd = args.join(' ');
    calls.push(cmd);
    if (cmd.startsWith('ls')) return JSON.stringify(data.projects);
    if (cmd.startsWith('-r')) return JSON.stringify(data.recursive);
    assert.equal(cmd, '--filter . licenses list --json'); // constant arguments
    const rel = relative(realpathSync(root), cwd).split(/[\\/]/).join('/');
    return JSON.stringify(data.scans[rel === '' ? '.' : `./${rel}`] ?? {});
  };
  const res = scanPnpmWorkspaces(root, run);
  assert.deepEqual(res.problems, []);
  assert.deepEqual(res.workspaces.map((w) => w.dir), ['.', 'admin', 'mobile', 'packages/tsconfig']);
  assert.equal(calls.filter((c) => c.includes('--filter')).length, 4);
  assert.equal(res.entries.length, 7);
  const react = res.entries.filter((e) => e.name === 'react').map((e) => e.version).sort();
  assert.deepEqual(react, ['18.0.0', '19.0.0']);
  // Runner failure is a problem, never an empty result.
  const broken = scanPnpmWorkspaces(root, () => {
    throw new Error('boom');
  });
  assert.equal(broken.entries.length, 0);
  assert.ok(broken.problems.length >= 1);
});

test('scanPnpmWorkspaces: workspace paths with shell metacharacters or .. are refused, never executed', () => {
  const root = mkdtempSync(join(tmpdir(), 'notices-unsafe-'));
  tmpDirs.push(root);
  writePnpmFixture(root);
  for (const bad of ['admin" & calc & "', 'admin;rm', '../escape', 'a b', 'a/../b', '$(x)']) {
    const calls = [];
    const run = (args, cwd) => {
      const cmd = args.join(' ');
      calls.push(`${cmd} @ ${cwd}`);
      if (cmd.startsWith('ls')) return JSON.stringify([{ name: 'root', path: root }, { name: 'bad', path: join(root, bad) }]);
      return '{}';
    };
    const res = scanPnpmWorkspaces(root, run);
    assert.ok(res.problems.length >= 1, bad);
    assert.ok(!calls.some((c) => c.includes(bad)), `unsafe path reached a command: ${bad}`);
  }
});

test('scanPnpmWorkspaces: a workspace whose real path is outside the root is refused and never run', () => {
  const root = mkdtempSync(join(tmpdir(), 'notices-root-'));
  const outside = mkdtempSync(join(tmpdir(), 'notices-outside-'));
  tmpDirs.push(root, outside);
  writePnpmFixture(root);
  // Unparseable on purpose: if the manifest were read, the problem would be a JSON error.
  writeFileSync(join(outside, 'package.json'), '{not json');
  mkdirSync(join(root, 'packages'), { recursive: true });
  try {
    symlinkSync(outside, join(root, 'packages', 'evil'), 'junction');
  } catch (err) {
    assert.fail(`cannot create test link: ${err.message}`);
  }
  const ran = [];
  const run = (args, cwd) => {
    ran.push(cwd);
    if (args[0] === 'ls') return JSON.stringify([{ name: 'root', path: root }, { name: 'evil', path: join(root, 'packages', 'evil') }]);
    return '{}';
  };
  const res = scanPnpmWorkspaces(root, run);
  assert.ok(res.problems.some((p) => /outside the repository root/.test(p)), res.problems.join('\n'));
  assert.ok(!ran.some((c) => realpathSync(c) === realpathSync(outside)), 'the outside directory was used as cwd');
  assert.ok(res.problems.every((p) => !/JSON|Unexpected token/.test(p)), `manifest outside root was read:\n${res.problems.join('\n')}`);
});

// ---- Owner-verified exact exceptions ---------------------------------------
const FONTS = [
  ['@expo-google-fonts/press-start-2p', '0.4.1', 'MIT AND OFL-1.1'],
  ['@expo-google-fonts/silkscreen', '0.4.2', 'MIT AND OFL-1.1'],
  ['@expo-google-fonts/vt323', '0.4.1', 'MIT AND OFL-1.1'],
  ['caniuse-lite', '1.0.30001810', 'CC-BY-4.0'],
  ['truncate-utf8-bytes', '1.0.2', 'WTFPL'],
];

test('verified npm exceptions: every entry has reason, date and owner approval', () => {
  assert.deepEqual(Object.keys(VERIFIED_NPM_PACKAGES).sort(), FONTS.map(([n, v]) => `${n}@${v}`).sort());
  for (const v of Object.values(VERIFIED_NPM_PACKAGES)) {
    assert.ok(v.reason.length > 20);
    assert.equal(v.approvedOn, '2026-12-18');
    assert.equal(v.approvedBy, 'zatwierdzone przez właściciela');
  }
  // They never widen the general allowlist.
  for (const lic of ['OFL-1.1', 'MIT AND OFL-1.1', 'CC-BY-4.0', 'WTFPL']) assert.equal(verdict(lic), 'deny', lic);
});

test('verified npm exceptions: exact name@version + exact license passes, everything else is refused', () => {
  for (const [name, version, license] of FONTS) {
    assert.equal(evaluateNpmPackage(name, version, license).verdict, 'allow', `${name}@${version}`);
    assert.equal(evaluateNpmPackage(name, '9.9.9', license).verdict, 'deny', `${name} other version`);
    assert.equal(evaluateNpmPackage(name, version, 'GPL-3.0').verdict, 'deny', `${name} other license`);
    assert.equal(evaluateNpmPackage(name, version, `${license} `).verdict, 'deny', `${name} edited expression`);
    assert.equal(evaluateNpmPackage(`${name}-x`, version, license).verdict, 'deny', `${name} other package`);
    assert.equal(evaluateNpmPackage('some-other-package', version, license).verdict, 'deny', 'other package, same license');
  }
  assert.equal(evaluateNpmPackage('@expo-google-fonts/vt323', '0.4.1', 'OFL-1.1 AND MIT').verdict, 'deny');
  assert.equal(evaluateNpmPackage('toString', '1', 'WTFPL').verdict, 'deny');
});

test('CLI --check (pnpm): verified exceptions exit 0; other version / license / package exit 1', () => {
  const withPkgs = (pkgs) => cliJs({ workspaces: W({ mobile: { pkgs } }) });
  const ok = withPkgs(FONTS);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  for (const [name, version, license] of FONTS) {
    const bad = {
      'other version': [[name, '9.9.9', license]],
      'other license': [[name, version, 'GPL-3.0']],
      'unlisted combination': [[name, version, 'OFL-1.1 AND MIT']],
      'other package with the same license': [[`other-${name.replace('@', '').replace('/', '-')}`, version, license]],
    };
    for (const [label, pkgs] of Object.entries(bad)) {
      const r = withPkgs(pkgs);
      assert.equal(r.status, 1, `${name}: ${label}\n${r.stdout}${r.stderr}`);
      assert.ok((r.stdout + r.stderr).includes(`${pkgs[0][0]}@${pkgs[0][1]}`), `${pkgs[0][0]}@${pkgs[0][1]} not named in the refusal`);
    }
  }
});

test('buildVerifiedNotices copies the installed license texts verbatim', () => {
  const root = mkdtempSync(join(tmpdir(), 'notices-text-'));
  tmpDirs.push(root);
  const entries = [];
  for (const [key, v] of Object.entries(VERIFIED_NPM_PACKAGES)) {
    const at = key.lastIndexOf('@');
    const dir = join(root, key.replace(/[/@]/g, '_'));
    mkdirSync(dir, { recursive: true });
    for (const f of v.notice?.files ?? []) writeFileSync(join(dir, f), `Copyright of ${key}\r\nSIL OPEN FONT LICENSE Version 1.1\r\n`);
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: key.slice(0, at), version: key.slice(at + 1), description: 'd', author: { name: 'Ben Briggs' }, repository: 'browserslist/caniuse-lite' }));
    entries.push({ name: key.slice(0, at), version: key.slice(at + 1), license: v.license, path: dir });
  }
  const md = buildVerifiedNotices(entries);
  assert.match(md, /Copyright of @expo-google-fonts\/vt323@0\.4\.1\nSIL OPEN FONT LICENSE Version 1\.1/);
  assert.match(md, /Author: Ben Briggs/);
  assert.match(md, /CC-BY-4\.0/);
  assert.doesNotMatch(md, /truncate-utf8-bytes/); // no notice required
  // Missing notice file or a different version/license produces nothing (never invented text).
  assert.throws(() => buildVerifiedNotices(entries.map((e) => (e.name.endsWith('vt323') ? { ...e, path: join(root, 'nope') } : e))));
  assert.doesNotMatch(buildVerifiedNotices(entries.map((e) => ({ ...e, license: 'MIT' }))), /Press Start/);
});

// ---- Closed copyleft lists: exact ids only ----------------------------------
const WARN_IDS = ['LGPL-2.0-only', 'LGPL-2.0-or-later', 'LGPL-2.1-only', 'LGPL-2.1-or-later', 'LGPL-3.0-only', 'LGPL-3.0-or-later', 'LGPL-2.0', 'LGPL-2.1', 'LGPL-3.0', 'MPL-2.0'];
const FAKE_COPYLEFT = ['LGPL-UNKNOWN', 'LGPL-', 'LGPL-3.0+', 'LGPL-4.0', 'LGPL-3.0-foo', 'lgpl-3.0', 'Lgpl-2.1', 'MPL-2.0-fake', 'MPL-3.0', 'MPL-2.0+', 'mpl-2.0', 'MPL-UNKNOWN', 'MPL', 'LGPL'];

test('fonts outside pnpm packages: the committed notices have the current section', () => {
  const root = join(here, '../..');
  const section = buildBundledFontNotices(root);
  for (const { title } of BUNDLED_FONTS) assert.ok(section.includes(`### ${title}`));
  assert.match(section, /Copyright 2022 The Instrument Sans Project Authors/);
  assert.match(section, /Copyright 2011 Google Inc\.[\s\S]*END OF TERMS AND CONDITIONS/);
  const committed = readFileSync(join(root, 'THIRD_PARTY_NOTICES.md'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(committed.includes(section.trimEnd()));
});

test('SPDX: copyleft warnings only for the closed list of exact ids', () => {
  for (const id of WARN_IDS) {
    assert.equal(evaluateSpdx(id).verdict, 'warn', id);
    assert.equal(evaluateSpdx(`(${id} AND MIT)`).verdict, 'warn', id);
  }
  for (const id of FAKE_COPYLEFT) {
    assert.equal(evaluateSpdx(id).verdict, 'deny', id);
    assert.equal(evaluateSpdx(id).kind, 'unknown', id);
    // A made-up id can never be rescued by a warning in an OR, nor hide behind an AND.
    assert.equal(evaluateSpdx(`MPL-2.0 OR ${id}`).verdict, 'deny', id);
    assert.equal(evaluateSpdx(`MPL-2.0 AND ${id}`).verdict, 'deny', id);
  }
  // No fragment / case-insensitive matching either: made-up "disallowed-looking" ids are unknown.
  for (const id of ['gpl-3.0', 'GPL-3.0-fake', 'Foo-NC-1.0', 'Commercial', 'proprietary', 'CC-BY-NC-4.0', 'GNU-GPL']) {
    assert.equal(evaluateSpdx(id).kind, 'unknown', id);
    assert.equal(evaluateSpdx(`MPL-2.0 OR ${id}`).verdict, 'deny', id);
  }
});

test('CLI --check (pnpm): made-up LGPL/MPL variants exit 1, exact ones exit 0 with a warning', () => {
  const lic = (license) => cliJs({ workspaces: W({ admin: { pkgs: [['x', '1.2.3', license]] } }) });
  for (const id of FAKE_COPYLEFT) {
    // Group key and package field agree (licJson builds both from the same string).
    const r = lic(id);
    assert.equal(r.status, 1, `${id}\n${r.stdout}${r.stderr}`);
    assert.match(r.stdout + r.stderr, /x@1\.2\.3/);
  }
  for (const id of WARN_IDS) {
    const r = lic(id);
    assert.equal(r.status, 0, `${id}\n${r.stdout}${r.stderr}`);
    assert.ok((r.stdout + r.stderr).includes(`x@1.2.3: ${id} (copyleft`), `${id} must warn`);
  }
});
