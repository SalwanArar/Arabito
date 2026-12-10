// Alfabeto: the letters and how to write them, outside the A1 to C1 levels.
// #/alfabeto shows the modules and a grid of every letter; each letter has
// its own sheet (#/alfabeto/lettera/<id>) with its forms, sound and words.
import { getUnit } from '../data.js';
import * as store from '../store.js';
import * as audio from '../audio.js';
import { letterForms } from '../exercises.js';
import { esc, icon, arHtml, trHtml } from '../util.js';
import { createPad, letterGlyph, FORM_KEYS, FORM_NAMES } from '../trace.js';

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

// ---------- Module state ----------
// A module is finished when its quiz is passed (module 0, the introduction,
// when its lesson is done). Modules without lessons yet are reference only.
export function moduleState(m) {
  const total = (m.lessons || []).length;
  const done = Math.min(store.abcLessonsDone(m.id), total);
  const hasQuiz = total > 0 && m.letters.length > 0;
  const finished = total > 0 && done >= total && (!hasQuiz || store.abcQuiz(m.id)?.passed);
  return { total, done, hasQuiz, finished, quizOpen: hasQuiz && done >= total };
}

// Where "Continua" goes: the first unfinished module's next lesson or its quiz.
function nextStep(abc) {
  for (const m of abc.modules) {
    const st = moduleState(m);
    if (!st.total || st.finished) continue;
    if (st.done < st.total) return { m, href: `#/alfabeto/lezione/${m.id}/${st.done}`, label: `${st.done ? 'Continua' : 'Inizia'}: ${lessonTitle(m.lessons[st.done])}` };
    return { m, href: `#/alfabeto/quiz/${m.id}`, label: `Quiz: ${m.title}` };
  }
  if (!store.abcQuiz('test')?.passed) return { m: null, href: '#/alfabeto/test', label: "Il test dell'alfabeto" };
  return null;
}
const allModulesDone = (abc) => abc.modules.every((m) => !m.lessons?.length || moduleState(m).finished);

function testRow(abc) {
  const open = allModulesDone(abc);
  const res = store.abcQuiz('test');
  const sub = res?.passed ? `Superato · miglior risultato ${res.best}%`
    : open ? `20 domande, scrittura compresa · serve l'80%${res ? ` · finora ${res.best}%` : ''}`
      : 'Si apre quando finisci tutti i moduli';
  const body = `
    <span class="swatch ${open || res ? 'trophy' : 'locked'}">${icon(open || res ? 'trophy' : 'lock')}</span>
    <span class="unit-text"><span class="unit-title">Test dell'alfabeto</span><br><span class="unit-sub">${esc(sub)}</span></span>
    ${open ? `<span class="test-go">${res ? 'Riprova' : 'Inizia'} ${icon('arrow')}</span>` : ''}`;
  return open
    ? `<a class="test-row abc-test-row${res?.passed ? ' is-passed' : ''}" href="#/alfabeto/test">${body}</a>`
    : `<div class="test-row abc-test-row is-locked">${body}</div>`;
}

