/**
 * Written at build time by scripts/compliance/generate-app-licences.mjs and resolved by
 * metro.config.js; it is not in the repository. Tests have their own small one.
 */
declare module '4velo-licences' {
  const licences: {
    packages: { name: string; version: string; license: string; texts: number[] }[];
    texts: string[];
  };
  export default licences;
}
