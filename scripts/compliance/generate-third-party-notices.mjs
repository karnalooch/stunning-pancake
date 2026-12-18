#!/usr/bin/env node
/**
 * Generate THIRD_PARTY_NOTICES.md from admin/package-lock.json and backend/requirements.txt.
 * No network required for npm (lockfile licenses). Python uses pip-licenses or pip show when available.
 *
 * Usage:
 *   node scripts/compliance/generate-third-party-notices.mjs [--check] [--out PATH]
 *
 * --check  Exit 1 if disallowed licenses (GPL/AGPL/NC/proprietary) or UNKNOWN are found.
 */

import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
// THIRD_PARTY_NOTICES_ROOT is a test seam so the CLI can be run on fixture data.
const ROOT = process.env.THIRD_PARTY_NOTICES_ROOT
  ? resolve(process.env.THIRD_PARTY_NOTICES_ROOT)
  : resolve(__dirname, '../..');
const ADMIN_LOCK = join(ROOT, 'admin/package-lock.json');
const BACKEND_REQ = join(ROOT, 'backend/requirements.txt');
const DEFAULT_OUT = join(ROOT, 'THIRD_PARTY_NOTICES.md');

const DISALLOWED = /\b(AGPL|GPL|GNU General Public|GNU Affero|Non-Commercial|Non Commercial|Commercial|proprietary)\b/i;
const COPYLEFT_REVIEW = /\b(LGPL|MPL-2\.0|Mozilla Public)\b/i;

/** When package-lock.json omits license (offline fallback). */
const NPM_LICENSE_FALLBACK = {
  '@mapbox/jsonlint-lines-primitives': 'MIT',
};

/** SPDX-ish names for top-level backend deps when pip metadata is unavailable (offline fallback). */
const PY_LICENSE_FALLBACK_RAW = {
  django: 'BSD-3-Clause',
  djangorestframework: 'BSD-3-Clause',
  'django-cors-headers': 'MIT',
  'psycopg2-binary': 'LGPL-3.0-or-later',
  'python-dotenv': 'BSD-3-Clause',
  gunicorn: 'MIT',
  'drf-spectacular': 'BSD-3-Clause',
  redis: 'MIT',
  pydantic: 'MIT',
  requests: 'Apache-2.0',
  'dj-database-url': 'BSD-3-Clause',
  'django-filter': 'BSD-3-Clause',
  'djangorestframework-gis': 'BSD-3-Clause',
  stripe: 'MIT',
  pillow: 'MIT-Camera',
  'djangorestframework-simplejwt': 'MIT',
  'django-allauth': 'MIT',
  celery: 'BSD-3-Clause',
  'django-celery-results': 'BSD-3-Clause',
  'django-celery-beat': 'MIT',
  pluggy: 'MIT',
  'firebase-admin': 'Apache-2.0',
  'sentry-sdk': 'MIT',
  whitenoise: 'MIT',
  'scikit-learn': 'BSD-3-Clause',
  sendgrid: 'MIT',
  cryptography: 'Apache-2.0 OR BSD-3-Clause',
  'django-stubs': 'MIT',
};

/** One package-key function for every map, lookup and allowlist (PEP 503). */
export function pkgKey(name) {
  return String(name).toLowerCase().replace(/[-_.]+/g, '-');
}

const PY_LICENSE_FALLBACK = new Map(
  Object.entries(PY_LICENSE_FALLBACK_RAW).map(([k, v]) => [pkgKey(k), v]),
);

function parseArgs(argv) {
  const args = { check: false, out: DEFAULT_OUT };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--check') args.check = true;
    else if (argv[i] === '--out' && argv[i + 1]) args.out = resolve(argv[++i]);
  }
  return args;
}

function normalizeLicense(raw) {
  if (raw == null) return 'UNKNOWN';
  if (typeof raw === 'string') return raw.trim() || 'UNKNOWN';
  if (Array.isArray(raw)) return raw.map((x) => normalizeLicense(x)).join(' OR ');
  if (typeof raw === 'object') {
    if (raw.type) return String(raw.type).trim();
    if (raw.license) return normalizeLicense(raw.license);
  }
  return 'UNKNOWN';
}

