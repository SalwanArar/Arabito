// Alfabeto: the letters and how to write them, outside the A1 to C1 levels.
// #/alfabeto shows the modules and a grid of every letter; each letter has
// its own sheet (#/alfabeto/lettera/<id>) with its forms, sound and words.
import { getUnit } from '../data.js';
import * as store from '../store.js';
import * as audio from '../audio.js';
import { letterForms } from '../exercises.js';
import { esc, icon, arHtml, trHtml } from '../util.js';

const DONE = ['done-1', 'done-2', 'done-3'];
const ZWJ = '‍';
// Letters that never join the letter after them.
const NON_JOINING = new Set([...'اأإآدذرزوؤةىء']);

let dataP = null;
export function getAlphabet() {
  if (!dataP) {
    dataP = fetch('data/alfabeto/letters.json').then((r) => {
      if (!r.ok) throw new Error(`letters.json: ${r.status}`);
      return r.json();
    }).then((d) => {
      d.byId = Object.fromEntries(d.letters.map((l) => [l.id, l]));
      d.moduleOf = {};
      for (const m of d.modules) for (const id of m.letters) d.moduleOf[id] = m;
      d.sequence = d.modules.flatMap((m) => m.letters); // learning order
      return d;
    }).catch((e) => { dataP = null; throw e; });
  }
  return dataP;
}

const FORM_LABELS = { 4: ['isolata', 'iniziale', 'centrale', 'finale'], 2: ['isolata', 'finale'], 1: ['isolata'] };

// ---------- Alfabeto home ----------
export async function render(el) {
  const abc = await getAlphabet();
  chars = Object.fromEntries(abc.letters.map((l) => [l.id, l.ch]));
  const seen = new Set(store.lettersSeen());
  const core = abc.order;
  const coreSeen = core.filter((id) => seen.has(id)).length;
  const next = abc.sequence.find((id) => !seen.has(id));
  const nextModule = next ? abc.moduleOf[next] : null;
  const pct = Math.round((coreSeen / core.length) * 100);
  const learning = abc.modules.filter((m) => m.letters.length);

  let currentMarked = false;
  const rows = learning.map((m, i) => {
    const n = m.letters.filter((id) => seen.has(id)).length;
    let state = n === m.letters.length ? 'done' : 'todo';
    if (state === 'todo' && !currentMarked) { state = 'current'; currentMarked = true; }
    return { m, n, state, i };
  });

  el.innerHTML = `
    <div class="home abc-home">
    <header class="cover abc-cover">
      <img src="assets/marble/header.svg" alt="" width="780" height="520">
      <div class="label">
        <div class="label-inner">
          <div class="label-meta"><span>${nextModule ? `Modulo ${learning.indexOf(nextModule) + 1} di ${learning.length}` : 'Tutti i moduli'}</span><span>${coreSeen} di ${core.length} lettere</span></div>
          <div class="label-title"><h1 class="display">Alfabeto</h1>${arHtml('أ ب ت')}</div>
          <div class="meter" role="progressbar" aria-label="Lettere viste" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
          ${next
            ? `<a class="btn block" href="#/alfabeto/lettera/${esc(next)}">${coreSeen || seen.size ? 'Continua' : 'Inizia'}: la lettera ${esc(abc.byId[next].name)} ${arHtml(abc.byId[next].ch, 'btn-ar')}</a>`
            : `<a class="btn block" href="#/">Vai al percorso A1 ${icon('arrow')}</a>`}
        </div>
      </div>
    </header>

    <aside class="abc-side" aria-labelledby="h-grid">
      <h2 id="h-grid" class="abc-h">Tutte le lettere</h2>
      <p class="note abc-legend"><span class="lt-key"></span> vista <span class="lt-key todo"></span> da scoprire</p>
      <ul class="abc-grid" role="list">
        ${core.map((id) => tile(abc.byId[id], seen.has(id), id === next)).join('')}
      </ul>
      <h2 class="abc-h">Segni speciali</h2>
      <ul class="abc-grid" role="list">
        ${abc.modules.at(-1).letters.map((id) => tile(abc.byId[id], seen.has(id), id === next)).join('')}
      </ul>
    </aside>

    <section class="path abc-path">
      <div class="section-head"><h2>I moduli</h2><span class="note">Consigliato prima di A1</span></div>
      <details class="panel abc-intro" ${seen.size ? '' : 'open'}>
        <summary>Come funziona la scrittura araba</summary>
        <ul>
          <li>Si scrive e si legge <b>da destra a sinistra</b>.</li>
          <li>Le lettere di una parola <b>si legano</b> tra loro, come nel corsivo. Per questo quasi ogni lettera ha <b>quattro forme</b>: da sola, all'inizio, in mezzo e alla fine.</li>
          <li>Sei lettere, <span class="ar" lang="ar" dir="rtl">ا د ذ ر ز و</span>, <b>non si legano</b> alla lettera che viene dopo.</li>
          <li>Si scrivono le consonanti e le vocali lunghe, <span class="ar" lang="ar" dir="rtl">ا و ي</span>. Le <b>vocali brevi</b> sono piccoli segni sopra o sotto la lettera, e di solito non si scrivono.</li>
        </ul>
      </details>
      <ol class="units abc-modules">
        ${rows.map(moduleRow).join('')}
      </ol>
    </section>
    </div>`;
}

