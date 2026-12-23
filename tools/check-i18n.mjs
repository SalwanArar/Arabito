// Checks that every text has its Dutch translation. Run: node tools/check-i18n.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(join(root, p), 'utf8');
const problems = [];

// nl.js has no imports, so it can be loaded as a data: module in any Node.
const nl = (await import(`data:text/javascript,${encodeURIComponent(read('js/lang/nl.js'))}`)).default;

// ---- Interface texts: t('…') in the code, data-t in index.html ----
const used = new Set();
const files = readdirSync(join(root, 'js'), { recursive: true }).map(String).filter((f) => f.endsWith('.js') && !f.includes('lang'));
for (const f of files) {
  for (const m of read(join('js', f)).matchAll(/\bt\((?:'((?:[^'\\]|\\.)*)'|"([^"]*)")/g)) used.add((m[1] ?? m[2]).replaceAll("\\'", "'"));
}
const html = read('index.html');
for (const re of [/data-t>(.*?)<\/(?:a|p|span)>/g, /aria-label="([^"]*)" data-t-label/g, /<title>(.*?)<\/title>/g, /name="description" content="(.*?)"/g]) {
  for (const m of html.matchAll(re)) used.add(m[1]);
}
const slots = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
for (const k of used) {
  if (!nl[k]) problems.push(`nl.js: missing «${k}»`);
  else if (slots(k) !== slots(nl[k])) problems.push(`nl.js: different {values} in «${k}»`);
}
for (const k of Object.keys(nl)) if (!used.has(k)) problems.push(`nl.js: unused «${k}»`);

// ---- Lesson data ----
// Titles made only of Arabic letters, and sounds or keys that are only the
// transcription (b, sh, 7), are the same in both languages.
const TEXT = ['title', 'sub', 'intro', 'note', 'syr', 'tip', 'where', 'sound', 'key'];
const same = (k, v) => (k === 'title' && !/[a-z]/i.test(v)) || (['sound', 'key'].includes(k) && (v.length <= 2 || ['2 (q)', '2 (hamza)'].includes(v)));
function walk(node, where) {
  if (Array.isArray(node)) { node.forEach((x, i) => walk(x, `${where}[${x?.id ?? i}]`)); return; }
  if (!node || typeof node !== 'object') return;
  if (node.it && !node.nl) problems.push(`${where}: no nl for «${node.it}»`);
  for (const k of TEXT) if (typeof node[k] === 'string' && !node[`${k}_nl`] && !same(k, node[k])) problems.push(`${where}: no ${k}_nl for «${node[k]}»`);
  for (const [k, v] of Object.entries(node)) if (typeof v === 'object') walk(v, `${where}.${k}`);
}
for (const level of readdirSync(join(root, 'data')).filter((d) => /^[abc][12]$/.test(d))) {
  for (const f of readdirSync(join(root, 'data', level))) {
    const data = JSON.parse(read(join('data', level, f)));
    walk(data, `${level}/${f}`);
    for (const lang of ['it', 'nl']) {
      const seen = new Map();
      for (const it of data.items || []) {
        if (seen.has(it[lang])) problems.push(`${level}/${f}: ${seen.get(it[lang])} and ${it.id} both mean «${it[lang]}» (${lang})`);
        seen.set(it[lang], it.id);
      }
    }
  }
}
walk(JSON.parse(read('data/alfabeto/letters.json')), 'letters.json');

if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`Dutch is complete: ${used.size} interface texts and all lesson data.`);
