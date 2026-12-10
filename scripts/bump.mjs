// Raises the version everywhere it is stored. Edits files only: it does not commit or tag.
//   npm run bump -- patch      0.1.1 → 0.1.2
//   npm run bump -- minor      0.1.1 → 0.2.0
//   npm run bump -- major      0.1.1 → 1.0.0
//   npm run bump -- 0.3.0      an exact version (must be higher than the current one)
//   npm run bump               show the current version and whether the files agree
import { readFileSync, writeFileSync } from 'node:fs';
import { SEMVER, allVersions, compare, currentVersion, files } from './version.mjs';

const arg = process.argv[2];
const current = currentVersion();

if (!arg) {
  console.log(`current version: ${current}`);
  for (const [file, v] of Object.entries(allVersions())) console.log(`  ${v === current ? 'ok ' : 'OUT'} ${file}: ${v}`);
  console.log('usage: npm run bump -- patch | minor | major | x.y.z');
  process.exit(0);
}

const [maj, min, pat] = current.split('.').map(Number);
const next =
  arg === 'patch' ? `${maj}.${min}.${pat + 1}` :
  arg === 'minor' ? `${maj}.${min + 1}.0` :
  arg === 'major' ? `${maj + 1}.0.0` :
  arg.replace(/^v/, '');

if (!SEMVER.test(next)) {
  console.error(`"${arg}" is not patch, minor, major or a plain x.y.z version (suffixes like -beta.1 are not allowed in browser manifests)`);
  process.exit(1);
}
if (compare(next, current) <= 0) {
  console.error(`${next} is not higher than the current version ${current}`);
  process.exit(1);
}

// Replace only the first "version" value of each file, as text, so formatting and key order stay untouched.
function setVersion(file, patch) {
  const before = readFileSync(file, 'utf8');
  const after = patch(before);
  if (after === before) throw new Error(`could not update the version in ${file}`);
  writeFileSync(file, after);
}
const first = (text) => text.replace(/("version":\s*")[^"]+(")/, `$1${next}$2`);

setVersion(files.root, first);
setVersion(files.vscode, first);
// package-lock.json holds the version twice: at the top and under packages[""]. Both come before any dependency.
setVersion(files.lock, (text) => {
  let n = 0;
  return text.replace(/("version":\s*")[^"]+(")/g, (m, a, b) => (n++ < 2 ? `${a}${next}${b}` : m));
});

const seen = allVersions();
const bad = Object.entries(seen).filter(([, v]) => v !== next);
if (bad.length) {
  console.error('versions still disagree:', bad);
  process.exit(1);
}

console.log(`${current} → ${next}\n`);
console.log('updated: package.json, vscode/package.json, package-lock.json (the browser manifests follow package.json when built)\n');
console.log('next:');
console.log(`  git commit -am "release: v${next}"`);
console.log(`  git tag v${next}`);
console.log('  git push && git push --tags      # the tag starts the release workflow');