function licenseGroupKey(license) {
  const n = license.toUpperCase();
  if (n.includes('MIT')) return 'MIT';
  if (n.includes('APACHE')) return 'Apache-2.0';
  if (n.includes('BSD')) return 'BSD';
  if (n.includes('ISC')) return 'ISC';
  if (n.includes('LGPL')) return 'LGPL';
  if (n.includes('GPL')) return 'GPL';
  if (n.includes('MPL')) return 'MPL';
  if (n === 'UNKNOWN') return 'UNKNOWN';
  return license;
}

function packageNameFromLockPath(lockPath) {
  const idx = lockPath.lastIndexOf('node_modules/');
  if (idx === -1) return null;
  return lockPath.slice(idx + 'node_modules/'.length);
}

function readNpmPackageJsonLicense(name) {
  const pkgJsonPath = join(ROOT, 'admin/node_modules', name, 'package.json');
  if (!existsSync(pkgJsonPath)) return null;
  try {
    const pkg = JSON.parse(readFileSync(pkgJsonPath, 'utf8'));
    return normalizeLicense(pkg.license);
  } catch {
    return null;
  }
}

function resolveNpmLicense(name, lockLicense) {
  const fromLock = normalizeLicense(lockLicense);
  if (fromLock !== 'UNKNOWN') return fromLock;
  const fromNode = readNpmPackageJsonLicense(name);
  if (fromNode && fromNode !== 'UNKNOWN') return fromNode;
  if (NPM_LICENSE_FALLBACK[name]) return NPM_LICENSE_FALLBACK[name];
  return 'UNKNOWN';
}

function scanNpmLockfile() {
  if (!existsSync(ADMIN_LOCK)) {
    console.warn('warn: admin/package-lock.json not found');
    return [];
  }
  const lock = JSON.parse(readFileSync(ADMIN_LOCK, 'utf8'));
  const entries = [];
  for (const [path, meta] of Object.entries(lock.packages || {})) {
    if (!path.startsWith('node_modules/')) continue;
    const name = packageNameFromLockPath(path);
    if (!name) continue;
    entries.push({
      ecosystem: 'npm',
      name,
      version: meta.version || '',
      license: resolveNpmLicense(name, meta.license),
    });
  }
  entries.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
  return entries;
}

function parseRequirementsTxt() {
  if (!existsSync(BACKEND_REQ)) return [];
  const lines = readFileSync(BACKEND_REQ, 'utf8').split(/\r?\n/);
  const specs = [];
  specs.unparsed = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const bare = trimmed.split('#')[0].trim();
    const match = bare.match(/^([A-Za-z0-9][A-Za-z0-9._-]*)(.*)$/);
    if (!match) {
      specs.unparsed.push(bare);
      continue;
    }
    let name = match[1];
    const extras = name.match(/^([^\[]+)\[([^\]]+)\]$/);
    if (extras) name = extras[1];
    specs.push({ name, spec: bare });
  }
  return specs;
}

/**
 * --check must fail closed when its required inputs are missing. The only
 * required input is backend/requirements.txt (non-empty). admin/package-lock.json
 * is intentionally NOT required: the repo uses pnpm, so no npm lockfile exists
 * (known npm scanning gap, see the PR report).
 */
export function requiredInputProblems(specs, requirementsExists) {
  const problems = [];
  if (!requirementsExists) {
    problems.push('backend/requirements.txt not found');
  } else if (specs.length === 0) {
    problems.push('backend/requirements.txt contains no requirements');
  }
  // Includes (-r/-c), editable/URL-only lines etc. would silently skip packages.
  for (const line of specs.unparsed ?? []) {
    problems.push(`backend/requirements.txt line not scanned: ${line}`);
  }
  return problems;
}

let pipLicensesCache;
function pipLicensesJson() {
  if (pipLicensesCache === undefined) pipLicensesCache = pipLicensesJsonUncached();
  return pipLicensesCache;
}

