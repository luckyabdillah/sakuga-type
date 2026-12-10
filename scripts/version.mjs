// The version lives in one place: the root package.json. Everything else is derived or kept in sync from it.
//   - scripts/build.mjs reads it for the browser manifests
//   - scripts/bump.mjs writes it to vscode/package.json and package-lock.json
//   - scripts/release.mjs refuses to run when those disagree
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const root = resolve(import.meta.dirname, '..');
export const files = {
  root: resolve(root, 'package.json'),
  lock: resolve(root, 'package-lock.json'),
  vscode: resolve(root, 'vscode/package.json'),
};

// Plain x.y.z only: browser manifests do not accept suffixes such as -beta.1.
export const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

export function currentVersion() {
  return readJson(files.root).version;
}

/** The version written in each file, so callers can compare them. */
export function allVersions() {
  const lock = readJson(files.lock);
  return {
    'package.json': readJson(files.root).version,
    'vscode/package.json': readJson(files.vscode).version,
    'package-lock.json': lock.version,
    'package-lock.json (packages[""])': lock.packages?.['']?.version,
  };
}

export function compare(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}
