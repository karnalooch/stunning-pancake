import Constants from 'expo-constants';

export interface AppBuild {
  version?: string;
  /** Number of the build; absent in builds that were not given one. */
  number?: number;
  /** Short SHA of the code the build was made from. */
  sha?: string;
}

/** Which build this is. Written into the app config when it is built (mobile/app.config.js). */
export function getAppBuild(): AppBuild {
  const config = Constants.expoConfig;
  const build = config?.extra?.build as { number?: unknown; sha?: unknown } | undefined;
  return {
    version: config?.version,
    number: typeof build?.number === 'number' ? build.number : undefined,
    sha: typeof build?.sha === 'string' ? build.sha : undefined,
  };
}

/** One line to paste into a report, e.g. `4VELO 0.3.14 (9) 7979510`. */
export function describeAppBuild({ version, number, sha }: AppBuild): string {
  return ['4VELO', version, number === undefined ? undefined : `(${number})`, sha].filter(Boolean).join(' ');
}
