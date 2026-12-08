// Generates the logo (assets/logo.svg) and the PNG icons (public/icons/*.png).
//   node scripts/make-icons.mjs
// Design: a lavender tile, a pink spiked burst, and the word "pon" (from sakuga-vfx lettering) in white with an ink edge.

import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const src = readFileSync(resolve(root, 'src/core/words.ts'), 'utf8');
const words = JSON.parse(src.slice(src.indexOf('= {') + 2, src.lastIndexOf(';')));
const [ww, wh, wpath] = words.pon;

const INK = '#1d1a4a';
const LINE = '#5a4fd8';
const PINK = '#ff5fa8';
const SOFT = '#b8b3ff';
const TILE = '#8f8df7';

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

const S = 128;
const scale = 92 / ww; // word is ~92px wide
const tx = S / 2 - (ww * scale) / 2;
const ty = S / 2 - (wh * scale) / 2 + 2;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}">
  <rect x="3" y="3" width="122" height="122" rx="30" fill="${TILE}" stroke="${INK}" stroke-width="5"/>
  <polygon points="${star(64, 64, 62, 13, 0.62, 0.1)}" fill="${PINK}"/>
  <polygon points="${star(64, 64, 52, 13, 0.55, 0.3)}" fill="${SOFT}" stroke="${LINE}" stroke-width="3" stroke-linejoin="round"/>
  <polygon points="${star(64, 64, 42, 13, 0.52, 0)}" fill="#ffffff" stroke="${LINE}" stroke-width="2" stroke-linejoin="round"/>
  <g transform="translate(${tx.toFixed(1)} ${ty.toFixed(1)}) rotate(-8 ${((ww * scale) / 2).toFixed(1)} ${((wh * scale) / 2).toFixed(1)}) scale(${scale.toFixed(4)})">
    <path d="${wpath}" fill="${INK}" stroke="${INK}" stroke-width="26" stroke-linejoin="round"/>
    <path d="${wpath}" fill="${PINK}"/>
  </g>
</svg>
`;

mkdirSync(resolve(root, 'assets'), { recursive: true });
mkdirSync(resolve(root, 'public/icons'), { recursive: true });
writeFileSync(resolve(root, 'assets/logo.svg'), svg);

for (const size of [16, 32, 48, 128]) {
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
  writeFileSync(resolve(root, `public/icons/${size}.png`), png);
}
// a big one for the store listings
writeFileSync(resolve(root, 'assets/logo-512.png'), new Resvg(svg, { fitTo: { mode: 'width', value: 512 } }).render().asPng());
console.log('icons written');

// Chrome Web Store "small promo tile" (440x280): the logo on a lavender field.
{
  const logo = readFileSync(resolve(root, 'assets/logo-512.png')).toString('base64');
  const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="280" viewBox="0 0 440 280">
  <rect width="440" height="280" fill="${SOFT}"/>
  <polygon points="${star(220, 140, 250, 17, 0.7, 0.1)}" fill="#c9c6ff"/>
  <polygon points="${star(220, 140, 190, 17, 0.62, 0.3)}" fill="${TILE}" opacity=".55"/>
  <image href="data:image/png;base64,${logo}" x="110" y="30" width="220" height="220"/>
</svg>`;
  mkdirSync(resolve(root, 'assets/store'), { recursive: true });
  writeFileSync(resolve(root, 'assets/store/promo-small-440x280.png'), new Resvg(tile).render().asPng());
  console.log('promo tile written');
}
