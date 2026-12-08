// Bundles the VS Code extension into vscode/dist/extension.js and prepares vscode/ for packaging.
//   node scripts/build-vscode.mjs           build
//   node scripts/build-vscode.mjs --watch   rebuild on change
import { build, context } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'vscode');
mkdirSync(resolve(out, 'dist'), { recursive: true });

// files vsce wants next to package.json
copyFileSync(resolve(root, 'public/icons/128.png'), resolve(out, 'icon.png'));
copyFileSync(resolve(root, 'LICENSE'), resolve(out, 'LICENSE'));
copyFileSync(resolve(root, 'THIRD_PARTY_NOTICES.md'), resolve(out, 'THIRD_PARTY_NOTICES.md'));

const opts = {
  entryPoints: [resolve(root, 'src/vscode/extension.ts')],
  outfile: resolve(out, 'dist/extension.js'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20', // VS Code 1.90+ ships Node 20
  external: ['vscode'],
  sourcemap: false,
  logLevel: 'info',
};

if (process.argv.includes('--watch')) {
  await (await context(opts)).watch();
  console.log('watching…');
} else {
  await build(opts);
}
