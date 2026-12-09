// One lesson: meet new words, then practise them. Wrong answers come back
// at the end of the lesson. Finishing marbles the unit's swatch.
import { getUnit, cardKey } from '../data.js';
import { buildLesson, letterForms } from '../exercises.js';
import * as store from '../store.js';
import * as audio from '../audio.js';
import { esc, icon, arHtml, trHtml } from '../util.js';

export async function render(el, unitId, lessonIndex) {
  const unit = await getUnit(unitId);
  const li = Number(lessonIndex) || 0;
  if (!unit || !unit.lessons[li]) { location.hash = '#/'; return; }

  const queue = buildLesson(unit, li);
  let pos = 0;
  let answered = false;
  let deviceVoiceNoted = false;
  const hideTr = () => !store.settings().showTr;

  el.classList.add('immersive');

  const shell = (inner, foot = '') => {
    const total = queue.length;
    const done = Math.min(pos, total);
    el.innerHTML = `
      <div class="lesson-top">
        <a class="icon-btn" href="#/" aria-label="Chiudi la lezione">${icon('close')}</a>
        <div class="progress" role="progressbar" aria-label="Avanzamento" aria-valuenow="${done}" aria-valuemin="0" aria-valuemax="${total}"><span style="width:${(done / total) * 100}%"></span></div>
        <div class="progress-count">${done}/${total}</div>
      </div>
      <div class="lesson-body ${hideTr() ? 'hide-tr' : ''}">
        <div class="kicker-line">${esc(unit.title)} · ${esc(unit.lessons[li].title)}</div>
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
    } else if (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A') {
      const go = el.querySelector('[data-next], [data-check]:not([disabled])');
      if (go) { e.preventDefault(); go.click(); }
    }
  }, { signal: keys.signal });

  const audioButtons = () => `
    <div class="audio-row">
      <button class="btn" type="button" data-play>${icon('speaker')}Ascolta</button>
      <button class="btn ghost" type="button" data-play-slow>${icon('slow')}Lento</button>
    </div>
    <p class="note voice-note" hidden>Audio provvisorio: voce araba del dispositivo, non ancora siriana.</p>`;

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

  const next = () => { pos += 1; answered = false; step(); };

  const feedback = (ok, body) => {
    const slot = el.querySelector('.foot-slot');
    slot.innerHTML = `
      <div class="feedback ${ok ? 'ok' : 'bad'}" role="status">
        <div class="feedback-head"><i>${icon(ok ? 'check' : 'x')}</i>${ok ? 'Esatto!' : 'Non proprio'}</div>
        ${body ? `<p>${body}</p>` : ''}
        <button class="btn block ${ok ? 'ok' : 'bad'}" type="button" data-next>Avanti</button>
      </div>`;
    const btn = slot.querySelector('[data-next]');
    btn.addEventListener('click', next);
    btn.focus();
  };

  // A missed step comes back once at the end, never more, so lessons stay short.
  const miss = (s) => { if (!s.retry) queue.push({ ...s, retry: true }); };

  function step() {
    if (pos >= queue.length) return finish();
    const s = queue[pos];
    if (s.type === 'intro') return intro(s);
    if (s.type === 'listen') return listen(s);
    if (s.type === 'choose-ar') return chooseAr(s);
    if (s.type === 'build') return build(s);
    if (s.type === 'letter') return letterIntro(s);
    if (s.type === 'letter-sound') return letterSound(s);
    if (s.type === 'letter-spot') return letterSpot(s);
  }

  function intro({ item }) {
    shell(`
      <h1 class="prompt">Nuova parola</h1>
      <div class="card">
        ${arHtml(item.ar, 'big')}
        ${trHtml(item.tr)}
        <div class="it">${esc(item.it)}</div>
        ${audioButtons()}
      </div>
      ${item.note ? `<p class="note">${esc(item.note)}</p>` : ''}`,
      `<div class="lesson-foot"><button class="btn block" type="button" data-next>Avanti</button></div>`);
    wireAudio((slow) => audio.play(unit.id, item, { slow }));
    el.querySelector('[data-next]').addEventListener('click', next);
    audio.play(unit.id, item).catch(() => {});
  }

  function listen(s) {
    const { item } = s;
    shell(`
      <h1 class="prompt">Ascolta e scegli il significato</h1>
      <div class="card">
        ${arHtml(item.ar, 'big')}
        ${trHtml(item.tr)}
        ${audioButtons()}
      </div>
      <div class="options" role="radiogroup" aria-label="Risposte">
        ${s.options.map((o) => `<button class="option" type="button" role="radio" aria-checked="false" data-v="${esc(o)}">${esc(o)}</button>`).join('')}
      </div>`);
    wireAudio((slow) => audio.play(unit.id, item, { slow }));
    audio.play(unit.id, item).catch(() => {});
    el.querySelectorAll('.option').forEach((b) => b.addEventListener('click', () => {
      if (answered) return;
      answered = true;
      const ok = b.dataset.v === s.answer;
      mark(b, ok, (x) => x.dataset.v === s.answer);
      if (!ok) miss(s);
      feedback(ok, ok ? esc(item.note || '') : `<b>${esc(item.tr)}</b> significa «${esc(item.it)}».`);
    }));
  }

  function chooseAr(s) {
    const { item } = s;
    shell(`
      <h1 class="prompt">Come si dice «${esc(item.it)}»?</h1>
      <div class="options single" role="radiogroup" aria-label="Risposte">
        ${s.options.map((o) => `<button class="option" type="button" role="radio" aria-checked="false" data-v="${esc(o.id)}">${arHtml(o.ar)}${trHtml(o.tr)}</button>`).join('')}
      </div>`);
    el.querySelectorAll('.option').forEach((b) => b.addEventListener('click', () => {
      if (answered) return;
      answered = true;
      const ok = b.dataset.v === s.answer;
      mark(b, ok, (x) => x.dataset.v === s.answer);
      if (!ok) miss(s);
      audio.play(unit.id, item).catch(() => {});
      feedback(ok, ok ? '' : `Si dice <b>${esc(item.tr)}</b>.`);
    }));
  }

  function build(s) {
    const { sentence } = s;
    const picked = [];
    shell(`
      <h1 class="prompt">Componi la frase in arabo</h1>
      <div class="panel"><p style="color:var(--ink);font-size:1.125rem">${esc(sentence.it)}</p></div>
      <div class="answer-line" aria-label="La tua risposta" lang="ar"></div>
      <div class="tiles" lang="ar">
        ${s.tiles.map((t) => `<button class="tile" type="button" data-i="${t.i}">${esc(t.w)}</button>`).join('')}
      </div>`,
      `<div class="lesson-foot"><button class="btn block" type="button" data-check disabled>Controlla</button></div>`);
    const line = el.querySelector('.answer-line');
    const check = el.querySelector('[data-check]');
    const redraw = () => {
      line.innerHTML = picked.map((t) => `<button class="tile" type="button" data-i="${t.i}">${esc(t.w)}</button>`).join('');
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
      audio.playSentence(unit.id, sentence).catch(() => {});
      feedback(ok, `<span class="ar" lang="ar" dir="rtl" style="font-size:1.375rem">${esc(sentence.ar.join(' '))}</span><br><i>${esc(sentence.tr)}</i>`);
    });
  }

  function letterIntro({ letter, example }) {
    const forms = letterForms(letter);
    const labels = forms.length === 4 ? ['da sola', 'all\'inizio', 'in mezzo', 'alla fine'] : ['da sola', 'dopo un\'altra lettera'];
    shell(`
      <h1 class="prompt">${forms.length === 1 ? '' : 'Nuova lettera: '}${esc(letter.name)}</h1>
      <div class="card">
        ${arHtml(letter.ch, 'big')}
        <div class="it">${esc(letter.sound)}</div>
        ${forms.length === 1 ? '' : `<div class="forms">${forms.map((f, k) => `<span><span class="ar" lang="ar" dir="rtl">${esc(f)}</span><small>${labels[k]}</small></span>`).join('')}</div>`}
      </div>
      ${letter.joins || forms.length === 1 ? '' : '<p class="note">Questa lettera non si attacca alla lettera che viene dopo.</p>'}
      ${letter.note ? `<p class="note">${esc(letter.note)}</p>` : ''}
      ${example ? `<div class="panel" style="align-items:center;text-align:center">${arHtml(example.ar, 'example-ar')}${trHtml(example.tr)}<p>${esc(example.it)}</p>
        <button class="btn ghost" type="button" data-play>${icon('speaker')}Ascolta</button></div>` : ''}`,
      `<div class="lesson-foot"><button class="btn block" type="button" data-next>Avanti</button></div>`);
    if (example) el.querySelector('[data-play]').addEventListener('click', () => audio.play(unit.id, example));
    el.querySelector('[data-next]').addEventListener('click', next);
  }

  function letterSound(s) {
    shell(`
      <h1 class="prompt">Che suono fa questa lettera?</h1>
      <div class="card">${arHtml(s.letter.ch, 'big')}</div>
      <div class="options" role="radiogroup" aria-label="Risposte">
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
      <h1 class="prompt">In quale parola c'è <span class="ar" lang="ar" dir="rtl">${esc(s.letter.ch)}</span>?</h1>
      <div class="options" role="radiogroup" aria-label="Risposte">
        ${s.options.map((o) => `<button class="option" type="button" role="radio" aria-checked="false" data-v="${esc(o.id)}">${arHtml(o.ar)}</button>`).join('')}
      </div>`);
    el.querySelectorAll('.option').forEach((b) => b.addEventListener('click', () => {
      if (answered) return;
      answered = true;
      const ok = b.dataset.v === s.answer;
      mark(b, ok, (x) => x.dataset.v === s.answer);
      if (!ok) miss(s);
      const right = s.options.find((o) => o.id === s.answer);
      feedback(ok, `<span class="ar" lang="ar" dir="rtl">${esc(right.ar)}</span> · <i>${esc(right.tr)}</i> · ${esc(right.it)}`);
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

  function finish() {
    const lesson = unit.lessons[li];
    store.completeLesson(unit.id, li);
    store.addCards(lesson.items.map((id) => cardKey(unit.id, id)));
    const more = li + 1 < unit.lessons.length;
    const unitDone = !more;
    el.innerHTML = `
      <div class="done-screen">
        <div class="done-swatch"><img src="assets/marble/${unitDone ? 'done-1' : 'current'}.svg" alt=""></div>
        <h1 class="prompt">${unitDone ? 'Unità completata!' : 'Lezione completata!'}</h1>
        <p class="note" style="font-size:var(--text-md)">${lesson.letters
          ? `Hai imparato ${lesson.letters.length} lettere nuove.`
          : `${lesson.items.length} ${lesson.items.length === 1 ? 'parola aggiunta' : 'parole aggiunte'} alle tue carte.`}</p>
        <div style="display:grid;gap:10px;width:100%;max-width:320px">
          ${more ? `<a class="btn block" href="#/lezione/${esc(unit.id)}/${li + 1}">Lezione successiva ${icon('arrow')}</a>` : ''}
          <a class="btn ${more ? 'ghost' : ''} block" href="#/">Torna al percorso</a>
        </div>
      </div>`;
    el.querySelector('.btn')?.focus();
  }

  step();
}
