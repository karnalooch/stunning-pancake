/* eslint-env jest */
/**
 * The source of a released version, next to the present one: `mobile/.released/<commit>/src`.
 * It uses the packages installed now, like a patch uses those of the APK.
 */
import { execFileSync } from 'child_process';
import { existsSync, mkdirSync, renameSync, rmSync } from 'fs';
import { join } from 'path';

const MOBILE = join(__dirname, '../../..');

export function releasedSource(commit: string): string {
  const target = join(MOBILE, '.released', commit);
  if (existsSync(target)) return join(target, 'src');
  const temporary = `${target}.${process.pid}`;
  mkdirSync(temporary, { recursive: true });
  const index = join(temporary, 'index');
  const git = (...args: string[]) =>
    execFileSync('git', args, {
      cwd: join(MOBILE, '..'),
      env: { ...process.env, GIT_INDEX_FILE: index },
      stdio: 'pipe',
    });
  // An index of its own: the one of the working copy stays as it is.
  git('read-tree', `${commit}:mobile/src`);
  git('checkout-index', '--all', `--prefix=${join(temporary, 'src').replace(/\\/g, '/')}/`);
  rmSync(index);
  try {
    renameSync(temporary, target);
  } catch (error) {
    // Another worker of Jest was faster.
    rmSync(temporary, { recursive: true, force: true });
    if (!existsSync(target)) throw error;
  }
  return join(target, 'src');
}
