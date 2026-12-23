// Small helpers shared by every view.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export const icon = (name, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

export const shuffle = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export const sample = (arr, n, exclude = []) => shuffle(arr.filter((x) => !exclude.includes(x))).slice(0, n);

// Local calendar date as YYYY-MM-DD (never toISOString, which is UTC).
export const today = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 86400000);

// Vowel marks (harakat). The data is fully vowelled; the learner can hide them.
const HARAKAT = /[\u064B-\u0652\u0670]/g;
export const plain = (s) => String(s ?? '').replace(HARAKAT, '');
let showVowels = true;
export const setShowVowels = (on) => { showVowels = on !== false; };
export const arText = (s) => (showVowels ? String(s ?? '') : plain(s));

export const arHtml = (text, cls = '') => `<span class="ar ${cls}" lang="ar" dir="rtl" translate="no">${esc(arText(text))}</span>`;
export const trHtml = (text, cls = '') => `<span class="tr ${cls}" lang="ar-Latn" translate="no">${esc(text)}</span>`;

// Pick n distractors whose meaning doesn't start like the answer's
// or like each other's ("Ciao, salve" vs "Ciao (risposta)" would be unfair).
// Dutch meanings often open with an article, «ik» or «mijn»: compare the word after it.
const OPENERS = new Set(['de', 'het', 'een', 'ik', 'mijn']);
const head = (it) => {
  const words = String(it).toLowerCase().replace(/[^\p{L}\s]/gu, ' ').trim().split(/\s+/);
  return words.length > 1 && OPENERS.has(words[0]) ? words[1] : words[0];
};
export function distractors(pool, item, n) {
  const seen = new Set([head(item.it)]);
  const out = [];
  for (const x of shuffle(pool)) {
    if (x === item || x.id === item.id) continue;
    const h = head(x.it);
    if (seen.has(h)) continue;
    seen.add(h); out.push(x);
    if (out.length === n) return out;
  }
  // Small pools: fill with anything left rather than show too few options.
  for (const x of shuffle(pool)) {
    if (out.length === n) break;
    if (x !== item && x.id !== item.id && !out.includes(x)) out.push(x);
  }
  return out;
}
