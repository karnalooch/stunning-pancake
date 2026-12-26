/**
 * The native part of the app, which no pnpm package reports: licences/native/native.json.
 *  maven       every Maven library of the release ("group:artifact:version" -> notice),
 *  components  C++ libraries built into the .so files and notices inside other libraries.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const NATIVE_DIR = join(dirname(fileURLToPath(import.meta.url)), 'licences/native');

export const readNative = (dir = NATIVE_DIR) => JSON.parse(readFileSync(join(dir, 'native.json'), 'utf8'));

/** Entries of the screen, with their whole texts; a missing or empty text stops with its name. */
export function nativeEntries(native = readNative(), dir = NATIVE_DIR) {
  const read = (file) => {
    const text = readFileSync(join(dir, file), 'utf8').replace(/\r\n/g, '\n').replace(/^\n+/, '').trimEnd();
    if (!text) throw new Error(`empty licence text: ${file}`);
    return text;
  };
  const entry = (name, version, { license, files }) => {
    if (!license || !files?.length) throw new Error(`no licence text for ${name}`);
    return { name, version, license, texts: files.map(read) };
  };
  return [
    ...Object.entries(native.maven).map(([coordinate, key]) => {
      const [group, artifact, version] = coordinate.split(':');
      return entry(`${group}:${artifact}`, version, native.notices[key] ?? {});
    }),
    ...native.components.map((component) => entry(component.name, '', component)),
  ];
}
