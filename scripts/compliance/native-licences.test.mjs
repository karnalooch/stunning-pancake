import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { compareWithRelease } from './check-native-licences.mjs';
import { nativeEntries, readNative } from './native-licences.mjs';

const artifact = (groupId, artifactId, version) => ({ groupId, artifactId, version });

test('the committed list: every entry has its whole text', () => {
  const native = readNative();
  const entries = nativeEntries(native);
  assert.equal(entries.length, Object.keys(native.maven).length + native.components.length);
  assert.ok(entries.every((e) => e.texts.length && e.texts.every((t) => t.length > 40)));
  for (const library of ['libmaplibre.so', 'librnskia.so', 'libhermesvm.so', 'libmmkv.so']) {
    assert.ok(native.components.some((c) => c.so?.includes(library)), library);
  }
});

test('an entry without a text stops', () => {
  assert.throws(() => nativeEntries({ notices: {}, components: [], maven: { 'g:a:1': 'unknown' } }), /g:a/);
});

test('a new library, another version and a dropped one are all reported', () => {
  const native = { maven: { 'g:a:1': 'x', 'g:gone:1': 'x' } };
  assert.deepEqual(compareWithRelease([artifact('g', 'a', '2'), artifact('g', 'new', '1')], native), {
    missing: ['g:a:2', 'g:new:1'],
    stale: ['g:a:1', 'g:gone:1'],
  });
  assert.deepEqual(compareWithRelease([artifact('g', 'a', '1'), artifact('g', 'gone', '1')], native), {
    missing: [],
    stale: [],
  });
});

test('the config plugin adds Licensee to the generated Gradle files once', () => {
  const { addClasspath, addApply } = createRequire(import.meta.url)('../../mobile/plugins/withLicensee.js');
  const root = addClasspath("buildscript {\n  dependencies {\n    classpath('com.android.tools.build:gradle')\n  }\n}\n");
  assert.match(root, /licensee-gradle-plugin:1\.14\.1/);
  assert.equal(addClasspath(root), root);
  const app = addApply('apply plugin: "com.android.application"\n');
  assert.match(app, /apply plugin: 'app\.cash\.licensee'/);
  assert.equal(addApply(app), app);
});