// ---------- Alfabeto home ----------
export async function render(el) {
  const abc = await getAlphabet();
  chars = Object.fromEntries(abc.letters.map((l) => [l.id, l.ch]));
  const seen = new Set(store.lettersSeen());
  const core = abc.order;
  const coreSeen = core.filter((id) => seen.has(id)).length;
  const nextLetter = abc.sequence.find((id) => !seen.has(id));
  const go = nextStep(abc);
  const pct = Math.round((coreSeen / core.length) * 100);

  let currentMarked = false;
  const rows = abc.modules.map((m, i) => {
    const st = moduleState(m);
    let state = st.finished ? 'done' : 'todo';
    if (state === 'todo' && st.total && !currentMarked) { state = 'current'; currentMarked = true; }
    return { m, st, state, i };
  });

  el.innerHTML = `
    <div class="home abc-home">
    <header class="cover abc-cover">
      <img src="assets/marble/header.svg" alt="" width="780" height="520">
      <div class="label">
        <div class="label-inner">
          <div class="label-meta"><span>${go?.m ? `Modulo ${abc.modules.indexOf(go.m)} · ${esc(go.m.title)}` : store.abcQuiz('test')?.passed ? 'Alfabeto completato' : 'Tutti i moduli'}</span><span>${coreSeen} di ${core.length} lettere</span></div>
          <div class="label-title"><h1 class="display">Alfabeto</h1>${arHtml('أ ب ت')}</div>
          <div class="meter" role="progressbar" aria-label="Lettere imparate" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
          ${go
            ? `<a class="btn block" href="${go.href}">${esc(go.label)} ${icon('arrow')}</a>`
            : nextLetter
              ? `<a class="btn block" href="#/alfabeto/lettera/${esc(nextLetter)}">Scopri la lettera ${esc(abc.byId[nextLetter].name)} ${arHtml(abc.byId[nextLetter].ch, 'btn-ar')}</a>`
              : `<a class="btn block" href="#/">Vai al percorso A1 ${icon('arrow')}</a>`}
        </div>
      </div>
    </header>

    <aside class="abc-side" aria-labelledby="h-grid">
      <h2 id="h-grid" class="abc-h">Tutte le lettere</h2>
      <p class="note abc-legend"><span class="lt-key"></span> vista <span class="lt-key todo"></span> da scoprire</p>
      <ul class="abc-grid" role="list">
        ${core.map((id) => tile(abc.byId[id], seen.has(id), id === nextLetter)).join('')}
      </ul>
      <h2 class="abc-h">Segni speciali</h2>
      <ul class="abc-grid" role="list">
        ${abc.modules.find((m) => m.id === 'm8').letters.map((id) => tile(abc.byId[id], seen.has(id), false)).join('')}
      </ul>
    </aside>

    <section class="path abc-path">
      <div class="section-head"><h2>I moduli</h2><span class="note">Consigliato prima di A1</span></div>
      <ol class="units abc-modules">
        ${rows.map(moduleRow).join('')}
      </ol>
      ${testRow(abc)}
    </section>
    </div>`;
}

function tile(l, seen, isNext) {
  const label = `${l.name}${seen ? '' : ', da scoprire'}`;
  return `<li><a class="lt${seen ? '' : ' todo'}${isNext ? ' now' : ''}" href="#/alfabeto/lettera/${esc(l.id)}" aria-label="${esc(label)}">${arHtml(l.ch)}</a></li>`;
}

function swatchHtml(state, i) {
  return state === 'done'
    ? `<span class="swatch"><img src="assets/marble/${DONE[i % DONE.length]}.svg" alt="" width="52" height="52"></span>`
    : state === 'current'
      ? `<span class="swatch"><img src="assets/marble/current.svg" alt="" width="52" height="52"></span>`
      : `<span class="swatch locked abc-num">${i}</span>`;
}

function moduleRow({ m, st, state, i }) {
  const sub = !st.total ? `Schede delle lettere · le lezioni arrivano presto`
    : st.finished ? `Completato · ${esc(m.sub)}`
      : st.quizOpen ? 'Manca solo il quiz'
        : `${st.done} di ${st.total} ${st.total === 1 ? 'lezione' : 'lezioni'} · ${esc(m.sub)}`;
  const href = st.total ? `#/alfabeto/modulo/${esc(m.id)}` : `#/alfabeto/lettera/${esc(m.letters[0])}`;
  return `
    <li class="unit"><a href="${href}">
      ${swatchHtml(state, i)}
      <span class="unit-text">
        <span class="unit-title">${esc(m.title)}</span><br>
        <span class="unit-sub">${sub}</span>
      </span>
      ${m.letters.length ? `<span class="abc-row-ar">${arHtml(m.letters.map((id) => letterChar(id)).join(' '))}</span>` : ''}
    </a></li>`;
}

