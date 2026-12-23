// Interface language. The Italian text is the key: t('Avanti') gives the
// text itself in Italian and the entry of js/lang/<lang>.js in the others.
// Lesson data carries its translations next to the Italian (see localize).
// The language is fixed while the page runs; switching reloads it.
import * as store from './store.js';
import nl from './lang/nl.js';

export const LANGS = { it: 'Italiano', nl: 'Nederlands' };
const DICT = { nl };

export const lang = LANGS[store.settings().lang] ? store.settings().lang : 'it';

// t('{n} di {total}', { n: 1, total: 4 }). Values are inserted as they are.
export function t(key, vars = {}) {
  const text = DICT[lang]?.[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}

// For long explanations, written in each language side by side.
export const pick = (texts) => (lang in texts ? texts[lang] : texts.it);

// Replaces the Italian texts of a data file with the learner's language, in
// place: `nl` over `it` (the meaning of a word), `title_nl` over `title`...
// After this, `item.it` holds the meaning in the learner's language.
export function localize(node) {
  if (lang === 'it' || !node || typeof node !== 'object') return node;
  if (Array.isArray(node)) { node.forEach(localize); return node; }
  const suffix = `_${lang}`;
  for (const [k, v] of Object.entries(node)) {
    if (k === lang) node.it = v;
    else if (k.endsWith(suffix)) node[k.slice(0, -suffix.length)] = v;
    else localize(v);
  }
  return node;
}

export function setLang(code) {
  if (!LANGS[code] || code === lang) return;
  store.setSetting('lang', code);
  location.reload();
}

// Buttons to change language, used on the home cover and in the profile.
export const langSwitch = (short = false) => `
  <div class="seg lang-switch" role="group" aria-label="${t('Lingua')}">
    ${Object.entries(LANGS).map(([code, name]) => `<button type="button" data-lang="${code}" lang="${code}" aria-pressed="${code === lang}"${short ? ` aria-label="${name}"` : ''}>${short ? code.toUpperCase() : name}</button>`).join('')}
  </div>`;

export const wireLangSwitch = (root) => root.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
