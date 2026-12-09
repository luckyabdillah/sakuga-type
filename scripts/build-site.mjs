// Builds the landing page into dist/site (static files, works from file:// too).
//   node scripts/build-site.mjs
// To host it: publish dist/site (GitHub Pages, Vercel, Netlify). All links inside are relative.
import { build } from 'esbuild';
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'dist/site');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// og:image must be an absolute URL for crawlers. Set SITE_URL (with a trailing slash) when building for a real host:
//   SITE_URL=https://luckyabdillah.github.io/sakuga-type/ npm run build:site
// Without it the link stays relative, which is fine for local preview only.
const siteUrl = process.env.SITE_URL ?? '';
if (siteUrl && !siteUrl.endsWith('/')) throw new Error('SITE_URL must end with a slash');
writeFileSync(resolve(out, 'index.html'), readFileSync(resolve(root, 'site/index.html'), 'utf8').replaceAll('%SITE_URL%', siteUrl));
copyFileSync(resolve(root, 'assets/store/og-image-1200x630.png'), resolve(out, 'og-image.png'));
cpSync(resolve(root, 'site/style.css'), resolve(out, 'style.css'));
copyFileSync(resolve(root, 'assets/logo.svg'), resolve(out, 'logo.svg'));
copyFileSync(resolve(root, 'assets/logo-512.png'), resolve(out, 'logo-512.png'));
copyFileSync(resolve(root, 'public/icons/48.png'), resolve(out, 'favicon.png'));

// self-hosted fonts (latin subsets) and their OFL licenses; they come from the @fontsource dev dependencies
const fonts = resolve(out, 'fonts');
mkdirSync(fonts, { recursive: true });
const fontFiles = [
  ['dela-gothic-one', 'dela-gothic-one-latin-400-normal.woff2'],
  ['zen-maru-gothic', 'zen-maru-gothic-latin-500-normal.woff2'],
  ['zen-maru-gothic', 'zen-maru-gothic-latin-700-normal.woff2'],
];
for (const [pkg, file] of fontFiles) copyFileSync(resolve(root, 'node_modules/@fontsource', pkg, 'files', file), resolve(fonts, file));
for (const pkg of ['dela-gothic-one', 'zen-maru-gothic']) {
  copyFileSync(resolve(root, 'node_modules/@fontsource', pkg, 'LICENSE'), resolve(fonts, `OFL-${pkg}.txt`));
}

await build({
  entryPoints: [resolve(root, 'site/main.ts')],
  outfile: resolve(out, 'main.js'),
  bundle: true,
  format: 'iife',
  target: 'es2020',
  minify: true,
  logLevel: 'info',
});

console.log('\nOpen dist/site/index.html. (site/index.html is only the source: it has no logo, fonts or script until built.)');
