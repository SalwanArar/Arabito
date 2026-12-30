// One lesson: meet new words, then practise them. Wrong answers come back
// at the end of the lesson. Finishing marbles the unit's swatch.
// The same runner also drives the level test (renderTest).
import { getCourse, getUnit, cardKey } from '../data.js';
import { buildLesson, buildTest, letterForms } from '../exercises.js';
import * as store from '../store.js';
import * as audio from '../audio.js';
import * as speak from '../speak.js';
import { esc, icon, arHtml, trHtml, arText } from '../util.js';
import { t } from '../i18n.js';
import { readingGuide } from '../reading-guide.js';

// A single letter exactly as written.
const rawAr = (t, cls = '') => `<span class="ar ${cls}" lang="ar" dir="rtl" translate="no">${esc(t)}</span>`;

export const PASS = 0.8; // share of right answers needed to pass a level test

export async function render(el, unitId, lessonIndex) {
  const unit = await getUnit(unitId);
  const li = Number(lessonIndex) || 0;
  if (!unit || !unit.lessons[li]) { location.hash = '#/'; return; }
  const queue = buildLesson(unit, li);
  const custom = {};
  // Learners whose spelling differs from the transcription get a reading key first.
  const guide = readingGuide();
  if (guide && unitId === 'a1-u01' && li === 0) {
    queue.unshift({ type: 'abc-info', ...guide });
    custom['abc-info'] = (await import('./abc-steps.js')).steps['abc-info'];
  }
  // One "write the word" step per lesson, unless turned off in Profilo.
  if (store.settings().writeA1 !== false && !unit.lessons[li].letters) {
    const step = await writeStep(unit, unit.lessons[li]).catch(() => null);
    if (step) {
      const at = queue.findIndex((x) => x.type === 'speak');
      queue.splice(at < 0 ? queue.length : at, 0, step);
      custom['abc-trace'] = (await import('./abc-steps.js')).traceStep;
    }
  }
  run(el, {
    custom,
    queue,
    kicker: `${unit.title} · ${unit.lessons[li].title}`,
    finish: () => lessonDone(el, unit, li),
  });
}

// Pick the shortest one-word item of the lesson that has stroke data.
async function writeStep(unit, lesson) {
  const { hasWord } = await import('../trace.js');
  const bare = (ar) => ar.replace(/[\u064B-\u0652\u0670؟?]/g, '').trim();
  const items = lesson.items.map((id) => unit.byId[id]).filter((it) => it && !bare(it.ar).includes(' '));
  items.sort((a, b) => bare(a.ar).length - bare(b.ar).length);
  for (const it of items) {
    const word = bare(it.ar);
    if (word.length >= 2 && await hasWord(word)) {
      return { type: 'abc-trace', word: { word, item: it, unitId: unit.id }, mode: 'guide', unitId: unit.id };
    }
  }
  return null;
}

export async function renderTest(el, level) {
  const course = await getCourse(level);
  const units = (await Promise.all(course.units.filter((u) => u.file).map((u) => getUnit(u.id)))).filter(Boolean);
  const queue = buildTest(units);
  run(el, {
    queue,
    test: true,
    kicker: t('Test di livello {level}', { level }),
    finish: ({ right, asked }) => testDone(el, level, right, asked),
  });
}

