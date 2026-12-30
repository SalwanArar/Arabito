// Home: marbled cover with a paper label for the current lesson, then the
// level path. Each unit is a paper swatch: plain while locked, combed while
// in progress, fully marbled once finished.
import { getCourse, getUnit, LEVELS } from '../data.js';
import * as store from '../store.js';
import { esc, icon, arHtml, trHtml } from '../util.js';
import { t, langSwitch, wireLangSwitch } from '../i18n.js';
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
  if (!store.guideSeen()) {
    // Learners who started before the guide existed; new ones see it first.
    hint = `<aside class="abc-hint" aria-label="${t('Come si usa Arabito')}">
      ${icon('help')}
      <a href="#/guida"><b>${t('Come si usa Arabito')}</b><span>${t('Una breve guida da provare')}</span></a>
      <button class="icon-btn" type="button" data-guide-off aria-label="${t('Nascondi questo suggerimento')}">${icon('close')}</button>
    </aside>`;
  } else if (!store.settings().abcHintOff) {
    const abc = await getAlphabet().catch(() => null);
    const first = abc?.modules.find((m) => m.letters.length);
    if (first && !first.letters.every((id) => store.letterSeen(id))) {
      hint = `<aside class="abc-hint" aria-label="${t('Alfabeto')}">
        ${arHtml('أ ب')}
        <a href="#/alfabeto"><b>${t('Prima di iniziare: impara a leggere e scrivere')}</b><span>${t('L\'alfabeto, lettera per lettera')}</span></a>
        <button class="icon-btn" type="button" data-hint-off aria-label="${t('Nascondi questo suggerimento')}">${icon('close')}</button>
      </aside>`;
    }
  }

  el.innerHTML = `
    <div class="home">
    <header class="cover">
      <img src="assets/marble/header.svg" alt="" width="780" height="520" fetchpriority="high">
      <div class="cover-top">
        <div class="wordmark" translate="no">Arabito</div>
        <div class="cover-tools">${langSwitch(true)}
        <a class="icon-btn" href="#/profilo" aria-label="${t('Profilo e impostazioni')}">${icon('user')}</a></div>
      </div>
      ${current ? label(current) : finishedLabel()}
    </header>

    <aside class="stats" aria-label="${t('I tuoi numeri')}">
      <div class="stat">${icon('flame')}<div><b>${days} ${days === 1 ? t('giorno') : t('giorni')}</b><span>${t('di fila')}</span></div></div>
      <a class="stat" href="#/carte">${icon('cards')}<div><b>${due} ${due === 1 ? t('carta') : t('carte')}</b><span>${t('da ripassare')}</span></div></a>
      <div class="stat wide-only">${icon('path')}<div><b>${t('{n} di {total}', { n: unitsDone, total: rows.length })}</b><span>${t('unità completate')}</span></div></div>
      <a class="stat wide-only" href="#/ascolto">${icon('headphones')}<div><b>${t('Pratica')}</b><span>${t('ascolta e parla')}</span></div></a>
    </aside>

    <section class="path">
    ${hint}
    <div class="section-head">
      <h1>${t('Il tuo percorso')}</h1>
      <div class="levels" role="group" aria-label="${t('Livello')}">
        ${LEVELS.map((l, i) => {
          const open = i === 0 || store.levelPassed(LEVELS[i - 1]);
          return `<button type="button" data-level="${l}" aria-pressed="${i === 0}" ${open ? '' : `aria-disabled="true" title="${t('Si sblocca con il test di livello {level}', { level: LEVELS[i - 1] })}"`}>${l}</button>`;
        }).join('')}
      </div>
    </div>
    <p class="note level-note" role="status"></p>

    <ol class="units ${hideTr ? 'hide-tr' : ''}">
      ${rows.map(unitRow).join('')}
    </ol>
    ${testRow(course.level, unitsDone === rows.length)}
    <p class="guide-link"><a href="#/guida">${icon('help')}${t('Come si usa Arabito')}</a></p>
    </section>
    </div>
  `;

  wireLangSwitch(el);

  el.querySelector('[data-guide-off]')?.addEventListener('click', (e) => {
    store.markGuideSeen();
    e.currentTarget.closest('.abc-hint').remove();
  });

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
      ? t('Il livello {level} si sblocca quando superi il test di livello {prev}.', { level: l, prev })
      : t('Il livello {level} è in preparazione. Le prime unità arrivano presto.', { level: l });
  }));
}

