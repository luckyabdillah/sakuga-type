// Generates the social preview image: assets/store/og-image-1200x630.png
//   node scripts/make-og.mjs   (or: npm run og)
// resvg cannot read woff2, so the text is turned into vector paths with opentype.js from the fonts' .woff files,
// the same fonts the website uses (Dela Gothic One, Zen Maru Gothic; SIL OFL).

import { Resvg } from '@resvg/resvg-js';
import ot from 'opentype.js';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const W = 1200;
const H = 630;
const INK = '#1d1a4a';
const LINE = '#5a4fd8';
const PINK = '#ff5fa8';
const SOFT = '#b8b3ff';
const TILE = '#8f8df7';

const loadFont = (pkg, file) => {
  const b = readFileSync(resolve(root, 'node_modules/@fontsource', pkg, 'files', file));
  return ot.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};
const dela = loadFont('dela-gothic-one', 'dela-gothic-one-latin-400-normal.woff');
const zen7 = loadFont('zen-maru-gothic', 'zen-maru-gothic-latin-700-normal.woff');
const zen5 = loadFont('zen-maru-gothic', 'zen-maru-gothic-latin-500-normal.woff');

const src = readFileSync(resolve(root, 'src/core/words.ts'), 'utf8');
const WORDS = JSON.parse(src.slice(src.indexOf('= {') + 2, src.indexOf('};', src.indexOf('= {')) + 1));

// a spiked star centred at (cx, cy)
function star(cx, cy, R, spikes, inner, turn = 0) {
  const pts = [];
  for (let i = 0; i < spikes * 2; i++) {
    const a = turn + (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? R * inner : R;
    pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
  }
  return pts.join(' ');
}

// a word placed by its top-left corner and width, rotated about its centre
function word(name, x, y, width, rot, dots = false) {
  const [w, h, path] = WORDS[name];
  const e = w * 0.035;
  const k = width / (w + 2 * e);
  const fill = dots ? 'url(#dots)' : '#fff';
  return (
    `<g transform="translate(${x} ${y}) rotate(${rot} ${(width / 2).toFixed(1)} ${(((h + 2 * e) * k) / 2).toFixed(1)}) scale(${k.toFixed(4)}) translate(${e.toFixed(1)} ${e.toFixed(1)})">` +
    `<path d="${path}" fill="${INK}" stroke="${INK}" stroke-width="${(e * 2).toFixed(1)}" stroke-linejoin="round"/>` +
    `<path d="${path}" fill="${fill}"/></g>`
  );
}

// Glyph outlines. opentype.js 2.0 can emit NaN when asked for a path at a non-zero offset, which makes SVG stop
// parsing the path (the rest of the text silently disappears). So paths are built at the origin and moved with a
// transform, and any NaN fails the script loudly.
function glyphs(font, text, size) {
  const d = font.getPath(text, 0, 0, size).toPathData(2);
  if (/NaN|undefined|Infinity/.test(d)) throw new Error(`bad path data for "${text}"`);
  return d;
}

// outlined headline text: ink stroke underneath, white fill on top
function title(text, x, baseline, size) {
  const d = glyphs(dela, text, size);
  return (
    `<g transform="translate(${x} ${baseline})">` +
    `<path d="${d}" fill="${INK}" stroke="${INK}" stroke-width="${(size * 0.14).toFixed(1)}" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="#fff"/></g>`
  );
}
const plain = (font, text, x, baseline, size, fill = INK) =>
  `<path transform="translate(${x} ${baseline})" d="${glyphs(font, text, size)}" fill="${fill}"/>`;

// layout: text on the left, impact art on the right
const left = 76;
const size = Math.floor((520 / dela.getAdvanceWidth('Sakuga', 1)) * 1);
const logo = readFileSync(resolve(root, 'assets/logo-512.png')).toString('base64');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <pattern id="bg" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="11" cy="11" r="2.6" fill="#fff" opacity=".4"/></pattern>
    <pattern id="dots" width="22" height="44" patternUnits="userSpaceOnUse"><rect width="22" height="44" fill="#fff"/>${[[0, 0], [22, 0], [0, 44], [22, 44], [11, 22]]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.2" fill="${INK}"/>`)
      .join('')}</pattern>
  </defs>
  <rect width="${W}" height="${H}" fill="${TILE}"/>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>

  <image href="data:image/png;base64,${logo}" x="${left - 8}" y="40" width="84" height="84"/>

  ${title('Sakuga', left, 282, size)}
  ${title('Type', left, 282 + Math.round(size * 0.98), size)}
  ${plain(zen7, 'Manga-style typing effects', left, 532, 38)}
  ${plain(zen5, 'for VS Code, Chrome and Firefox', left, 580, 30)}

  <g>
    <polygon points="${star(915, 318, 290, 15, 0.62, 0.1)}" fill="${PINK}"/>
    <polygon points="${star(915, 318, 248, 15, 0.58, 0.3)}" fill="${SOFT}" stroke="${LINE}" stroke-width="5" stroke-linejoin="round"/>
    <polygon points="${star(915, 318, 196, 15, 0.55, 0)}" fill="#fff" stroke="${LINE}" stroke-width="4" stroke-linejoin="round"/>
    ${word('pon', 742, 118, 330, -8)}
    ${word('don', 806, 296, 330, 6, true)}
    ${word('kachi', 716, 452, 236, -5)}
  </g>
</svg>`;

mkdirSync(resolve(root, 'assets/store'), { recursive: true });
const out = resolve(root, 'assets/store/og-image-1200x630.png');
writeFileSync(out, new Resvg(svg).render().asPng());
console.log('wrote', out, `(title size ${size}px)`);

// Chrome Web Store marquee tile (1400x560): the same picture, scaled to the height and centred on a wider field.
const [MW, MH] = [1400, 560];
const k = MH / H;
const marquee = svg
  .replace(`width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"`, `width="${MW}" height="${MH}" viewBox="0 0 ${MW} ${MH}"`)
  .replace(`<rect width="${W}" height="${H}" fill="${TILE}"/>`, `<rect width="${MW}" height="${MH}" fill="${TILE}"/>`)
  .replace(`<rect width="${W}" height="${H}" fill="url(#bg)"/>`, `<rect width="${MW}" height="${MH}" fill="url(#bg)"/><g transform="translate(${((MW - W * k) / 2).toFixed(1)} 0) scale(${k.toFixed(4)})">`)
  .replace('</svg>', '</g></svg>');
writeFileSync(resolve(root, 'assets/store/promo-marquee-1400x560.png'), new Resvg(marquee).render().asPng());
console.log('wrote marquee tile');