// ---------- Module page ----------
export async function renderModule(el, moduleId) {
  const abc = await getAlphabet();
  const m = abc.modules.find((x) => x.id === moduleId);
  if (!m || !m.lessons) { location.hash = '#/alfabeto'; return; }
  const st = moduleState(m);
  const quiz = store.abcQuiz(m.id);
  const i = abc.modules.indexOf(m);

  el.innerHTML = `
    <div class="abc-sheet">
      <div class="abc-sheet-top">
        <a class="icon-btn" href="#/alfabeto" aria-label="Torna all'alfabeto">${icon('back')}</a>
        <div><p class="note">Modulo ${i}</p><h1 class="display">${esc(m.title)}</h1></div>
      </div>
      <div class="abc-module">
        ${m.letters.length ? `
        <section aria-labelledby="h-ml">
          <h2 id="h-ml" class="abc-h">Le lettere</h2>
          <ul class="abc-grid abc-grid-module" role="list">${m.letters.map((id) => tile(abc.byId[id], store.letterSeen(id), false)).join('')}</ul>
        </section>` : ''}
        <section aria-labelledby="h-ls">
          <h2 id="h-ls" class="abc-h">Le lezioni</h2>
          <ol class="units abc-lessons">
            ${m.lessons.map((les, k) => {
              const state = k < st.done ? 'done' : k === st.done ? 'current' : 'todo';
              return `<li class="unit"><a href="#/alfabeto/lezione/${esc(m.id)}/${k}">
                ${swatchHtml(state, k + 1)}
                <span class="unit-text"><span class="unit-title">${esc(lessonTitle(les))}</span><br>
                <span class="unit-sub">${state === 'done' ? 'Fatta · rifalla quando vuoi' : state === 'current' ? 'Tocca a te' : 'Da fare'}</span></span>
                ${les.letters ? `<span class="abc-row-ar">${arHtml(les.letters.map((id) => abc.byId[id].ch).join(' '))}</span>` : ''}
              </a></li>`;
            }).join('')}
          </ol>
          ${st.hasQuiz ? (st.quizOpen
            ? `<a class="test-row${quiz?.passed ? ' is-passed' : ''}" href="#/alfabeto/quiz/${esc(m.id)}">
                <span class="swatch trophy">${icon('trophy')}</span>
                <span class="unit-text"><span class="unit-title">Quiz del modulo</span><br>
                <span class="unit-sub">${quiz?.passed ? `Superato · miglior risultato ${quiz.best}%` : `8 domande · ne servono 6 giuste${quiz ? ` · finora ${quiz.best}%` : ''}`}</span></span>
                <span class="test-go">${quiz ? 'Riprova' : 'Inizia'} ${icon('arrow')}</span></a>`
            : `<div class="test-row is-locked"><span class="swatch locked">${icon('lock')}</span>
                <span class="unit-text"><span class="unit-title">Quiz del modulo</span><br><span class="unit-sub">Si apre quando finisci le lezioni</span></span></div>`) : ''}
        </section>
      </div>
    </div>`;
}

const lessonTitle = (les) => (les.letters ? (les.letters.length === 1 ? 'Nuova lettera' : 'Nuove lettere') : les.title);

// ---------- Lesson and quiz ----------
export async function renderLesson(el, moduleId, li) {
  const abc = await getAlphabet();
  const m = abc.modules.find((x) => x.id === moduleId);
  const n = Number(li) || 0;
  if (!m?.lessons?.[n]) { location.hash = '#/alfabeto'; return; }
  const { buildAbcLesson } = await import('../abc-lessons.js');
  const { run } = await import('./lesson.js');
  const { steps } = await import('./abc-steps.js');
  const les = m.lessons[n];
  run(el, {
    queue: await buildAbcLesson(abc, moduleId, n),
    kicker: `Alfabeto · ${lessonTitle(les)}`,
    closeHref: `#/alfabeto/modulo/${m.id}`,
    custom: steps,
    finish: () => lessonDone(el, abc, m, n),
  });
}

export async function renderQuiz(el, moduleId) {
  const abc = await getAlphabet();
  const m = abc.modules.find((x) => x.id === moduleId);
  if (!m?.lessons?.length || !m.letters.length) { location.hash = '#/alfabeto'; return; }
  const { buildAbcQuiz } = await import('../abc-lessons.js');
  const { run } = await import('./lesson.js');
  const { steps } = await import('./abc-steps.js');
  run(el, {
    queue: await buildAbcQuiz(abc, moduleId),
    test: true,
    kicker: `Quiz · ${m.title}`,
    closeHref: `#/alfabeto/modulo/${m.id}`,
    custom: steps,
    finish: ({ right, asked }) => quizDone(el, abc, m, right, asked),
  });
}