function pipLicensesJsonUncached() {
  try {
    const out = execSync('pip-licenses --format=json --with-urls', {
      cwd: join(ROOT, 'backend'),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 120_000,
    });
    return JSON.parse(out);
  } catch {
    return null;
  }
}

function pipShowLicense(pkgName) {
  try {
    const out = execSync(`pip show ${pkgName}`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 30_000,
    });
    const m = out.match(/^License:\s*(.+)$/m);
    const m2 = out.match(/^Version:\s*(.+)$/m);
    return {
      license: m ? m[1].trim() : null,
      version: m2 ? m2[1].trim() : '',
    };
  } catch {
    return null;
  }
}

/**
 * numpy and h3 wheels put the full license text in the pip `License` field, so
 * the keyword scan would flag bundled-library notices (e.g. GPL-with-GCC-
 * exception inside numpy's text) as DISALLOWED. These two packages get a
 * reviewed SPDX id ONLY when the complete pip-licenses `License` value, after
 * whitespace-only normalisation, is byte-for-byte (SHA-256) equal to a variant
 * captured from real pip-licenses output for that exact package and version.
 * No fragment matching, no fallback map: anything else (other version, missing
 * row, empty field, appended/prepended/edited text) becomes an UNKNOWN error.
 */
export function normalizeWhitespace(text) {
  return String(text).replace(/\s+/g, ' ').trim();
}

export function licenseTextSha256(text) {
  return createHash('sha256').update(normalizeWhitespace(text)).digest('hex');
}

export const VERIFIED_PIP_LICENSE_TEXTS = {
  numpy: {
    spdx: 'BSD-3-Clause',
    variants: {
      '1.26.4': [
        // CI (ubuntu, pip-licenses, "BSD License; <text>") - run 50329479298
        '56f816fd36ed44e3efc0dce11d10e8e29c4420816e8b47ad55f93777efe15e61',
        // Windows wheel (local pip-licenses)
        'f711d5e9ac650784426d6d7a37bde5d679f6e499ecb17c2c61fdc305bf8cad3a',
      ],
    },
  },
  h3: {
    spdx: 'Apache-2.0',
    variants: {
      // "<Apache-2.0 text>; Apache Software License" (CI run 50329479298 and local)
      '4.5.1': ['6b85b7df3b3d88ae93770aa31a397227a72545b3868e36daf0049090ad79875b'],
    },
  },
};

export function isVerifiedPackage(name) {
  return Object.hasOwn(VERIFIED_PIP_LICENSE_TEXTS, pkgKey(name));
}

export function resolvePipLicense(key, version, rawLicense) {
  if (!isVerifiedPackage(key)) return rawLicense;
  key = pkgKey(key);
  const rule = VERIFIED_PIP_LICENSE_TEXTS[key];
  const text = rawLicense == null ? '' : String(rawLicense);
  const allowed = Object.hasOwn(rule.variants, version) ? rule.variants[version] : [];
  if (text.trim() && allowed.includes(licenseTextSha256(text))) return rule.spdx;
  return `UNKNOWN (unverified ${key}@${version || '?'} license metadata, sha256 ${licenseTextSha256(text).slice(0, 12)})`;
}

