import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';

export interface AppBuild {
  version?: string;
  /** Number of the installed APK; absent in builds that were not given one. */
  number?: number;
  /** Number of the fix downloaded over the internet (#560); absent when the APK runs its own code. */
  patch?: number;
  /** Short SHA of the code that runs now. */
  sha?: string;
}

type BuildExtra = { number?: unknown; patch?: unknown; sha?: unknown } | undefined;
type ConfigWithBuild = { extra?: { build?: BuildExtra } } | null | undefined;

const asNumber = (value: unknown) => (typeof value === 'number' ? value : undefined);

/**
 * The config inside the APK. `Constants.expoConfig` comes from the downloaded fix when one
 * runs, so the number of the APK has to be read from here.
 */
function readInstalledConfig(): ConfigWithBuild {
  const manifest = requireOptionalNativeModule<{ manifest?: unknown }>('ExponentConstants')?.manifest;
  if (typeof manifest !== 'string') return manifest as ConfigWithBuild;
  try {
    return JSON.parse(manifest) as ConfigWithBuild;
  } catch {
    return undefined;
  }
}

/** Which build this is. Written into the app config when it is built (mobile/app.config.js). */
export function getAppBuild(): AppBuild {
  const running = Constants.expoConfig?.extra?.build as BuildExtra;
  return {
    version: Constants.expoConfig?.version,
    number: asNumber(readInstalledConfig()?.extra?.build?.number),
    patch: asNumber(running?.patch),
    sha: typeof running?.sha === 'string' ? running.sha : undefined,
  };
}

/**
 * One line to paste into a report, e.g. `4VELO 0.3.14 (9) 7979510`, with a fix
 * `4VELO 0.3.14 (9.2) …`. Without the number of the APK: `4VELO 0.3.14 (poprawka 2) …`.
 */
export function describeAppBuild({ version, number, patch, sha }: AppBuild, patchWord: string): string {
  const build =
    number === undefined
      ? patch === undefined ? '' : `${patchWord.toLowerCase()} ${patch}`
      : [number, patch].filter((part) => part !== undefined).join('.');
  return ['4VELO', version, build ? `(${build})` : undefined, sha].filter(Boolean).join(' ');
}