const QUIZ_PASS = 0.75;
const TEST_PASS = 0.8;

export async function renderAbcTest(el) {
  const abc = await getAlphabet();
  if (!allModulesDone(abc)) { location.hash = '#/alfabeto'; return; }
  const { buildAbcTest } = await import('../abc-lessons.js');
  const { run } = await import('./lesson.js');
  const { steps } = await import('./abc-steps.js');
  run(el, {
    queue: await buildAbcTest(abc),
    test: true,
    kicker: "Test dell'alfabeto",
    closeHref: '#/alfabeto',
    custom: steps,
    finish: ({ right, asked }) => {
      const pct = asked ? Math.round((right / asked) * 100) : 0;
      const passed = asked > 0 && right / asked >= TEST_PASS;
      store.recordAbcQuiz('test', pct, passed);
      el.innerHTML = `
        <div class="done-screen">
          <div class="done-swatch"><img src="assets/marble/${passed ? 'done-3' : 'current'}.svg" alt=""></div>
          <h1 class="prompt">${passed ? 'Sai leggere e scrivere in arabo!' : 'Ci sei quasi'}</h1>
          <p class="display test-score">${right} su ${asked}</p>
          <p class="note" style="font-size:var(--text-md);max-width:34ch">${passed
            ? "Hai superato il test dell'alfabeto. Adesso le parole dell'A1 ti aspettano."
            : `Servono almeno ${Math.ceil(asked * TEST_PASS)} risposte giuste. Ripassa le carte e riprova quando vuoi.`}</p>
          <div style="display:grid;gap:10px;width:100%;max-width:320px">
            ${passed ? `<a class="btn block" href="#/">Vai al percorso A1 ${icon('arrow')}</a>` : `<a class="btn block" href="#/alfabeto/test">Riprova ${icon('arrow')}</a>`}
            <a class="btn ghost block" href="#/alfabeto">Torna all'alfabeto</a>
          </div>
        </div>`;
      el.querySelector('.btn')?.focus();
    },
  });
}

function lessonDone(el, abc, m, n) {
  const les = m.lessons[n];
  const letters = les.letters || [];
  store.completeAbcLesson(m.id, n, letters);
  if (letters.length) store.addCards(letters.map((id) => `${ABC_CARD}${id}`));
  const st = moduleState(m);
  const more = n + 1 < m.lessons.length;
  el.innerHTML = `
    <div class="done-screen">
      <div class="done-swatch"><img src="assets/marble/${st.finished ? 'done-1' : 'current'}.svg" alt=""></div>
      <h1 class="prompt">${st.finished ? 'Modulo completato!' : 'Lezione completata!'}</h1>
      <p class="note" style="font-size:var(--text-md)">${letters.length
        ? `${letters.length === 1 ? 'Una lettera nuova' : `${letters.length} lettere nuove`}: ${letters.map((id) => `<span class="ar" lang="ar" dir="rtl">${esc(abc.byId[id].ch)}</span>`).join(' ')}. Le trovi anche nelle carte.`
        : 'Un passo in più verso la lettura.'}</p>
      <div style="display:grid;gap:10px;width:100%;max-width:320px">
        ${more ? `<a class="btn block" href="#/alfabeto/lezione/${esc(m.id)}/${n + 1}">Lezione successiva ${icon('arrow')}</a>`
          : st.quizOpen && !st.finished ? `<a class="btn block" href="#/alfabeto/quiz/${esc(m.id)}">Fai il quiz del modulo ${icon('arrow')}</a>` : ''}
        <a class="btn ${more || (st.quizOpen && !st.finished) ? 'ghost' : ''} block" href="#/alfabeto">Torna all'alfabeto</a>
      </div>
    </div>`;
  el.querySelector('.btn')?.focus();
}