function scanPythonRequirements(strict = false) {
  const specs = parseRequirementsTxt();
  const pipMap = new Map();
  const pipJson = pipLicensesJson();
  if (Array.isArray(pipJson)) {
    for (const row of pipJson) {
      if (typeof row?.Name !== 'string') continue;
      const key = pkgKey(row.Name);
      const next = { license: normalizeLicense(row.License), version: row.Version || '' };
      const prev = pipMap.get(key);
      // Duplicate package rows: identical data is harmless, contradictory data
      // is a refusal (never "last row wins").
      if (prev && (prev.conflict || prev.license !== next.license || prev.version !== next.version)) {
        pipMap.set(key, { conflict: true, license: 'UNKNOWN', version: prev.version || next.version });
      } else if (!prev) {
        pipMap.set(key, next);
      }
    }
  }

  const entries = [];
  for (const { name, spec } of specs) {
    const key = pkgKey(name);
    let license = 'UNKNOWN';
    let version = '';
    const fromPip = pipMap.get(key);
    if (fromPip?.conflict) {
      license = `UNKNOWN (conflicting duplicate pip-licenses rows for ${key})`;
      version = fromPip.version;
    } else if (fromPip) {
      license = resolvePipLicense(key, fromPip.version, fromPip.license);
      version = fromPip.version;
    } else if (strict) {
      // --check: no pip-licenses row means no license evidence. No pip show,
      // no fallback map: refuse, naming the package.
      license = `UNKNOWN (no pip-licenses row for ${name})`;
      const verMatch = spec.match(/==\s*([^\s,;]+)/);
      if (verMatch) version = verMatch[1];
    } else {
      const shown = isVerifiedPackage(key) ? null : pipShowLicense(name);
      if (isVerifiedPackage(key)) {
        // No pip-licenses row: never trust pip show / the fallback map for these.
        license = resolvePipLicense(key, '', '');
      } else if (shown?.license) {
        license = normalizeLicense(shown.license);
        version = shown.version;
      } else if (PY_LICENSE_FALLBACK.has(key)) {
        license = PY_LICENSE_FALLBACK.get(key);
      }
      if (!version) {
        const verMatch = spec.match(/==\s*([^\s,;]+)/);
        if (verMatch) version = verMatch[1];
        else {
          const geMatch = spec.match(/>=\s*([^\s,;]+)/);
          if (geMatch) version = `>=${geMatch[1]}`;
        }
      }
    }
    entries.push({
      ecosystem: 'pip',
      name,
      version,
      license,
      spec,
    });
  }
  entries.sort((a, b) => a.name.localeCompare(b.name));
  return entries;
}

function groupByLicense(entries) {
  const groups = new Map();
  for (const e of entries) {
    const key = licenseGroupKey(e.license);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(e);
  }
  const order = ['MIT', 'Apache-2.0', 'BSD', 'ISC', 'LGPL', 'MPL', 'GPL', 'UNKNOWN'];
  return [...groups.entries()].sort((a, b) => {
    const ia = order.indexOf(a[0]);
    const ib = order.indexOf(b[0]);
    if (ia === -1 && ib === -1) return a[0].localeCompare(b[0]);
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });
}

function formatEntry(e) {
  const ver = e.version ? `@${e.version}` : '';
  return `- \`${e.name}${ver}\` — ${e.license}`;
}

function buildMarkdown(npmEntries, pipEntries) {
  const generated = new Date().toISOString().slice(0, 10);
  const lines = [
    '# Third-Party Notices',
    '',
    `> Auto-generated on **${generated}**. Do not edit manually.`,
    '> Regenerate before each production release (see [docs/compliance/RELEASE_LEGAL_COMPLIANCE_PACKAGE.md](docs/compliance/RELEASE_LEGAL_COMPLIANCE_PACKAGE.md)).',
    '',
    '## How to regenerate',
    '',
    '```bash',
    '# From repository root (npm lockfile only; no network required for admin):',
    'node scripts/compliance/generate-third-party-notices.mjs',
    '',
    '# Or from admin workspace (after npm ci):',
    'cd admin && npm run licenses:report',
    '',
    '# For accurate Python licenses, install backend deps first:',
    'pip install -r backend/requirements.txt',
    'pip install pip-licenses',
    'node scripts/compliance/generate-third-party-notices.mjs',
    '```',
    '',
    '## Summary',
    '',
    `| Stack | Packages | Source |`,
    `|-------|----------|--------|`,
    `| Admin (npm) | ${npmEntries.length} | \`admin/package-lock.json\` |`,
    `| Backend (pip, direct) | ${pipEntries.length} | \`backend/requirements.txt\` |`,
    '',
    '> Transitive Python dependencies are included when `pip-licenses` is installed; otherwise only direct requirements are listed with fallback SPDX names.',
    '',
    '## Admin Dashboard (npm)',
    '',
  ];

  if (npmEntries.length === 0) {
    lines.push('_No npm packages found._', '');
  } else {
    for (const [group, items] of groupByLicense(npmEntries)) {
      lines.push(`### ${group}`, '');
      for (const e of items) lines.push(formatEntry(e));
      lines.push('');
    }
  }

  lines.push('## Backend (Python, direct requirements)', '');
  if (pipEntries.length === 0) {
    lines.push('_No Python packages found._', '');
  } else {
    for (const [group, items] of groupByLicense(pipEntries)) {
      lines.push(`### ${group}`, '');
      for (const e of items) lines.push(formatEntry(e));
      lines.push('');
    }
  }

  lines.push(
    '## License policy',
    '',
    'Production releases must not ship with **unreviewed** GPL/AGPL or unknown licenses.',
    'LGPL dependencies (e.g. psycopg2-binary) require legal review for distribution model.',
    'Run `node scripts/compliance/generate-third-party-notices.mjs --check` in CI to flag blockers.',
    '',
  );

  return lines.join('\n');
}