export function run(el, { queue, kicker, test = false, finish: onFinish, closeHref = '#/', closeLabel = test ? t('Chiudi il test') : t('Chiudi la lezione'), custom = {} }) {
  let pos = 0;
  let answered = false;
  let deviceVoiceNoted = false;
  let right = 0, asked = 0;
  let cleanup = () => {};
  const hideTr = () => !store.settings().showTr;

  el.classList.add('immersive');

  const shell = (inner, foot = '') => {
    const total = queue.length;
    const done = Math.min(pos, total);
    el.innerHTML = `
      <div class="lesson-top">
        <a class="icon-btn" href="${closeHref}" aria-label="${closeLabel}">${icon('close')}</a>
        <div class="progress" role="progressbar" aria-label="${t('Avanzamento')}" aria-valuenow="${done}" aria-valuemin="0" aria-valuemax="${total}"><span style="width:${(done / total) * 100}%"></span></div>
        <div class="progress-count">${done}/${total}</div>
      </div>
      <div class="lesson-body ${hideTr() ? 'hide-tr' : ''}">
        <div class="kicker-line">${esc(kicker)}</div>
        ${inner}
      </div>
      <div class="foot-slot">${foot}</div>`;
    el.querySelectorAll('.options .option').forEach((b, i) => {
      if (i < 9) b.insertAdjacentHTML('beforeend', `<span class="key" aria-hidden="true">${i + 1}</span>`);
    });
  };

  // Keyboard on computers: 1-9 picks an answer, Enter goes on.
  const keys = new AbortController();
  window.addEventListener('hashchange', () => keys.abort(), { once: true });
  document.addEventListener('keydown', (e) => {
    if (!el.isConnected || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'TEXTAREA' || tag === 'INPUT') return;
    if (/^[1-9]$/.test(e.key)) {
      const opt = el.querySelectorAll('.options .option')[Number(e.key) - 1];
      if (opt && !opt.disabled) { e.preventDefault(); opt.click(); }
    } else if ((e.key === 'r' || e.key === 'R') && el.querySelector('[data-rec]:not([disabled])')) {
      e.preventDefault(); el.querySelector('[data-rec]').click();
    } else if (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A') {
      const go = el.querySelector('[data-next]:not([disabled]), [data-check]:not([disabled])');
      if (go) { e.preventDefault(); go.click(); }
    }
  }, { signal: keys.signal });

  const audioButtons = () => `
    <div class="audio-row">
      <button class="btn" type="button" data-play>${icon('speaker')}${t('Ascolta')}</button>
      <button class="btn ghost" type="button" data-play-slow>${icon('slow')}${t('Lento')}</button>
    </div>
    <p class="note voice-note" hidden>${t('Audio provvisorio: voce araba del dispositivo, non ancora siriana.')}</p>`;

  const wireAudio = (play) => {
    const run = async (slow) => {
      const how = await play(slow);
      if (how === 'device' && !deviceVoiceNoted) {
        deviceVoiceNoted = true;
        el.querySelector('.voice-note')?.removeAttribute('hidden');
      }
    };
    el.querySelector('[data-play]')?.addEventListener('click', () => run(false));
    el.querySelector('[data-play-slow]')?.addEventListener('click', () => run(true));
  };

  const next = () => { cleanup(); cleanup = () => {}; pos += 1; answered = false; step(); };

  const feedback = (ok, body) => {
    if (!queue[pos]?.retry) { asked += 1; if (ok) right += 1; }
    const slot = el.querySelector('.foot-slot');
    slot.innerHTML = `
      <div class="feedback ${ok ? 'ok' : 'bad'}" role="status">
        <div class="feedback-head"><i>${icon(ok ? 'check' : 'x')}</i>${ok ? t('Esatto!') : t('Non proprio')}</div>
        ${body ? `<p>${body}</p>` : ''}
        <button class="btn block ${ok ? 'ok' : 'bad'}" type="button" data-next>${t('Avanti')}</button>
      </div>`;
    const btn = slot.querySelector('[data-next]');
    btn.addEventListener('click', next);
    btn.focus();
  };

  // A missed step comes back once at the end, never more, so lessons stay short.
  // In a test nothing comes back: each question counts once.
  const miss = (s) => { if (!test && !s.retry) queue.push({ ...s, retry: true }); };

  function step() {
    if (pos >= queue.length) { el.innerHTML = ''; return onFinish({ right, asked }); }
    const s = queue[pos];
    if (custom[s.type]) return custom[s.type](s, ctx);
    if (s.type === 'speak') return speakStep(s);
    if (s.type === 'intro') return intro(s);
    if (s.type === 'listen') return listen(s);
    if (s.type === 'choose-ar') return chooseAr(s);
    if (s.type === 'build') return build(s);
    if (s.type === 'letter') return letterIntro(s);
    if (s.type === 'letter-sound') return letterSound(s);
    if (s.type === 'letter-spot') return letterSpot(s);
  }

  function intro({ item, unitId }) {
    shell(`
      <h1 class="prompt">${t('Nuova parola')}</h1>
      <div class="card">
        ${arHtml(item.ar, 'big')}
        ${trHtml(item.tr)}
        <div class="it">${esc(item.it)}</div>
        ${audioButtons()}
      </div>
      ${item.note ? `<p class="note">${esc(item.note)}</p>` : ''}`,
      `<div class="lesson-foot"><button class="btn block" type="button" data-next>${t('Avanti')}</button></div>`);
    wireAudio((slow) => audio.play(unitId, item, { slow }));
    el.querySelector('[data-next]').addEventListener('click', next);
    audio.play(unitId, item).catch(() => {});
  }

  function listen(s) {
    const { item } = s;
    shell(`
      <h1 class="prompt">${t('Ascolta e scegli il significato')}</h1>
      <div class="card">
        ${arHtml(item.ar, 'big')}
        ${trHtml(item.tr)}
        ${audioButtons()}
      </div>
      <div class="options" role="radiogroup" aria-label="${t('Risposte')}">
        ${s.options.map((o) => `<button class="option" type="button" role="radio" aria-checked="false" data-v="${esc(o)}">${esc(o)}</button>`).join('')}
      </div>`);
    wireAudio((slow) => audio.play(s.unitId, item, { slow }));
    audio.play(s.unitId, item).catch(() => {});
    el.querySelectorAll('.option').forEach((b) => b.addEventListener('click', () => {
      if (answered) return;
      answered = true;
      const ok = b.dataset.v === s.answer;
      mark(b, ok, (x) => x.dataset.v === s.answer);
      if (!ok) miss(s);
      feedback(ok, ok ? esc(item.note || '') : `${t('<b>{tr}</b> significa «{meaning}».', { tr: esc(item.tr), meaning: esc(item.it) })}`);
    }));
  }

  function chooseAr(s) {
    const { item } = s;
    shell(`
      <h1 class="prompt">${t('Come si dice «{meaning}»?', { meaning: esc(item.it) })}</h1>
      <div class="options single" role="radiogroup" aria-label="${t('Risposte')}">
        ${s.options.map((o) => `<button class="option" type="button" role="radio" aria-checked="false" data-v="${esc(o.id)}">${arHtml(o.ar)}${trHtml(o.tr)}</button>`).join('')}
      </div>`);
    el.querySelectorAll('.option').forEach((b) => b.addEventListener('click', () => {
      if (answered) return;
      answered = true;
      const ok = b.dataset.v === s.answer;
      mark(b, ok, (x) => x.dataset.v === s.answer);
      if (!ok) miss(s);
      audio.play(s.unitId, item).catch(() => {});
      feedback(ok, ok ? '' : t('Si dice <b>{tr}</b>.', { tr: esc(item.tr) }));
    }));
  }

  function build(s) {
    const { sentence } = s;
    const picked = [];
    shell(`
      <h1 class="prompt">${t('Componi la frase in arabo')}</h1>
      <div class="panel"><p style="color:var(--ink);font-size:1.125rem">${esc(sentence.it)}</p></div>
      <div class="answer-line" aria-label="${t('La tua risposta')}" lang="ar"></div>
      <div class="tiles" lang="ar">
        ${s.tiles.map((t) => `<button class="tile" type="button" data-i="${t.i}">${esc(arText(t.w))}</button>`).join('')}
      </div>`,
      `<div class="lesson-foot"><button class="btn block" type="button" data-check disabled>${t('Controlla')}</button></div>`);
    const line = el.querySelector('.answer-line');
    const check = el.querySelector('[data-check]');
    const redraw = () => {
      line.innerHTML = picked.map((t) => `<button class="tile" type="button" data-i="${t.i}">${esc(arText(t.w))}</button>`).join('');
      line.querySelectorAll('.tile').forEach((b) => b.addEventListener('click', () => {
        if (answered) return;
        const idx = picked.findIndex((t) => String(t.i) === b.dataset.i);
        picked.splice(idx, 1);
        el.querySelector(`.tiles [data-i="${b.dataset.i}"]`).classList.remove('used');
        redraw();
      }));
      check.disabled = picked.length === 0;
    };
    el.querySelectorAll('.tiles .tile').forEach((b) => b.addEventListener('click', () => {
      if (answered || b.classList.contains('used')) return;
      b.classList.add('used');
      picked.push(s.tiles.find((t) => String(t.i) === b.dataset.i));
      redraw();
    }));
    check.addEventListener('click', () => {
      answered = true;
      const ok = picked.map((t) => t.w).join(' ') === sentence.ar.join(' ');
      if (!ok) miss(s);
      audio.playSentence(s.unitId, sentence).catch(() => {});
      feedback(ok, `<span class="ar" lang="ar" dir="rtl" style="font-size:1.375rem">${esc(arText(sentence.ar.join(' ')))}</span><br><i>${esc(sentence.tr)}</i>`);
    });
  }

  function letterIntro({ letter, example, unitId }) {
    const forms = letterForms(letter);
    const labels = forms.length === 4 ? [t('da sola'), t('all\'inizio'), t('in mezzo'), t('alla fine')] : [t('da sola'), t('dopo un\'altra lettera')];
    shell(`
      <h1 class="prompt">${forms.length === 1 ? esc(letter.name) : t('Nuova lettera: {name}', { name: esc(letter.name) })}</h1>
      <div class="card">
        ${rawAr(letter.ch, 'big')}
        <div class="it">${esc(letter.sound)}</div>
        ${forms.length === 1 ? '' : `<div class="forms">${forms.map((f, k) => `<span><span class="ar" lang="ar" dir="rtl">${esc(f)}</span><small>${labels[k]}</small></span>`).join('')}</div>`}
      </div>
      ${letter.joins || forms.length === 1 ? '' : `<p class="note">${t('Questa lettera non si attacca alla lettera che viene dopo.')}</p>`}
      ${letter.note ? `<p class="note">${esc(letter.note)}</p>` : ''}
      ${example ? `<div class="panel" style="align-items:center;text-align:center">${arHtml(example.ar, 'example-ar')}${trHtml(example.tr)}<p>${esc(example.it)}</p>
        <button class="btn ghost" type="button" data-play>${icon('speaker')}${t('Ascolta')}</button></div>` : ''}`,
      `<div class="lesson-foot"><button class="btn block" type="button" data-next>${t('Avanti')}</button></div>`);
    if (example) el.querySelector('[data-play]').addEventListener('click', () => audio.play(unitId, example));
    el.querySelector('[data-next]').addEventListener('click', next);
  }

  function letterSound(s) {
    shell(`
      <h1 class="prompt">${t('Che suono fa questa lettera?')}</h1>
      <div class="card">${rawAr(s.letter.ch, 'big')}</div>
      <div class="options" role="radiogroup" aria-label="${t('Risposte')}">
        ${s.options.map((o) => `<button class="option" type="button" role="radio" aria-checked="false" data-v="${esc(o)}">${esc(o)}</button>`).join('')}
      </div>`);
    el.querySelectorAll('.option').forEach((b) => b.addEventListener('click', () => {
      if (answered) return;
      answered = true;
      const ok = b.dataset.v === s.answer;
      mark(b, ok, (x) => x.dataset.v === s.answer);
      if (!ok) miss(s);
      feedback(ok, `${esc(s.letter.name)}: ${esc(s.letter.sound)}`);
    }));
  }

  function letterSpot(s) {
    shell(`
      <h1 class="prompt">${t('In quale parola c\'è {letter}?', { letter: `<span class="ar" lang="ar" dir="rtl">${esc(s.letter.ch)}</span>` })}</h1>
      <div class="options" role="radiogroup" aria-label="${t('Risposte')}">
        ${s.options.map((o) => `<button class="option" type="button" role="radio" aria-checked="false" data-v="${esc(o.id)}">${arHtml(o.ar)}</button>`).join('')}
      </div>`);
    el.querySelectorAll('.option').forEach((b) => b.addEventListener('click', () => {
      if (answered) return;
      answered = true;
      const ok = b.dataset.v === s.answer;
      mark(b, ok, (x) => x.dataset.v === s.answer);
      if (!ok) miss(s);
      const right = s.options.find((o) => o.id === s.answer);
      feedback(ok, `<span class="ar" lang="ar" dir="rtl">${esc(arText(right.ar))}</span> · <i>${esc(right.tr)}</i> · ${esc(right.it)}`);
    }));
  }

  function mark(btn, ok, isRight) {
    el.querySelectorAll('.option').forEach((x) => {
      x.disabled = true;
      if (isRight(x)) x.classList.add('is-right');
    });
    btn.setAttribute('aria-checked', 'true');
    if (!ok) btn.classList.add('is-wrong');
  }

  function speakStep(s) {
    if (speak.speakingPaused()) { pos += 1; return step(); }
    shell(`
      <h1 class="prompt">${t('Dillo ad alta voce')}</h1>
      ${speak.cardHtml(s.item)}
      <p class="note">${t('La registrazione resta sul tuo dispositivo e non viene salvata.')}</p>`,
      `<div class="lesson-foot split">
        <button class="btn ghost" type="button" data-skip-speak>${t('Ora non posso')}</button>
        <button class="btn" type="button" data-next disabled>${t('Avanti')}</button>
      </div>`);
    const go = el.querySelector('[data-next]');
    go.addEventListener('click', next);
    el.querySelector('[data-skip-speak]').addEventListener('click', () => { speak.pauseSpeaking(); next(); });
    cleanup = speak.wire(el, s.unitId, s.item, { onRecorded: () => { go.disabled = false; } });
  }

  // Helpers handed to step renderers that live in other modules (Alfabeto).
  const ctx = {
    el, shell, feedback, miss, mark, next, audioButtons, wireAudio,
    onLeave: (fn) => { cleanup = fn; }, // runs when the learner goes to the next step
    answer: () => { if (answered) return false; answered = true; return true; },
    get answered() { return answered; },
  };

  step();
}

