import * as Updates from 'expo-updates';
import { getAppBuild } from '../services/appBuild';

const MAX_PATCH = 1_000_000;
type ManifestWithBuild = {
  extra?: { expoClient?: { extra?: { build?: { patch?: unknown; channel?: unknown } } } };
} | null;

/**
 * The number of a fix this app may take, or null. The channel and the number come from the
 * part of the manifest that is covered by the signature. A build without a channel takes
 * nothing; a number that is not higher would bring an older fix back.
 */
export function acceptedPatch(manifest: unknown): number | null {
  const build = (manifest as ManifestWithBuild)?.extra?.expoClient?.extra?.build;
  const patch = build?.patch;
  if (!Updates.channel || build?.channel !== Updates.channel) return null;
  if (typeof patch !== 'number' || !Number.isInteger(patch) || patch < 1 || patch > MAX_PATCH) return null;
  return patch > (getAppBuild().patch ?? 0) ? patch : null;
}
