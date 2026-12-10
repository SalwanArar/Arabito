// Home: marbled cover with a paper label for the current lesson, then the
// level path. Each unit is a paper swatch: plain while locked, combed while
// in progress, fully marbled once finished.
import { getCourse, getUnit, LEVELS } from '../data.js';
import * as store from '../store.js';
import { esc, icon, arHtml, trHtml } from '../util.js';
import { getAlphabet } from './alphabet.js';

const DONE = ['done-1', 'done-2', 'done-3'];

export async function render(el) {
  const course = await getCourse('A1');
  // Work out each unit's state, in order: a unit opens when the one before it is finished.
  const rows = [];
  let current = null;
  for (const [i, u] of course.units.entries()) {
    const unit = u.file ? await getUnit(u.id) : null;
    const total = unit ? unit.lessons.length : 0;
    const done = store.lessonsDone(u.id);
    const prevDone = i === 0 || rows[i - 1].state === 'done';
    let state = 'locked';
    if (unit && done >= total) state = 'done';
    else if (unit && prevDone) state = 'current';
    if (state === 'current' && !current) current = { meta: u, unit, done, total, index: i };
    rows.push({ u, state, done, total, i });
  }

  const due = store.dueCards().length;
  const days = store.streak();
  const hideTr = !store.settings().showTr;

  const unitsDone = rows.filter((r) => r.state === 'done').length;

  // Until the first alphabet module is seen, suggest starting there.
  let hint = '';
  if (!store.settings().abcHintOff) {
    const abc = await getAlphabet().catch(() => null);
    const first = abc?.modules.find((m) => m.letters.length);
    if (first && !first.letters.every((id) => store.letterSeen(id))) {
      hint = `<aside class="abc-hint" aria-label="Alfabeto">
        ${arHtml('أ ب')}
        <a href="#/alfabeto"><b>Prima di iniziare: impara a leggere e scrivere</b><span>L'alfabeto, lettera per lettera</span></a>
        <button class="icon-btn" type="button" data-hint-off aria-label="Nascondi questo suggerimento">${icon('close')}</button>
      </aside>`;
    }
  }

  el.innerHTML = `
    <div class="home">
    <header class="cover">
      <img src="assets/marble/header.svg" alt="" width="780" height="520" fetchpriority="high">
      <div class="cover-top">
        <div class="wordmark" translate="no">Arabito</div>
        <a class="icon-btn" href="#/profilo" aria-label="Profilo e impostazioni">${icon('user')}</a>
      </div>
      ${current ? label(current) : finishedLabel()}
    </header>

    <aside class="stats" aria-label="I tuoi numeri">
      <div class="stat">${icon('flame')}<div><b>${days} ${days === 1 ? 'giorno' : 'giorni'}</b><span>di fila</span></div></div>
      <a class="stat" href="#/carte">${icon('cards')}<div><b>${due} ${due === 1 ? 'carta' : 'carte'}</b><span>da ripassare</span></div></a>
      <div class="stat wide-only">${icon('path')}<div><b>${unitsDone} di ${rows.length}</b><span>unità completate</span></div></div>
      <a class="stat wide-only" href="#/ascolto">${icon('headphones')}<div><b>Pratica</b><span>ascolta e parla</span></div></a>
    </aside>

    <section class="path">
    ${hint}
    <div class="section-head">
      <h1>Il tuo percorso</h1>
      <div class="levels" role="group" aria-label="Livello">
        ${LEVELS.map((l, i) => {
          const open = i === 0 || store.levelPassed(LEVELS[i - 1]);
          return `<button type="button" data-level="${l}" aria-pressed="${i === 0}" ${open ? '' : `aria-disabled="true" title="Si sblocca con il test di livello ${LEVELS[i - 1]}"`}>${l}</button>`;
        }).join('')}
      </div>
    </div>
    <p class="note level-note" role="status"></p>

    <ol class="units ${hideTr ? 'hide-tr' : ''}">
      ${rows.map(unitRow).join('')}
    </ol>
    ${testRow(course.level, unitsDone === rows.length)}
    </section>
    </div>
  `;

  el.querySelector('[data-hint-off]')?.addEventListener('click', (e) => {
    store.setSetting('abcHintOff', true);
    e.currentTarget.closest('.abc-hint').remove();
  });

  el.querySelectorAll('[data-level]').forEach((b) => b.addEventListener('click', () => {
    const l = b.dataset.level;
    const note = el.querySelector('.level-note');
    if (l === 'A1') { note.textContent = ''; return; }
    const prev = LEVELS[LEVELS.indexOf(l) - 1];
    note.textContent = b.getAttribute('aria-disabled')
      ? `Il livello ${l} si sblocca quando superi il test di livello ${prev}.`
      : `Il livello ${l} è in preparazione. Le prime unità arrivano presto.`;
  }));
}

