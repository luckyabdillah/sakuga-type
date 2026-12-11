// Builds dist/chrome and dist/firefox from the same sources. Only the manifest differs.
//   node scripts/build.mjs           build both
//   node scripts/build.mjs --watch   rebuild on change
//   node scripts/build.mjs --zip     also write dist/*.zip (dependency-free, see scripts/zip.mjs)

import { build, context } from 'esbuild';
import { copyFileSync, cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { zipDir } from './zip.mjs';
import { resolve } from 'node:path';
import { currentVersion } from './version.mjs';

const root = resolve(import.meta.dirname, '..');
const watch = process.argv.includes('--watch');
const zip = process.argv.includes('--zip');

const base = {
  manifest_version: 3,
  name: 'Sakuga Type',
  version: currentVersion(), // single source of truth: package.json (see scripts/version.mjs)
  description: 'Manga-style typing effects in every text field.',
  permissions: ['storage', 'activeTab'],
  content_scripts: [
    {
      matches: ['<all_urls>'],
      js: ['content.js'],
      all_frames: true,
      match_about_blank: true,
      // about:srcdoc / about:blank / data: frames inherit the parent's origin and so match its URL pattern.
      // Firefox needs this for srcdoc iframes; Chrome 119+ also supports it.
      match_origin_as_fallback: true,
      run_at: 'document_idle',
    },
  ],
  icons: { 16: 'icons/16.png', 32: 'icons/32.png', 48: 'icons/48.png', 128: 'icons/128.png' },
  action: {
    default_popup: 'popup.html',
    default_title: 'Sakuga Type',
    default_icon: { 16: 'icons/16.png', 32: 'icons/32.png', 48: 'icons/48.png', 128: 'icons/128.png' },
  },
};

const manifests = {
  // match_origin_as_fallback needs Chrome 119+
  chrome: { ...base, minimum_chrome_version: '119' },
  firefox: {
    ...base,
    browser_specific_settings: {
      gecko: {
        id: 'sakuga-type@luckyabdillah', // permanent once published to AMO
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['none'] },
      },
      // data_collection_permissions is supported on Firefox for Android from 142
      gecko_android: { strict_min_version: '142.0' },
    },
  },
};

// popup fonts (latin subsets, SIL OFL) come from the @fontsource dev dependencies, same files as the landing page
const fontFiles = [
  ['dela-gothic-one', 'dela-gothic-one-latin-400-normal.woff2'],
  ['zen-maru-gothic', 'zen-maru-gothic-latin-500-normal.woff2'],
  ['zen-maru-gothic', 'zen-maru-gothic-latin-700-normal.woff2'],
];

const targets = { chrome: 'chrome110', firefox: 'firefox140' };

for (const name of Object.keys(manifests)) {
  const out = resolve(root, 'dist', name);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(resolve(root, 'public'), out, { recursive: true });
  const fonts = resolve(out, 'fonts');
  mkdirSync(fonts, { recursive: true });
  for (const [pkg, file] of fontFiles) copyFileSync(resolve(root, 'node_modules/@fontsource', pkg, 'files', file), resolve(fonts, file));
  for (const pkg of ['dela-gothic-one', 'zen-maru-gothic']) copyFileSync(resolve(root, 'node_modules/@fontsource', pkg, 'LICENSE'), resolve(fonts, `OFL-${pkg}.txt`));
  writeFileSync(resolve(out, 'manifest.json'), JSON.stringify(manifests[name], null, 2));

  const opts = {
    entryPoints: { content: resolve(root, 'src/web/content.ts'), popup: resolve(root, 'src/web/popup.ts') },
    outdir: out,
    bundle: true,
    format: 'iife',
    target: targets[name],
    sourcemap: false,
    logLevel: 'info',
  };
  if (watch) {
    const ctx = await context(opts);
    await ctx.watch();
  } else {
    await build(opts);
  }

  if (zip) {
    const file = resolve(root, 'dist', `sakuga-type-${name}.zip`);
    rmSync(file, { force: true });
    zipDir(out, file);
    console.log('wrote', file);
  }
}
if (watch) console.log('watching…');