function lessonDone(el, unit, li) {
  const lesson = unit.lessons[li];
  store.completeLesson(unit.id, li);
  store.addCards(lesson.items.map((id) => cardKey(unit.id, id)));
  const more = li + 1 < unit.lessons.length;
  const unitDone = !more;
  el.innerHTML = `
    <div class="done-screen">
      <div class="done-swatch"><img src="assets/marble/${unitDone ? 'done-1' : 'current'}.svg" alt=""></div>
      <h1 class="prompt">${unitDone ? t('Unità completata!') : t('Lezione completata!')}</h1>
      <p class="note" style="font-size:var(--text-md)">${lesson.letters
        ? t('Hai imparato {n} lettere nuove.', { n: lesson.letters.length })
        : lesson.items.length === 1 ? t('1 parola aggiunta alle tue carte.') : t('{n} parole aggiunte alle tue carte.', { n: lesson.items.length })}</p>
      <div style="display:grid;gap:10px;width:100%;max-width:320px">
        ${more ? `<a class="btn block" href="#/lezione/${esc(unit.id)}/${li + 1}">${t('Lezione successiva')} ${icon('arrow')}</a>` : ''}
        <a class="btn ${more ? 'ghost' : ''} block" href="#/">${t('Torna al percorso')}</a>
      </div>
    </div>`;
  el.querySelector('.btn')?.focus();
}

