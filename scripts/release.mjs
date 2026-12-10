// Builds every release artifact into release/ with versioned names and a checksum file.
//   npm run release                  full release build
//   npm run release -- --allow-dirty skip the clean-working-tree check (local experiments only)
// It builds files and nothing else: it never uploads, commits or tags.
import { execFileSync, execSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { allVersions, currentVersion, root } from './version.mjs';

const allowDirty = process.argv.includes('--allow-dirty');
const version = currentVersion();
const fail = (msg) => {
  console.error(`\nrelease aborted: ${msg}`);
  process.exit(1);
};
const run = (cmd, cwd = root) => {
  console.log(`\n$ ${cmd}`);
  execSync(cmd, { cwd, stdio: 'inherit' });
};

// 1. the version must be the same everywhere
const mismatched = Object.entries(allVersions()).filter(([, v]) => v !== version);
if (mismatched.length) {
  fail(`version differs from package.json (${version}): ${mismatched.map(([f, v]) => `${f} is ${v}`).join(', ')}. Run \`npm run bump\` to see them, and fix the odd one out by hand.`);
}

// 2. when run for a pushed tag (CI), the tag must name this version
if (process.env.GITHUB_REF_TYPE === 'tag' && process.env.GITHUB_REF_NAME !== `v${version}`) {
  fail(`tag ${process.env.GITHUB_REF_NAME} does not match package.json version v${version}`);
}

// 3. the source zip is built from tracked files, so uncommitted work would silently be missing from it
const dirty = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim();
if (dirty && !allowDirty) {
  fail(`the working tree has uncommitted changes:\n${dirty}\nCommit them first, or pass --allow-dirty for a local trial.`);
}

console.log(`Sakuga Type ${version}${dirty ? ' (dirty tree)' : ''}`);

// 4. build and check
run('npm run typecheck');
run('npm run build -- --zip');
run('npm run lint:firefox');
run('npm run build:vscode');

const out = resolve(root, 'release');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
run(`npx vsce package --out "${resolve(out, `sakuga-type-${version}.vsix`)}"`, resolve(root, 'vscode'));
run('npm run zip:source');

// 5. collect with versioned names
const copies = {
  'dist/sakuga-type-chrome.zip': `sakuga-type-chrome-${version}.zip`,
  'dist/sakuga-type-firefox.zip': `sakuga-type-firefox-${version}.zip`,
  'dist/sakuga-type-source.zip': `sakuga-type-source-${version}.zip`,
};
for (const [from, to] of Object.entries(copies)) copyFileSync(resolve(root, from), resolve(out, to));

// 6. checksums, so downloads can be verified
const names = readdirSync(out).sort();
const sums = names.map((n) => `${createHash('sha256').update(readFileSync(resolve(out, n))).digest('hex')}  ${n}`);
writeFileSync(resolve(out, 'SHA256SUMS.txt'), sums.join('\n') + '\n');

console.log(`\nrelease/ for v${version}:`);
for (const n of [...names, 'SHA256SUMS.txt']) console.log(`  ${n.padEnd(36)} ${(statSync(resolve(out, n)).size / 1024).toFixed(1)} KB`);
console.log(`\nnext: tag v${version} and push the tag, and the release workflow publishes these. Store uploads stay manual.`);
