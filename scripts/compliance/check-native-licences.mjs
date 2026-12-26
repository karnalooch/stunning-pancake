#!/usr/bin/env node
/**
 * Compares the Maven libraries of the release, as Licensee reports them, with the committed
 * list licences/native/native.json. A library or a version that is not on it, or one that is
 * no longer used, stops the build: the list and its texts are reviewed by a person.
 *
 *   node scripts/compliance/check-native-licences.mjs <artifacts.json of licenseeAndroidRelease>
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readNative } from './native-licences.mjs';

export function compareWithRelease(artifacts, native = readNative()) {
  const used = new Set(artifacts.map((a) => `${a.groupId}:${a.artifactId}:${a.version}`));
  return {
    missing: [...used].filter((id) => !(id in native.maven)).sort(),
    stale: Object.keys(native.maven).filter((id) => !used.has(id)).sort(),
  };
}

function main([report]) {
  if (!report) {
    console.error('usage: check-native-licences.mjs <artifacts.json>');
    return 2;
  }
  const artifacts = JSON.parse(readFileSync(report, 'utf8'));
  const { missing, stale } = compareWithRelease(artifacts);
  if (!artifacts.length || missing.length || stale.length) {
    console.error('native licences: FAIL (scripts/compliance/licences/native/native.json)');
    for (const id of missing) console.error(`  not on the list: ${id}`);
    for (const id of stale) console.error(`  no longer in the release: ${id}`);
    return 1;
  }
  console.log(`native licences: ${artifacts.length} Maven libraries, all on the list`);
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
