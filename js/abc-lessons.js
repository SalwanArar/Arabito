// Builds the steps of an Alfabeto lesson or module quiz from letters.json.
// Words come from the A1 units (they have Amina's audio) and are used only
// once every letter in them has been taught.
import { getCourse, getUnit } from './data.js';
import { shuffle, sample } from './util.js';

const MARKS = /[ً-ْٰ؟?]/g;
const bare = (ar) => ar.replace(MARKS, '').trim();

let wordsP = null;
// Every one-word A1 item, with its unit so the clip can be played.
export function a1Words() {
  if (!wordsP) {
    wordsP = getCourse('A1').then((c) => Promise.all(c.units.filter((u) => u.file).map((u) => getUnit(u.id))))
      .then((units) => {
        const seen = new Set();
        const out = [];
        for (const u of units.filter(Boolean)) {
          for (const it of u.items) {
            const w = bare(it.ar);
            if (!w || w.includes(' ') || seen.has(w)) continue;
            seen.add(w);
            out.push({ unitId: u.id, item: it, word: w });
          }
        }
        return out;
      }).catch((e) => { wordsP = null; throw e; });
  }
  return wordsP;
}

// Letters taught up to and including lesson li of module m, in order.
export function lettersUpTo(abc, moduleId, li) {
  const out = [];
  for (const m of abc.modules) {
    for (const [i, les] of (m.lessons || []).entries()) {
      out.push(...(les.letters || []));
      if (m.id === moduleId && i === li) return out;
    }
  }
  return out;
}

const familyOf = (abc, id) => abc.families.find((f) => f.includes(id)) || [id];
const FORM_NAMES = ['isolata', 'iniziale', 'centrale', 'finale'];

export function forms(l) {
  const T = 'ـ';
  if (l.forms) return l.forms;
  return l.joins ? [l.ch, l.ch + T, T + l.ch + T, T + l.ch] : [l.ch, T + l.ch];
}

// ---- Single questions ----
function soundQ(abc, l, pool) {
  const others = sample(pool.filter((id) => id !== l.id && abc.byId[id].key !== l.key), 3).map((id) => abc.byId[id].key);
  const fill = sample(abc.order.filter((id) => id !== l.id && !pool.includes(id)), 3 - others.length).map((id) => abc.byId[id].key);
  return { type: 'abc-sound', letter: l, options: shuffle([l.key, ...others, ...fill]), answer: l.key };
}

// "Which letter makes this sound?" among letters with the same body: the dots decide.
function familyQ(abc, l, known) {
  const fam = familyOf(abc, l.id).filter((id) => known.includes(id));
  if (fam.length < 2) return null;
  return { type: 'abc-family', letter: l, options: shuffle(fam.map((id) => abc.byId[id])), answer: l.id };
}

// A joined form of the letter: which letter is it?
function formQ(abc, l, known) {
  const f = forms(l);
  if (f.length < 2) return null;
  const k = 1 + Math.floor(Math.random() * (f.length - 1));
  const others = sample(known.filter((id) => id !== l.id), 3).map((id) => abc.byId[id]);
  return { type: 'abc-form', letter: l, form: f[k], formName: f.length === 4 ? FORM_NAMES[k] : 'finale', options: shuffle([l, ...others]), answer: l.id };
}

// Hear a word (real clip) and pick the letter it starts with.
function firstQ(abc, l, known, words) {
  const w = shuffle(words).find((x) => x.word.startsWith(l.ch));
  if (!w) return null;
  const others = sample(known.filter((id) => id !== l.id && !familyOf(abc, l.id).includes(id)), 3).map((id) => abc.byId[id]);
  if (others.length < 2) return null;
  return { type: 'abc-first', letter: l, word: w, options: shuffle([l, ...others]), answer: l.id, unitId: w.unitId };
}

function buildQ(w, known, abc) {
  const letters = [...w.word];
  const pool = known.map((id) => abc.byId[id].ch).filter((c) => !letters.includes(c));
  const extra = sample(pool, Math.min(3, Math.max(2, 6 - letters.length)));
  const tiles = shuffle([...letters, ...extra]).map((c, i) => ({ i, c }));
  return { type: 'abc-build', word: w, letters, tiles, unitId: w.unitId };
}

function readQ(w, words) {
  const wrong = sample(words.filter((x) => x.item.tr !== w.item.tr), 3).map((x) => x.item.tr);
  return { type: 'abc-read', word: w, options: shuffle([w.item.tr, ...wrong]), answer: w.item.tr, unitId: w.unitId };
}