function quizDone(el, abc, m, right, asked) {
  const pct = asked ? Math.round((right / asked) * 100) : 0;
  const passed = asked > 0 && right / asked >= QUIZ_PASS;
  store.recordAbcQuiz(m.id, pct, passed);
  const i = abc.modules.indexOf(m);
  const nextM = abc.modules[i + 1];
  el.innerHTML = `
    <div class="done-screen">
      <div class="done-swatch"><img src="assets/marble/${passed ? DONE[i % DONE.length] : 'current'}.svg" alt=""></div>
      <h1 class="prompt">${passed ? 'Modulo completato!' : 'Ci sei quasi'}</h1>
      <p class="display test-score">${right} su ${asked}</p>
      <p class="note" style="font-size:var(--text-md);max-width:34ch">${passed
        ? 'Il modulo è marmorizzato. Avanti con le prossime lettere!'
        : `Servono almeno ${Math.ceil(asked * QUIZ_PASS)} risposte giuste. Ripassa le lettere e riprova.`}</p>
      <div style="display:grid;gap:10px;width:100%;max-width:320px">
        ${passed && nextM?.lessons ? `<a class="btn block" href="#/alfabeto/modulo/${esc(nextM.id)}">${esc(nextM.title)} ${icon('arrow')}</a>`
          : passed ? '' : `<a class="btn block" href="#/alfabeto/quiz/${esc(m.id)}">Riprova ${icon('arrow')}</a>`}
        <a class="btn ghost block" href="#/alfabeto">Torna all'alfabeto</a>
      </div>
    </div>`;
  el.querySelector('.btn')?.focus();
}