function tile(l, seen, isNext) {
  const label = `${l.name}${seen ? '' : ', da scoprire'}`;
  return `<li><a class="lt${seen ? '' : ' todo'}${isNext ? ' now' : ''}" href="#/alfabeto/lettera/${esc(l.id)}" aria-label="${esc(label)}">${arHtml(l.ch)}</a></li>`;
}

function moduleRow({ m, n, state, i }) {
  const sw = state === 'done'
    ? `<span class="swatch"><img src="assets/marble/${DONE[i % DONE.length]}.svg" alt="" width="52" height="52"></span>`
    : state === 'current'
      ? `<span class="swatch"><img src="assets/marble/current.svg" alt="" width="52" height="52"></span>`
      : `<span class="swatch locked abc-num">${i + 1}</span>`;
  const first = m.letters.find((id) => !store.letterSeen(id)) || m.letters[0];
  return `
    <li class="unit"><a href="#/alfabeto/lettera/${esc(first)}">
      ${sw}
      <span class="unit-text">
        <span class="unit-title">${esc(m.title)}</span><br>
        <span class="unit-sub">${n} di ${m.letters.length} lettere · ${esc(m.sub)}</span>
      </span>
      <span class="abc-row-ar">${arHtml(m.letters.map((id) => letterChar(id)).join(' '))}</span>
    </a></li>`;
}

let chars = {};
const letterChar = (id) => chars[id] || '';