function syllableQ(abc, l, signs) {
  const s = signs[Math.floor(Math.random() * signs.length)];
  const base = l.key.split(/[ ,(]/)[0];
  const opts = signs.map((x) => base + x.tr);
  return { type: 'abc-syllable', letter: l, sign: s, text: l.ch + s.ch, options: shuffle(opts), answer: base + s.tr };
}

// Words that use only taught letters; prefer those with a new letter in them.
async function usableWords(abc, known, fresh = []) {
  const chars = new Set(known.map((id) => abc.byId[id].ch));
  const all = (await a1Words()).filter((w) => [...w.word].every((c) => chars.has(c)));
  const freshCh = fresh.map((id) => abc.byId[id].ch);
  const withNew = all.filter((w) => freshCh.some((c) => w.word.includes(c)));
  return { all, preferred: withNew.length ? withNew : all };
}

const exampleItem = async (l) => {
  for (const e of l.examples || []) {
    if (!e.unit) continue;
    const unit = await getUnit(e.unit).catch(() => null);
    if (unit?.byId[e.id]) return { unitId: e.unit, item: unit.byId[e.id] };
  }
  return null;
};

// ---- Lessons ----
export async function buildAbcLesson(abc, moduleId, li) {
  const m = abc.modules.find((x) => x.id === moduleId);
  const les = m.lessons[li];
  const known = lettersUpTo(abc, moduleId, li);

  if (les.kind === 'intro') return introSteps();

  if (les.signs) {
    const signs = les.signs.map((id) => abc.signs.find((s) => s.id === id));
    const steps = signs.map((s) => ({ type: 'abc-sign', sign: s, letters: known.slice(0, 3).map((id) => abc.byId[id]) }));
    if (les.signs.includes('sukun')) {
      steps.push({ type: 'abc-info', title: 'Le vocali lunghe', html: longVowelsHtml() });
      const { all } = await usableWords(abc, known);
      const ws = shuffle(all).slice(0, 4);
      for (const w of ws.slice(0, 2)) steps.push(readQ(w, all));
      for (const w of ws.slice(2, 4)) steps.push(buildQ(w, known, abc));
    } else {
      const consonants = known.map((id) => abc.byId[id]).filter((l) => l.joins);
      for (const l of sample(consonants, 6)) steps.push(syllableQ(abc, l, signs));
    }
    return steps;
  }

  if (les.kind === 'review') return reviewSteps(abc, m.letters, known, 0.6);

  const fresh = les.letters.map((id) => abc.byId[id]);
  const steps = [];
  for (const l of fresh) {
    steps.push({ type: 'abc-letter', letter: l });
    steps.push(soundQ(abc, l, known));
    steps.push({ type: 'abc-trace', letter: l, form: 'iso', mode: 'guide' });
  }
  const { all, preferred } = await usableWords(abc, known, les.letters);
  const practice = [];
  const many = fresh.length > 2;
  for (const [k, l] of fresh.entries()) {
    const q = shuffle([formQ(abc, l, known), familyQ(abc, l, known), firstQ(abc, l, known, await a1Words())].filter(Boolean));
    practice.push(...q.slice(0, many ? 1 : 2));
    // Write a joined form too, or the isolated one from memory.
    const joined = l.joins ? ['ini', 'med', 'fin'][k % 3] : 'fin';
    practice.push({ type: 'abc-trace', letter: l, form: joined, mode: 'guide' });
    if (!many && k === 0) practice.push({ type: 'abc-trace', letter: l, form: 'iso', mode: 'start' });
  }
  const ws = shuffle(preferred);
  if (ws[0]) practice.push(buildQ(ws[0], known, abc));
  if (ws[1] && all.length >= 4) practice.push(readQ(ws[1], all));
  steps.push(...shuffle(practice));
  const ex = await exampleItem(fresh[0]);
  if (ex) steps.push({ type: 'speak', item: ex.item, unitId: ex.unitId });
  return steps;
}

async function reviewSteps(abc, moduleLetters, known, share = 1, withWriting = true) {
  const ls = moduleLetters.map((id) => abc.byId[id]);
  const steps = [];
  for (const l of sample(ls, Math.max(2, Math.round(ls.length * share)))) steps.push(soundQ(abc, l, known));
  for (const l of sample(ls, 2)) { const q = formQ(abc, l, known); if (q) steps.push(q); }
  for (const l of sample(ls, 2)) { const q = familyQ(abc, l, known); if (q) steps.push(q); }
  const { all, preferred } = await usableWords(abc, known, moduleLetters);
  const ws = shuffle(preferred);
  for (const w of ws.slice(0, 2)) steps.push(buildQ(w, known, abc));
  if (all.length >= 4) for (const w of ws.slice(2, 4)) steps.push(readQ(w, all));
  if (withWriting) {
    for (const l of sample(ls, 2)) steps.push({ type: 'abc-trace', letter: l, form: 'iso', mode: 'free' });
    if (ws[4] || ws[0]) steps.push({ type: 'abc-trace', word: ws[4] || ws[0], mode: 'guide', unitId: (ws[4] || ws[0]).unitId });
  }
  return shuffle(steps);
}

// Module quiz: 8 questions on the module's letters, nothing comes back.
export async function buildAbcQuiz(abc, moduleId) {
  const m = abc.modules.find((x) => x.id === moduleId);
  const last = m.lessons.length - 1;
  const known = lettersUpTo(abc, moduleId, last);
  const steps = await reviewSteps(abc, m.letters, known, 1, false);
  for (const l of m.letters.map((id) => abc.byId[id])) {
    const q = firstQ(abc, l, known, await a1Words());
    if (q) steps.push(q);
  }
  return shuffle(steps).slice(0, 8);
}

// ---- Module 0: how Arabic writing works ----
function introSteps() {
  return [
    { type: 'abc-info', title: 'Da destra a sinistra', html: `
      <p>L'arabo si scrive e si legge <b>da destra a sinistra</b>. Anche il libro si apre «al contrario».</p>
      <div class="abc-demo" aria-hidden="true"><span class="ar">مرحبا</span><span class="abc-demo-arrow">←</span></div>
      <p class="note">مرحبا = <i>mar7aba</i>, ciao. La prima lettera è a destra.</p>` },
    { type: 'abc-info', title: 'Le lettere si legano', html: `
      <p>Come nel corsivo, le lettere di una parola si <b>legano</b> tra loro. Per questo cambiano un po' forma.</p>
      <div class="abc-demo" aria-hidden="true"><span class="ar abc-split">ب ي ت</span><span class="abc-demo-arrow">→</span><span class="ar">بيت</span></div>
      <p class="note">ب + ي + ت = بيت, <i>bet</i>, casa.</p>` },
    { type: 'abc-info', title: 'Quattro forme', html: `
      <p>Quasi ogni lettera ha <b>quattro forme</b>: da sola, all'inizio, in mezzo e alla fine della parola. Il corpo resta lo stesso: cambia solo il pezzo che la lega alle altre.</p>
      <ul class="abc-forms abc-forms-mini" role="list" aria-hidden="true"><li><span class="ar">ب</span><small>isolata</small></li><li><span class="ar">بـ</span><small>iniziale</small></li><li><span class="ar">ـبـ</span><small>centrale</small></li><li><span class="ar">ـب</span><small>finale</small></li></ul>
      <p>Sei lettere, <span class="ar">ا د ذ ر ز و</span>, non si legano a quella dopo: la parola continua staccata.</p>` },
    { type: 'abc-info', title: 'I punti contano', html: `
      <p>Molte lettere hanno lo <b>stesso corpo</b> e si distinguono solo per i punti: quanti sono e se stanno sopra o sotto.</p>
      <div class="abc-demo" aria-hidden="true"><span class="ar">ب ت ث</span></div>
      <p class="note">Un punto sotto: b. Due sopra: t. Tre sopra: th.</p>` },
    { type: 'abc-info', title: 'E le vocali?', html: `
      <p>Si scrivono le consonanti e le vocali lunghe. Le <b>vocali brevi</b> sono piccoli segni sopra o sotto la lettera, e di solito non si scrivono: si imparano con la parola.</p>
      <div class="abc-demo" aria-hidden="true"><span class="ar">بَ بِ بُ</span></div>
      <p class="note">ba, bi, bu. Li vedrai nel primo modulo.</p>` },
    { type: 'abc-check', prompt: 'Da che parte inizia una parola araba?', options: ['Da destra', 'Da sinistra'], answer: 'Da destra', explain: 'Si legge da destra a sinistra.' },
  ];
}

function longVowelsHtml() {
  return `
    <p>Le vocali lunghe si scrivono con una lettera: <span class="ar">ا</span> per a, <span class="ar">و</span> per u, <span class="ar">ي</span> per i.</p>
    <div class="abc-demo" aria-hidden="true"><span class="ar">بَا بُو بِي</span></div>
    <p class="note">ba, bu, bi lunghe. Nelle parole vere il sukun e le vocali brevi di solito non si scrivono: باب = <i>bab</i>, porta.</p>`;
}
