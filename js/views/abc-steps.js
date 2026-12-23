// Step renderers for Alfabeto lessons. They run inside the lesson runner
// (lesson.js run) and get its helpers through ctx.
import * as audio from '../audio.js';
import * as store from '../store.js';
import { forms } from '../abc-lessons.js';
import { esc, icon, arHtml, trHtml } from '../util.js';
import { t } from '../i18n.js';
import { createPad, letterGlyph, wordGlyph, FORM_NAMES } from '../trace.js';

const MODE_PILLS = [['guide', t('Traccia')], ['start', t('Solo il punto')], ['free', t('Da solo')]];
export const modePills = (mode) => `<div class="trace-modes" aria-hidden="true">${MODE_PILLS.map(([m, name]) => `<span${m === mode ? ' class="on"' : ''}>${name}</span>`).join('')}</div>`;

// One tracing step, shared by Alfabeto lessons and A1 lessons.
export async function traceStep(s, ctx) {
  const g = s.word ? await wordGlyph(s.word.word) : await letterGlyph(s.letter.id, s.form);
  if (!g) { ctx.next(); return; }
  const what = s.word ? t('la parola') : t('la lettera {name}', { name: esc(s.letter.name) });
  const title = s.mode === 'guide' ? t('Traccia {what}', { what }) : s.mode === 'start' ? t('Scrivi {what} dal punto rosa', { what }) : t('Scrivi {what} da solo', { what });
  const shown = s.word ? s.word.word : s.form === 'iso' ? s.letter.ch : (s.form === 'ini' ? s.letter.ch + '\u200D' : s.form === 'med' ? '\u200D' + s.letter.ch + '\u200D' : '\u200D' + s.letter.ch);
  ctx.shell(`
    ${modePills(s.mode)}
    <h1 class="prompt">${title}</h1>
    <p class="trace-what">${s.word ? `<b>${esc(s.word.item.it)}</b> ${trHtml(s.word.item.tr)}` : t('forma {form}', { form: esc(FORM_NAMES[s.form]) })}
      ${s.mode === 'free' ? '' : `<span class="ar trace-model" lang="ar" dir="rtl">${esc(shown)}</span>`}</p>
    <div class="trace-box"></div>
    <p class="trace-hint" role="status"></p>
    <div class="trace-tools">
      <button class="btn ghost" type="button" data-demo>${icon('play')}${t('Guarda')}</button>
      <button class="btn ghost" type="button" data-clear>${icon('x')}${t('Cancella')}</button>
    </div>`,
  `<div class="lesson-foot"><button class="btn block" type="button" data-check disabled>${t('Controlla')}</button></div>`);
  const host = ctx.el.querySelector('.trace-box');
  const hint = ctx.el.querySelector('.trace-hint');
  const checkBtn = ctx.el.querySelector('[data-check]');
  const pad = createPad(host, g, { mode: s.mode, word: Boolean(s.word), label: t('Pagina per scrivere {what}', { what: s.word ? s.word.word : s.letter.name }) });
  host.addEventListener('trace:change', () => { checkBtn.disabled = !pad.strokes().length; });
  ctx.el.querySelector('[data-demo]').addEventListener('click', () => pad.demo());
  ctx.el.querySelector('[data-clear]').addEventListener('click', () => { pad.clear(); hint.textContent = ''; });
  if (s.mode !== 'free') pad.demo();
  let tries = 0;
  checkBtn.addEventListener('click', () => {
    if (ctx.answered) return;
    const res = pad.check();
    if (res.ok) {
      ctx.answer();
      if (s.letter) store.markLetterTraced(s.letter.id);
      if (s.word) audio.play(s.word.unitId, s.word.item).catch(() => {});
      ctx.feedback(true, esc(res.msg));
      return;
    }
    tries += 1;
    pad.reveal();
    if (tries >= 2) {
      ctx.answer();
      ctx.miss(s);
      ctx.feedback(false, `${esc(res.msg)} ${t('Guarda di nuovo come si scrive: la ritrovi più avanti.')}`);
      return;
    }
    hint.textContent = `${res.msg} ${t('Cancella e riprova.')}`;
  });
}


