// Renders every letter form (and the given words) with Noto Naskh Arabic in a
// headless browser, so the browser does the Arabic shaping. Writes one PNG
// mask per glyph plus masks.json. skeleton.py turns them into stroke paths.
//
//   node tools/strokes/render.mjs <font.ttf> <outDir> [words.json]
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright'); // NODE_PATH=$(npm root -g) if installed globally

const [fontPath, out, wordsPath] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const ZWJ = '‍';
const abc = JSON.parse(readFileSync(new URL('../../data/alfabeto/letters.json', import.meta.url)));

const jobs = [];
for (const id of abc.order) {
  const l = abc.letters.find((x) => x.id === id);
  const forms = l.joins
    ? [['iso', l.ch], ['ini', l.ch + ZWJ], ['med', ZWJ + l.ch + ZWJ], ['fin', ZWJ + l.ch]]
    : [['iso', l.ch], ['fin', ZWJ + l.ch]];
  for (const [f, text] of forms) jobs.push({ key: `${id}.${f}`, text });
}
// Special signs (ة ى ء لا ال): only the shapes listed in their own forms.
for (const l of abc.letters) {
  if (abc.order.includes(l.id) || !l.forms) continue;
  jobs.push({ key: `${l.id}.iso`, text: l.ch });
  if (l.forms.length > 1) jobs.push({ key: `${l.id}.fin`, text: ZWJ + l.ch });
}
if (wordsPath) for (const w of JSON.parse(readFileSync(wordsPath))) jobs.push({ key: `w.${w}`, text: w });

const font = readFileSync(fontPath).toString('base64');
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<canvas id="c"></canvas>');
const meta = await page.evaluate(async ({ font, jobs }) => {
  const bytes = Uint8Array.from(atob(font), (c) => c.charCodeAt(0));
  const face = new FontFace('Naskh', bytes);
  await face.load();
  document.fonts.add(face);
  const SIZE = 300;
  const c = document.getElementById('c');
  const ctx = c.getContext('2d');
  const out = {};
  for (const j of jobs) {
    ctx.font = `500 ${SIZE}px Naskh`;
    ctx.direction = 'rtl';
    const m = ctx.measureText(j.text);
    const w = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + 40;
    const h = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + 40;
    c.width = w; c.height = h;
    ctx.font = `500 ${SIZE}px Naskh`;
    ctx.direction = 'rtl';
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#000';
    const x = 20 + m.actualBoundingBoxLeft, y = 20 + m.actualBoundingBoxAscent;
    ctx.fillText(j.text, x, y);
    out[j.key] = { png: c.toDataURL('image/png'), w, h, baseline: y, size: SIZE };
  }
  return out;
}, { font, jobs });
for (const [k, v] of Object.entries(meta)) {
  writeFileSync(`${out}/${k}.png`, Buffer.from(v.png.split(',')[1], 'base64'));
  delete v.png;
}
writeFileSync(`${out}/masks.json`, JSON.stringify(meta, null, 1));
await browser.close();
console.log(Object.keys(meta).length, 'glyphs');
