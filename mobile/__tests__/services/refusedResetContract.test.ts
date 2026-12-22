/* eslint-env jest */
/**
 * Only the rider's "send now" starts the count of refused rides over (#788, #796): every button that
 * runs the manual recovery says so, and the background delivery never does.
 */
import fs from 'fs';
import path from 'path';

const SRC = path.resolve(__dirname, '../../src');
const files = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return files(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });

const calls = files(SRC).flatMap((file) => {
  const text = fs.readFileSync(file, 'utf8');
  return [...text.matchAll(/runManualGpsRecovery\(([^)]*)\)?/g)]
    .filter((m) => !/^\s*export async function/.test(text.slice(text.lastIndexOf('\n', m.index) + 1, m.index! + 40)))
    .map((m) => ({ file: path.relative(SRC, file).replace(/\\/g, '/'), args: m[1] }));
});

describe('the manual recovery and the count of refused rides', () => {
  test('both buttons of the rider pass resetRefused: true', () => {
    const buttons = calls.filter((c) => c.file !== 'services/GpsSyncManager.ts');
    expect(buttons.map((c) => c.file).sort()).toEqual(['bootstrap/useRideLifecycle.ts', 'screens/GpsDiagnosticsScreen.tsx']);
    for (const call of buttons) expect(call.args).toContain('resetRefused: true');
  });

  test('the background delivery calls it without resetRefused', () => {
    const delivery = calls.filter((c) => c.file === 'services/GpsSyncManager.ts');
    expect(delivery.length).toBeGreaterThan(0);
    for (const call of delivery) expect((call.args ?? '').trim()).toBe('');
  });
});