const FORM_LABELS = { 4: Object.values(FORM_NAMES), 2: [FORM_NAMES.iso, FORM_NAMES.fin] };
// Arabic exactly as written: vowel marks are the point here, so the
// 'hide vowels' setting does not apply.
const arSpan = (s, cls = '') => `<span class="ar ${cls}" lang="ar" dir="rtl" translate="no">${esc(s)}</span>`;
const nameAudio = (l) => audio.play('alfabeto', { id: l.id, ar: l.nameAr });

function choices(ctx, s, { onDone }) {
  ctx.el.querySelectorAll('.option').forEach((b) => b.addEventListener('click', () => {
    if (!ctx.answer()) return;
    const ok = b.dataset.v === String(s.answer);
    ctx.mark(b, ok, (x) => x.dataset.v === String(s.answer));
    if (!ok) ctx.miss(s);
    onDone(ok);
  }));
}

const letterOptions = (s) => `
  <div class="options abc-letter-options" role="radiogroup" aria-label="${t('Risposte')}">
    ${s.options.map((o) => `<button class="option" type="button" role="radio" aria-checked="false" data-v="${esc(o.id)}" aria-label="${esc(o.name)}">${arSpan(o.ch)}</button>`).join('')}
  </div>`;

const textOptions = (s) => `
  <div class="options" role="radiogroup" aria-label="${t('Risposte')}">
    ${s.options.map((o) => `<button class="option" type="button" role="radio" aria-checked="false" data-v="${esc(o)}">${esc(o)}</button>`).join('')}
  </div>`;

