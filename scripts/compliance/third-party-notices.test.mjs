import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { pkgKey, requiredInputProblems, resolvePipLicense, runCheck } from './generate-third-party-notices.mjs';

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

function runCli(rows, requirements, { writeRequirements = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'notices-'));
  tmpDirs.push(root);
  mkdirSync(join(root, 'backend'), { recursive: true });
  if (writeRequirements) writeFileSync(join(root, 'backend', 'requirements.txt'), requirements.join('\n') + '\n');
  const bin = join(root, 'bin');
  mkdirSync(bin);
  writeFileSync(join(root, 'rows.json'), JSON.stringify(rows));
  writeFileSync(join(bin, 'fake-pip-licenses.mjs'), "import {readFileSync} from 'node:fs'; process.stdout.write(readFileSync(process.env.FAKE_ROWS, 'utf8'));\n");
  if (process.platform === 'win32') {
    writeFileSync(join(bin, 'pip-licenses.cmd'), '@echo off\r\nnode "%~dp0fake-pip-licenses.mjs"\r\n');
  } else {
    writeFileSync(join(bin, 'pip-licenses'), '#!/bin/sh\nexec node "$(dirname "$0")/fake-pip-licenses.mjs"\n');
    chmodSync(join(bin, 'pip-licenses'), 0o755);
  }
  const env = { ...process.env, THIRD_PARTY_NOTICES_ROOT: root, FAKE_ROWS: join(root, 'rows.json') };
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