export function runCheck(npmEntries, pipEntries) {
  const problems = [];
  const all = [...npmEntries, ...pipEntries];
  for (const e of all) {
    // Errors take precedence over warnings: LGPL + UNKNOWN is a refusal.
    if (DISALLOWED.test(e.license)) {
      problems.push({ level: 'error', pkg: e.name, license: e.license, reason: 'disallowed license' });
    } else if (e.license === 'UNKNOWN' || /\bUNKNOWN\b/i.test(e.license)) {
      problems.push({ level: 'error', pkg: e.name, license: e.license, reason: 'unknown license' });
    } else if (COPYLEFT_REVIEW.test(e.license)) {
      problems.push({ level: 'warn', pkg: e.name, license: e.license, reason: 'copyleft — legal review required' });
    }
  }
  return problems;
}

function main() {
  const args = parseArgs(process.argv);
  if (process.env.THIRD_PARTY_NOTICES_ROOT) {
    console.warn(`warn: THIRD_PARTY_NOTICES_ROOT override active: ${ROOT}`);
  }
  if (args.check) {
    const missing = requiredInputProblems(parseRequirementsTxt(), existsSync(BACKEND_REQ));
    if (missing.length) {
      console.error('\nLicense compliance check FAILED (required input missing):');
      for (const m of missing) console.error(`  [error] ${m} (root: ${ROOT})`);
      process.exit(1);
    }
    const scan = pipLicensesJson();
    if (!Array.isArray(scan) || scan.length === 0) {
      console.error('\nLicense compliance check FAILED: pip-licenses output unavailable or empty (pip install -r backend/requirements.txt && pip install pip-licenses).');
      process.exit(1);
    }
  }
  const npmEntries = scanNpmLockfile();
  const pipEntries = scanPythonRequirements(args.check);
  const md = buildMarkdown(npmEntries, pipEntries);

  if (!args.check) {
    writeFileSync(args.out, md, 'utf8');
    console.log(`Wrote ${args.out}`);
    console.log(`  npm: ${npmEntries.length} packages`);
    console.log(`  pip: ${pipEntries.length} direct packages`);
  }

  const problems = runCheck(npmEntries, pipEntries);
  const errors = problems.filter((p) => p.level === 'error');
  const warns = problems.filter((p) => p.level === 'warn');

  if (warns.length) {
    console.warn('\nLicense review warnings:');
    for (const w of warns) console.warn(`  [warn] ${w.pkg}: ${w.license} (${w.reason})`);
  }

  if (args.check) {
    if (errors.length) {
      console.error('\nLicense compliance check FAILED:');
      for (const e of errors) console.error(`  [error] ${e.pkg}: ${e.license} (${e.reason})`);
      process.exit(1);
    }
    if (warns.length) {
      console.warn('\nLicense check passed with warnings (copyleft review required).');
    } else {
      console.log('License compliance check passed.');
    }
    return;
  }

  if (errors.length) {
    console.warn('\nNote: run with --check before release; current data has license blockers:');
    for (const e of errors) console.error(`  [error] ${e.pkg}: ${e.license}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