function testRow(level, open) {
  const res = store.testResult(level);
  const sub = res?.passed ? t('Superato · miglior risultato {pct}%', { pct: res.best })
    : open ? t('20 domande su tutte le unità · serve l\'80%') + (res ? t(' · finora {pct}%', { pct: res.best }) : '')
      : t('Completa tutte le unità per sbloccarlo');
  const body = `
    <span class="swatch ${open || res ? 'trophy' : 'locked'}">${icon(open || res ? 'trophy' : 'lock')}</span>
    <span class="unit-text">
      <span class="unit-title">${t('Test di livello {level}', { level: esc(level) })}</span><br>
      <span class="unit-sub">${esc(sub)}</span>
    </span>
    ${open ? `<span class="test-go">${res ? t('Riprova') : t('Inizia')} ${icon('arrow')}</span>` : ''}`;
  return open
    ? `<a class="test-row${res?.passed ? ' is-passed' : ''}" href="#/test/${esc(level.toLowerCase())}">${body}</a>`
    : `<div class="test-row is-locked">${body}</div>`;
}

function label({ meta, done, total }) {
  const pct = Math.round((done / total) * 100);
  return `
    <div class="label">
      <div class="label-inner">
        <div class="label-meta"><span>${t('Livello {level} · Unità {n}', { level: 'A1', n: esc(meta.id.slice(-2).replace(/^0/, '')) })}</span><span>${t('Lezione {n} di {total}', { n: done + 1, total })}</span></div>
        <div class="label-title"><span class="display">${esc(meta.title)}</span>${arHtml(meta.ar)}</div>
        <div class="meter" role="progressbar" aria-label="${t('Unità completata')}" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
        <a class="btn block" href="#/lezione/${esc(meta.id)}/${done}">${done ? t('Continua la lezione') : t('Inizia la lezione')} ${icon('arrow')}</a>
      </div>
    </div>`;
}

function finishedLabel() {
  return `
    <div class="label"><div class="label-inner">
      <div class="label-title"><span class="display">${t('Tutto fatto, per ora')}</span></div>
      <p class="note">${t('Le prossime unità arrivano presto. Intanto ripassa le carte.')}</p>
      <a class="btn block" href="#/carte">${t('Ripassa le carte')} ${icon('arrow')}</a>
    </div></div>`;
}

function unitRow({ u, state, done, total, i }) {
  const sw = state === 'done'
    ? `<span class="swatch"><img src="assets/marble/${DONE[i % DONE.length]}.svg" alt="" width="52" height="52"></span>`
    : state === 'current'
      ? `<span class="swatch"><img src="assets/marble/current.svg" alt="" width="52" height="52"></span>`
      : `<span class="swatch locked">${icon('lock')}</span>`;
  const status = state === 'done' ? t('Completata') : state === 'current' ? t('{n} di {total} lezioni', { n: done, total }) : t('Bloccata');
  const body = `
    ${sw}
    <span class="unit-text">
      <span class="unit-title">${esc(u.title)}</span><br>
      <span class="unit-sub">${trHtml(u.tr)} <span class="sr-only">· ${status}</span></span>
    </span>
    ${arHtml(u.ar)}`;
  if (state === 'locked') return `<li class="unit is-locked"><div aria-label="${esc(u.title)}, ${t('bloccata')}">${body}</div></li>`;
  const next = Math.min(done, total - 1);
  return `<li class="unit"><a href="#/lezione/${esc(u.id)}/${state === 'done' ? 0 : next}">${body}</a></li>`;
}
