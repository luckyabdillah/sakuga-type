// Writes dist/sakuga-type-source.zip: the tracked source files, for stores that ask for the source of bundled code
// (Firefox AMO does). Uses `git ls-files`, so node_modules, dist and anything in .gitignore are left out.
// Files must be tracked or staged: run `git add -A` first on a fresh checkout.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { zipDir } from './zip.mjs';

const root = resolve(import.meta.dirname, '..');
// the landing page (site/) is not part of the extensions, so reviewers do not need it
const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
  .split('\0')
  .filter((f) => f && !f.startsWith('site/'));
if (!files.length) throw new Error('git ls-files returned nothing: run `git add -A` first');

const stage = mkdtempSync(join(tmpdir(), 'sakuga-src-'));
try {
  for (const f of files) {
    const to = join(stage, f);
    mkdirSync(dirname(to), { recursive: true });
    cpSync(join(root, f), to);
  }
  mkdirSync(join(root, 'dist'), { recursive: true });
  const out = join(root, 'dist/sakuga-type-source.zip');
  zipDir(stage, out);
  console.log(`wrote ${out} (${files.length} files)`);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