function testDone(el, level, right, asked) {
  const pct = asked ? Math.round((right / asked) * 100) : 0;
  const passed = asked > 0 && right / asked >= PASS;
  store.recordTest(level, pct, passed);
  el.innerHTML = `
    <div class="done-screen">
      <div class="done-swatch"><img src="assets/marble/${passed ? 'done-2' : 'current'}.svg" alt=""></div>
      <h1 class="prompt">${passed ? t('Livello {level} superato!', { level: esc(level) }) : t('Ci sei quasi')}</h1>
      <p class="display test-score">${t('{n} su {total}', { n: right, total: asked })}</p>
      <p class="note" style="font-size:var(--text-md);max-width:34ch">${passed
        ? t('Hai sbloccato il livello successivo. Le sue unità arrivano presto: intanto ripassa le carte.')
        : t('Servono almeno {n} risposte giuste. Ripassa le carte e riprova quando vuoi.', { n: Math.ceil(asked * PASS) })}</p>
      <div style="display:grid;gap:10px;width:100%;max-width:320px">
        ${passed ? '' : `<a class="btn block" href="#/carte">${t('Ripassa le carte')} ${icon('arrow')}</a>`}
        <a class="btn ${passed ? '' : 'ghost'} block" href="#/">${t('Torna al percorso')}</a>
      </div>
    </div>`;
  el.querySelector('.btn')?.focus();
}