export const steps = {
  'abc-trace': traceStep,

  'abc-info'(s, ctx) {
    ctx.shell(`
      <h1 class="prompt">${esc(s.title)}</h1>
      <div class="card abc-info">${s.html}</div>`,
    `<div class="lesson-foot"><button class="btn block" type="button" data-next>${t('Avanti')}</button></div>`);
    ctx.el.querySelector('[data-next]').addEventListener('click', ctx.next);
  },

  'abc-check'(s, ctx) {
    ctx.shell(`<h1 class="prompt">${esc(s.prompt)}</h1>${textOptions(s)}`);
    choices(ctx, s, { onDone: (ok) => ctx.feedback(ok, esc(s.explain)) });
  },

  'abc-letter'({ letter: l }, ctx) {
    store.markLetterSeen(l.id);
    const f = forms(l);
    const labels = FORM_LABELS[f.length] || [];
    ctx.shell(`
      <h1 class="prompt">${t('Nuova lettera: {name}', { name: esc(l.name) })}</h1>
      <div class="card">
        ${arHtml(l.ch, 'big')}
        <div class="it">${esc(l.sound)}</div>
        <div class="audio-row"><button class="btn ghost" type="button" data-name>${icon('speaker')}${t('Il nome')}</button></div>
        ${f.length > 1 ? `<ul class="abc-forms abc-forms-mini" role="list">${f.map((x, k) => `<li>${arSpan(x)}<small>${labels[k]}</small></li>`).join('')}</ul>` : ''}
      </div>
      ${l.joins ? '' : `<p class="note">${t('Non si lega alla lettera che viene dopo.')}</p>`}
      ${l.syr ? `<p class="abc-tip"><b>${t('A Damasco.')}</b> ${esc(l.syr)}</p>` : ''}
      ${l.tip ? `<p class="abc-tip"><b>${t('Come si dice.')}</b> ${esc(l.tip)}</p>` : ''}`,
    `<div class="lesson-foot"><button class="btn block" type="button" data-next>${t('Avanti')}</button></div>`);
    ctx.el.querySelector('[data-name]').addEventListener('click', () => nameAudio(l).catch(() => {}));
    ctx.el.querySelector('[data-next]').addEventListener('click', ctx.next);
  },

  'abc-sound'(s, ctx) {
    ctx.shell(`
      <h1 class="prompt">${t('Che suono fa questa lettera?')}</h1>
      <div class="card">${arHtml(s.letter.ch, 'big')}</div>
      ${textOptions(s)}`);
    choices(ctx, s, { onDone: (ok) => ctx.feedback(ok, `${arSpan(s.letter.ch)} ${esc(s.letter.name)}: ${esc(s.letter.sound)}`) });
  },

  'abc-family'(s, ctx) {
    ctx.shell(`
      <h1 class="prompt">${t('Quale di queste fa «{sound}»?', { sound: esc(s.letter.key) })}</h1>
      <p class="note">${t('Hanno lo stesso corpo: guarda i punti.')}</p>
      ${letterOptions(s)}`);
    choices(ctx, s, { onDone: (ok) => ctx.feedback(ok, `${arSpan(s.letter.ch)} ${esc(s.letter.name)}: ${esc(s.letter.sound)}`) });
  },

  'abc-form'(s, ctx) {
    ctx.shell(`
      <h1 class="prompt">${t('Quale lettera è questa?')}</h1>
      <div class="card">${arHtml(s.form, 'big')}<span class="note">${t('forma {form}', { form: esc(s.formName) })}</span></div>
      ${letterOptions(s)}`);
    choices(ctx, s, { onDone: (ok) => ctx.feedback(ok, t('È {letter}, nella forma {form}.', { letter: `${arSpan(s.letter.ch)} ${esc(s.letter.name)}`, form: esc(s.formName) })) });
  },

  'abc-first'(s, ctx) {
    const { item } = s.word;
    ctx.shell(`
      <h1 class="prompt">${t('Ascolta: con quale lettera inizia?')}</h1>
      <div class="card"><span class="it">${esc(item.it)}</span>${ctx.audioButtons()}</div>
      ${letterOptions(s)}`);
    ctx.wireAudio((slow) => audio.play(s.unitId, item, { slow }));
    audio.play(s.unitId, item).catch(() => {});
    choices(ctx, s, { onDone: (ok) => ctx.feedback(ok, `${arSpan(item.ar)} · <i>${esc(item.tr)}</i>`) });
  },

  'abc-read'(s, ctx) {
    const { item } = s.word;
    ctx.shell(`
      <h1 class="prompt">${t('Leggi la parola')}</h1>
      <div class="card">${s.show ? arSpan(s.show, 'big') : arHtml(s.word.word, 'big')}</div>
      ${textOptions(s)}`);
    choices(ctx, s, { onDone: (ok) => {
      audio.play(s.unitId, item).catch(() => {});
      ctx.feedback(ok, `<i>${esc(item.tr)}</i> · ${esc(item.it)}`);
    } });
  },

  'abc-hear'(s, ctx) {
    const { item } = s.word;
    ctx.shell(`
      <h1 class="prompt">${t('Ascolta: quale parola è?')}</h1>
      <div class="card">${ctx.audioButtons()}</div>
      <div class="options single" role="radiogroup" aria-label="${t('Risposte')}">
        ${s.options.map((o) => `<button class="option abc-word-option" type="button" role="radio" aria-checked="false" data-v="${esc(o)}">${arSpan(o)}</button>`).join('')}
      </div>`);
    ctx.wireAudio((slow) => audio.play(s.unitId, item, { slow }));
    audio.play(s.unitId, item).catch(() => {});
    choices(ctx, s, { onDone: (ok) => ctx.feedback(ok, `${arSpan(s.word.word)} · <i>${esc(item.tr)}</i> · ${esc(item.it)}`) });
  },

  // Same letters, different vowel marks: pick the one that matches.
  'abc-vowels'(s, ctx) {
    const { item } = s.word;
    ctx.shell(`
      <h1 class="prompt">${s.hear ? t('Ascolta e scegli le vocali giuste') : t('Quale si legge «{tr}»?', { tr: esc(item.tr.replace(/[?؟]/g, '')) })}</h1>
      <div class="card">${s.hear ? ctx.audioButtons() : `<span class="it">${esc(item.it)}</span>`}</div>
      <div class="options single" role="radiogroup" aria-label="${t('Risposte')}">
        ${s.options.map((o) => `<button class="option abc-word-option abc-vowel-option" type="button" role="radio" aria-checked="false" data-v="${esc(o)}">${arSpan(o)}</button>`).join('')}
      </div>`);
    if (s.hear) {
      ctx.wireAudio((slow) => audio.play(s.unitId, item, { slow }));
      audio.play(s.unitId, item).catch(() => {});
    }
    choices(ctx, s, { onDone: (ok) => {
      if (!s.hear) audio.play(s.unitId, item).catch(() => {});
      ctx.feedback(ok, `${arSpan(s.answer)} · <i>${esc(item.tr)}</i> · ${esc(item.it)}`);
    } });
  },

  'abc-sun'(s, ctx) {
    const { item } = s.word;
    ctx.shell(`
      <h1 class="prompt">${t('Si sente la l dell\'articolo?')}</h1>
      <div class="card">${arHtml(s.word.word, 'big')}<span class="it">${esc(item.it)}</span></div>
      ${textOptions(s)}`);
    choices(ctx, s, { onDone: (ok) => {
      audio.play(s.unitId, item).catch(() => {});
      ctx.feedback(ok, t('Si dice <i>{tr}</i>.', { tr: esc(item.tr) }));
    } });
  },

  'abc-syllable'(s, ctx) {
    ctx.shell(`
      <h1 class="prompt">${t('Come si legge?')}</h1>
      <div class="card">${arSpan(s.text, 'big abc-syl')}</div>
      ${textOptions(s)}`);
    choices(ctx, s, { onDone: (ok) => ctx.feedback(ok, `${arSpan(s.text)} = <i>${esc(s.answer)}</i>: ${t('{letter} con la {sign}.', { letter: esc(s.letter.name), sign: esc(s.sign.name) })}`) });
  },

  'abc-sign'({ sign, letters }, ctx) {
    const ex = letters.filter((l) => l.joins);
    ctx.shell(`
      <h1 class="prompt">${t('Nuovo segno: {name}', { name: esc(sign.name) })}</h1>
      <div class="card">
        ${arSpan(ex[0].ch + sign.ch, 'big abc-syl')}
        <div class="it">${esc(sign.sound)}</div>
        <p class="note">${t('Si scrive con {where}.', { where: esc(sign.where) })}</p>
        <ul class="abc-syl-row" role="list">
          ${ex.map((l) => `<li>${arSpan(l.ch + sign.ch)}<i>${esc(l.key.split(/[ ,(]/)[0] + sign.tr)}</i></li>`).join('')}
        </ul>
      </div>`,
    `<div class="lesson-foot"><button class="btn block" type="button" data-next>${t('Avanti')}</button></div>`);
    ctx.el.querySelector('[data-next]').addEventListener('click', ctx.next);
  },

  // Tap the letters in order; the answer line shows them joined as they are typed.
  'abc-build'(s, ctx) {
    const { item } = s.word;
    const picked = [];
    ctx.shell(`
      <h1 class="prompt">${t('Scrivi la parola')}</h1>
      <div class="panel abc-build-q"><b>${esc(item.it)}</b>${trHtml(item.tr)}<button class="icon-btn" type="button" data-play aria-label="${t('Ascolta')}">${icon('speaker')}</button></div>
      <div class="abc-word-line" aria-live="polite"><span class="ar" lang="ar" dir="rtl"></span><button class="icon-btn" type="button" data-undo aria-label="${t('Cancella l\'ultima lettera')}">${icon('back')}</button></div>
      <div class="tiles abc-tiles" lang="ar">
        ${s.tiles.map((t) => `<button class="tile" type="button" data-i="${t.i}">${esc(t.c)}</button>`).join('')}
      </div>`,
    `<div class="lesson-foot"><button class="btn block" type="button" data-check disabled>${t('Controlla')}</button></div>`);
    const line = ctx.el.querySelector('.abc-word-line .ar');
    const check = ctx.el.querySelector('[data-check]');
    const redraw = () => { line.textContent = picked.map((t) => t.c).join(''); check.disabled = !picked.length; };
    ctx.el.querySelector('[data-play]').addEventListener('click', () => audio.play(s.unitId, item).catch(() => {}));
    ctx.el.querySelector('[data-undo]').addEventListener('click', () => {
      if (ctx.answered || !picked.length) return;
      const t = picked.pop();
      ctx.el.querySelector(`.abc-tiles [data-i="${t.i}"]`).classList.remove('used');
      redraw();
    });
    ctx.el.querySelectorAll('.abc-tiles .tile').forEach((b) => b.addEventListener('click', () => {
      if (ctx.answered || b.classList.contains('used')) return;
      b.classList.add('used');
      picked.push(s.tiles.find((t) => String(t.i) === b.dataset.i));
      redraw();
    }));
    check.addEventListener('click', () => {
      if (!ctx.answer()) return;
      const ok = picked.map((t) => t.c).join('') === s.letters.join('');
      if (!ok) ctx.miss(s);
      audio.play(s.unitId, item).catch(() => {});
      ctx.feedback(ok, `<span class="ar" lang="ar" dir="rtl">${esc(s.word.word)} = ${s.letters.map(esc).join(' + ')}</span> · <i>${esc(item.tr)}</i>`);
    });
  },
};