// Flashcard keys for letters: "alfabeto/<letterId>".
export const ABC_CARD = 'alfabeto/';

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

      ${abc.order.includes(l.id) || l.forms ? `
      <section class="abc-write" aria-labelledby="h-write">
        <h2 id="h-write" class="abc-h">Esercitati a scrivere</h2>
        ${forms.length > 1 ? `<div class="trace-modes abc-write-forms" role="group" aria-label="Forma">
          ${(forms.length === 4 ? FORM_KEYS : ['iso', 'fin']).map((k, i) => `<button type="button" data-form="${k}" aria-pressed="${i === 0}" aria-label="Forma ${FORM_NAMES[k]}">${arHtml(forms[i])}</button>`).join('')}
        </div>` : ''}
        <div class="trace-modes" role="group" aria-label="Aiuto">
          <button type="button" data-mode="guide" aria-pressed="true">Traccia</button>
          <button type="button" data-mode="start" aria-pressed="false">Solo il punto</button>
          <button type="button" data-mode="free" aria-pressed="false">Da solo</button>
        </div>
        <div class="trace-box"></div>
        <p class="trace-hint" role="status"></p>
        <div class="trace-tools">
          <button class="btn ghost" type="button" data-demo>${icon('play')}Guarda</button>
          <button class="btn ghost" type="button" data-clear>${icon('x')}Cancella</button>
          <button class="btn" type="button" data-check-write>Controlla</button>
        </div>
      </section>` : ''}
      </div>
      </div>

      <nav class="abc-pager" aria-label="Altre lettere">
        ${prev ? `<a class="btn ghost" href="#/alfabeto/lettera/${esc(prev.id)}" aria-label="Lettera precedente: ${esc(prev.name)}">${icon('back')} ${arHtml(prev.ch, 'btn-ar')}</a>` : '<span></span>'}
        ${next ? `<a class="btn" href="#/alfabeto/lettera/${esc(next.id)}" aria-label="Lettera successiva: ${esc(next.name)}">${arHtml(next.ch, 'btn-ar')} ${icon('arrow')}</a>` : `<a class="btn" href="#/alfabeto">Fine ${icon('arrow')}</a>`}
      </nav>
    </div>`;

  wireWriting(el, l);

  const voice = el.querySelector('.abc-voice');
  const said = (how) => { voice.textContent = how === 'device' ? 'Voce del dispositivo (arabo standard): la registrazione arriverà presto.' : ''; };
  el.querySelector('[data-name]').addEventListener('click', () => audio.play('alfabeto', { id: l.id, ar: l.nameAr }).then(said).catch(() => {}));
  el.querySelectorAll('[data-ex]').forEach((b) => b.addEventListener('click', () => {
    const { item, unitId } = examples[Number(b.dataset.ex)];
    audio.play(unitId, item).then(said).catch(() => {});
  }));
}

// Hidden review page (#/tratti): every letter form with its stroke order,
// so a native writer can check directions. Tap a form to watch it.
export async function renderStrokeReview(el) {
  const abc = await getAlphabet();
  const keys = [];
  for (const id of abc.order) {
    const l = abc.byId[id];
    for (const f of l.joins ? FORM_KEYS : ['iso', 'fin']) keys.push([l, f]);
  }
  el.innerHTML = `
    <div class="page-head"><h1>Ordine dei tratti</h1><p>Tocca una forma per vedere come si scrive. Segnala quelle sbagliate con il loro nome (per esempio «ba.med»).</p></div>
    <div class="trace-review">${keys.map(([l, f]) => `<figure><div class="trace-box" data-k="${esc(l.id)}.${f}"></div><figcaption><span>${esc(l.name)} · ${FORM_NAMES[f]}</span><code>${esc(l.id)}.${f}</code></figcaption></figure>`).join('')}</div>`;
  for (const box of el.querySelectorAll('[data-k]')) {
    const [id, f] = box.dataset.k.split('.');
    const g = await letterGlyph(id, f);
    if (!g) continue;
    const pad = createPad(box, g, { mode: 'guide', label: box.dataset.k });
    box.querySelector('svg').style.pointerEvents = 'none';
    box.addEventListener('click', () => pad.demo());
  }
}

// Writing practice on the letter page: any form, three levels of help.
function wireWriting(el, l) {
  const box = el.querySelector('.abc-write .trace-box');
  if (!box) return;
  const hint = el.querySelector('.abc-write .trace-hint');
  let form = 'iso', mode = 'guide', pad = null;
  const build = async () => {
    const g = await letterGlyph(l.id, form);
    if (!g || !box.isConnected) return;
    pad?.destroy();
    hint.textContent = ''; hint.className = 'trace-hint';
    pad = createPad(box, g, { mode, label: `Pagina per scrivere ${l.name}, forma ${FORM_NAMES[form]}` });
    if (mode !== 'free') pad.demo();
  };
  el.querySelectorAll('[data-form]').forEach((b) => b.addEventListener('click', () => {
    form = b.dataset.form;
    el.querySelectorAll('[data-form]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    build();
  }));
  el.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
    mode = b.dataset.mode;
    el.querySelectorAll('[data-mode]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    build();
  }));
  el.querySelector('.abc-write [data-demo]').addEventListener('click', () => pad?.demo());
  el.querySelector('.abc-write [data-clear]').addEventListener('click', () => { pad?.clear(); hint.textContent = ''; });
  el.querySelector('[data-check-write]').addEventListener('click', () => {
    if (!pad) return;
    const res = pad.check();
    hint.className = `trace-hint${res.ok ? ' ok' : ''}`;
    hint.textContent = res.ok ? `${res.msg} ${mode === 'free' ? '' : 'Prova ora con meno aiuto.'}` : `${res.msg} Cancella e riprova.`;
    if (res.ok) store.markLetterTraced(l.id);
    else pad.reveal();
  });
  build();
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
    // Keep the letter's own vowel marks inside the highlight, or they detach.
    let end = i + ch.length;
    while (end < w.length && /[ً-ْٰ]/.test(w[end])) end++;
    const own = w.slice(i, end);
    const before = w.slice(0, i), after = w.slice(end);
    const prevJoins = before && !NON_JOINING.has(stripMarks(before).at(-1)) && /[؀-ۿ]/.test(stripMarks(before).at(-1) || '');
    const selfJoins = !NON_JOINING.has(ch.at(-1)) && stripMarks(after).trim() !== '';
    return esc(before) + (prevJoins ? ZWJ : '')
      + `<mark>${prevJoins ? ZWJ : ''}${esc(own)}${selfJoins ? ZWJ : ''}</mark>`
      + (selfJoins ? ZWJ : '') + esc(after);
  }
  return esc(w);
}
const stripMarks = (s) => s.replace(/[ً-ْٰ]/g, '');
