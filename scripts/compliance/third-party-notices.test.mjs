import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolvePipLicense, runCheck } from './generate-third-party-notices.mjs';

const NUMPY_TEXT =
  'Copyright (c) 2005-2023, NumPy Developers.\nAll rights reserved.\n\nRedistribution and use in source and binary forms, with or without modification, are permitted.\n\nBundled: GPL-3.0-with-GCC-exception, LGPL-2.1';
const H3_TEXT =
  'Apache License\n                           Version 2.0, January 2004\n ... Commercial use ...\n limitations under the License.\n   ';

const errorsFor = (name, license) =>
  runCheck([], [{ name, license }]).filter((p) => p.level === 'error');

test('numpy 1.26.4 with recognised BSD text is accepted', () => {
  const lic = resolvePipLicense('numpy', '1.26.4', NUMPY_TEXT);
  assert.equal(lic, 'BSD-3-Clause');
  assert.equal(errorsFor('numpy', lic).length, 0);
});

test('h3 4.5.1 with recognised Apache text is accepted', () => {
  const lic = resolvePipLicense('h3', '4.5.1', H3_TEXT);
  assert.equal(lic, 'Apache-2.0');
  assert.equal(errorsFor('h3', lic).length, 0);
});

test('pip-licenses output with trove classifier is accepted', () => {
  assert.equal(resolvePipLicense('numpy', '1.26.4', `BSD License; ${NUMPY_TEXT}`), 'BSD-3-Clause');
  assert.equal(resolvePipLicense('h3', '4.5.0', `${H3_TEXT}; Apache Software License`), 'Apache-2.0');
  assert.equal(
    resolvePipLicense('h3', '4.5.0', `${H3_TEXT}; Apache Software License; GPL-3.0`),
    `${H3_TEXT}; Apache Software License; GPL-3.0`,
  );
});

test('multi-line or long field of another package is still rejected', () => {
  const gpl = 'GPL-3.0\nUNKNOWN';
  assert.equal(resolvePipLicense('somepkg', '1.0.0', gpl), gpl);
  assert.equal(errorsFor('somepkg', resolvePipLicense('somepkg', '1.0.0', gpl)).length, 1);
  const long = `GNU General Public License ${'x'.repeat(200)}`;
  assert.equal(errorsFor('other', resolvePipLicense('other', '2.0', long)).length, 1);
  // Packages that merely appear in the curated fallback map get no override either.
  assert.equal(errorsFor('django', resolvePipLicense('django', '5.2.20', gpl)).length, 1);
});

test('numpy/h3 at an unverified version or with altered text are rejected', () => {
  assert.equal(resolvePipLicense('numpy', '2.0.0', NUMPY_TEXT), NUMPY_TEXT);
  assert.equal(errorsFor('numpy', resolvePipLicense('numpy', '2.0.0', NUMPY_TEXT)).length, 1);
  assert.equal(errorsFor('h3', resolvePipLicense('h3', '4.9.0', H3_TEXT)).length, 1);
  assert.equal(errorsFor('numpy', resolvePipLicense('numpy', '1.26.4', 'GPL-3.0\nUNKNOWN')).length, 1);
  assert.equal(errorsFor('h3', resolvePipLicense('h3', '4.5.1', 'GPL-3.0')).length, 1);
});