function testRow(level, open) {
  const res = store.testResult(level);
  const sub = res?.passed ? `Superato · miglior risultato ${res.best}%`
    : open ? `20 domande su tutte le unità · serve l'80%${res ? ` · finora ${res.best}%` : ''}`
      : 'Completa tutte le unità per sbloccarlo';
  const body = `
    <span class="swatch ${open || res ? 'trophy' : 'locked'}">${icon(open || res ? 'trophy' : 'lock')}</span>
    <span class="unit-text">
      <span class="unit-title">Test di livello ${esc(level)}</span><br>
      <span class="unit-sub">${esc(sub)}</span>
    </span>
    ${open ? `<span class="test-go">${res ? 'Riprova' : 'Inizia'} ${icon('arrow')}</span>` : ''}`;
  return open
    ? `<a class="test-row${res?.passed ? ' is-passed' : ''}" href="#/test/${esc(level.toLowerCase())}">${body}</a>`
    : `<div class="test-row is-locked">${body}</div>`;
}

function label({ meta, done, total }) {
  const pct = Math.round((done / total) * 100);
  return `
    <div class="label">
      <div class="label-inner">
        <div class="label-meta"><span>Livello A1 · Unità ${esc(meta.id.slice(-2).replace(/^0/, ''))}</span><span>Lezione ${done + 1} di ${total}</span></div>
        <div class="label-title"><span class="display">${esc(meta.title)}</span>${arHtml(meta.ar)}</div>
        <div class="meter" role="progressbar" aria-label="Unità completata" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
        <a class="btn block" href="#/lezione/${esc(meta.id)}/${done}">${done ? 'Continua la lezione' : 'Inizia la lezione'} ${icon('arrow')}</a>
      </div>
    </div>`;
}

function finishedLabel() {
  return `
    <div class="label"><div class="label-inner">
      <div class="label-title"><span class="display">Tutto fatto, per ora</span></div>
      <p class="note">Le prossime unità arrivano presto. Intanto ripassa le carte.</p>
      <a class="btn block" href="#/carte">Ripassa le carte ${icon('arrow')}</a>
    </div></div>`;
}

function unitRow({ u, state, done, total, i }) {
  const sw = state === 'done'
    ? `<span class="swatch"><img src="assets/marble/${DONE[i % DONE.length]}.svg" alt="" width="52" height="52"></span>`
    : state === 'current'
      ? `<span class="swatch"><img src="assets/marble/current.svg" alt="" width="52" height="52"></span>`
      : `<span class="swatch locked">${icon('lock')}</span>`;
  const status = state === 'done' ? 'Completata' : state === 'current' ? `${done} di ${total} lezioni` : 'Bloccata';
  const body = `
    ${sw}
    <span class="unit-text">
      <span class="unit-title">${esc(u.title)}</span><br>
      <span class="unit-sub">${trHtml(u.tr)} <span class="sr-only">· ${status}</span></span>
    </span>
    ${arHtml(u.ar)}`;
  if (state === 'locked') return `<li class="unit is-locked"><div aria-label="${esc(u.title)}, bloccata">${body}</div></li>`;
  const next = Math.min(done, total - 1);
  return `<li class="unit"><a href="#/lezione/${esc(u.id)}/${state === 'done' ? 0 : next}">${body}</a></li>`;
}