// ---------- Letter sheet ----------
export async function renderLetter(el, id) {
  const abc = await getAlphabet();
  chars = Object.fromEntries(abc.letters.map((l) => [l.id, l.ch]));
  const l = abc.byId[id];
  if (!l) { location.hash = '#/alfabeto'; return; }
  store.markLetterSeen(l.id);

  const forms = letterForms(l);
  const labels = FORM_LABELS[forms.length] || FORM_LABELS[4];
  const examples = (await Promise.all((l.examples || []).map(async (e) => {
    if (!e.unit) return { item: { id: `x-${l.id}`, ...e }, unitId: 'alfabeto' };
    const unit = await getUnit(e.unit).catch(() => null);
    const item = unit?.byId[e.id];
    return item ? { item, unitId: e.unit } : null;
  }))).filter(Boolean);
  const seq = abc.sequence;
  const at = seq.indexOf(l.id);
  const prev = at > 0 ? abc.byId[seq[at - 1]] : null;
  const next = at < seq.length - 1 ? abc.byId[seq[at + 1]] : null;
  const mod = abc.moduleOf[l.id];
  const hideTr = !store.settings().showTr;

  el.innerHTML = `
    <div class="abc-sheet ${hideTr ? 'hide-tr' : ''}">
      <div class="abc-sheet-top">
        <a class="icon-btn" href="#/alfabeto" aria-label="Torna all'alfabeto">${icon('back')}</a>
        <div>
          <p class="note">${esc(mod?.title || '')}</p>
          <h1 class="display">La lettera ${esc(l.name)}</h1>
        </div>
      </div>

      <div class="abc-sheet-body">
      <section class="card abc-hero" aria-label="La lettera">
        ${arHtml(l.ch, 'big')}
        <p class="abc-sound">${esc(l.sound)}</p>
        <div class="audio-row">
          <button class="btn" type="button" data-name>${icon('speaker')}Ascolta il nome</button>
        </div>
        <p class="note abc-voice" role="status"></p>
      </section>

      <div class="abc-info">
      ${forms.length > 1 ? `
      <section aria-labelledby="h-forms">
        <h2 id="h-forms" class="abc-h">${forms.length === 4 ? 'Le quattro forme' : 'Le due forme'}</h2>
        <ul class="abc-forms" role="list">
          ${forms.map((f, k) => `<li>${arHtml(f)}<small>${labels[k]}</small></li>`).join('')}
        </ul>
        ${l.joins ? '' : '<p class="note">Non si lega alla lettera che viene dopo: la parola continua staccata.</p>'}
      </section>` : ''}

      ${l.syr ? `
      <section class="abc-syr" aria-labelledby="h-syr">
        <h2 id="h-syr" class="abc-h">Il suono siriano</h2>
        <p>${arText(l.syr)}</p>
      </section>` : ''}
      ${l.tip ? `<p class="abc-tip"><b>Come si dice.</b> ${esc(l.tip)}</p>` : ''}
      ${l.note ? `<p class="abc-tip">${arText(l.note)}</p>` : ''}

      ${examples.length ? `
      <section aria-labelledby="h-words">
        <h2 id="h-words" class="abc-h">Parole con ${arHtml(l.ch)}</h2>
        <ul class="abc-words" role="list">
          ${examples.map(({ item }, k) => `
            <li class="abc-word">
              <button class="round" type="button" data-ex="${k}" aria-label="Ascolta ${esc(item.it)}">${icon('speaker')}</button>
              <span class="abc-word-it"><b>${esc(item.it)}</b>${trHtml(item.tr)}</span>
              <span class="ar abc-word-ar" lang="ar" dir="rtl" translate="no">${highlight(item.ar, [l.ch, ...(l.alt || [])])}</span>
            </li>`).join('')}
        </ul>
      </section>` : ''}
      </div>
      </div>

      <nav class="abc-pager" aria-label="Altre lettere">
        ${prev ? `<a class="btn ghost" href="#/alfabeto/lettera/${esc(prev.id)}" aria-label="Lettera precedente: ${esc(prev.name)}">${icon('back')} ${arHtml(prev.ch, 'btn-ar')}</a>` : '<span></span>'}
        ${next ? `<a class="btn" href="#/alfabeto/lettera/${esc(next.id)}" aria-label="Lettera successiva: ${esc(next.name)}">${arHtml(next.ch, 'btn-ar')} ${icon('arrow')}</a>` : `<a class="btn" href="#/alfabeto">Fine ${icon('arrow')}</a>`}
      </nav>
    </div>`;

  const voice = el.querySelector('.abc-voice');
  const said = (how) => { voice.textContent = how === 'device' ? 'Voce del dispositivo (arabo standard): la registrazione arriverà presto.' : ''; };
  el.querySelector('[data-name]').addEventListener('click', () => audio.play('alfabeto', { id: l.id, ar: l.nameAr }).then(said).catch(() => {}));
  el.querySelectorAll('[data-ex]').forEach((b) => b.addEventListener('click', () => {
    const { item, unitId } = examples[Number(b.dataset.ex)];
    audio.play(unitId, item).then(said).catch(() => {});
  }));
}

// Wrap Arabic runs inside Italian text so they render right to left.
function arText(s) {
  return esc(s).replace(/[؀-ۿ‍]+(?:\s+[؀-ۿ‍]+)*/g, (m) => `<span class="ar" lang="ar" dir="rtl">${m}</span>`);
}

// Colour the first occurrence of the letter in a word. Zero-width joiners on
// both sides of the <mark> keep the letters joined in every browser.
function highlight(word, chs) {
  const w = word.replace(/[؟?]/g, '');
  for (const ch of chs) {
    const i = w.indexOf(ch);
    if (i < 0) continue;
    const before = w.slice(0, i), after = w.slice(i + ch.length);
    const prevJoins = before && !NON_JOINING.has(stripMarks(before).at(-1)) && /[؀-ۿ]/.test(stripMarks(before).at(-1) || '');
    const selfJoins = !NON_JOINING.has(ch.at(-1)) && after.trim() !== '';
    return esc(before) + (prevJoins ? ZWJ : '')
      + `<mark>${prevJoins ? ZWJ : ''}${esc(ch)}${selfJoins ? ZWJ : ''}</mark>`
      + (selfJoins ? ZWJ : '') + esc(after);
  }
  return esc(w);
}
const stripMarks = (s) => s.replace(/[ً-ْٰ]/g, '');
