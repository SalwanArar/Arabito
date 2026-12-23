// Builds the steps of an Alfabeto lesson or module quiz from letters.json.
// Words come from the A1 units (they have Amina's audio) and are used only
// once every letter in them has been taught.
import { getCourse, getUnit } from './data.js';
import { shuffle, sample } from './util.js';
import { t, pick } from './i18n.js';
import { readingGuide } from './reading-guide.js';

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
const FORM_NAMES = [t('isolata'), t('iniziale'), t('centrale'), t('finale')];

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
  return { type: 'abc-form', letter: l, form: f[k], formName: f.length === 4 ? FORM_NAMES[k] : FORM_NAMES[3], options: shuffle([l, ...others]), answer: l.id };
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

function readQ(w, words, withMarks = false) {
  const wrong = sample(words.filter((x) => x.item.tr !== w.item.tr), 3).map((x) => x.item.tr);
  const show = withMarks ? w.item.ar.replace(/[؟?]/g, '') : w.word;
  return { type: 'abc-read', word: w, show, options: shuffle([w.item.tr, ...wrong]), answer: w.item.tr, unitId: w.unitId };
}

// Hear a word, pick how it is written.
function hearQ(w, words) {
  const wrong = sample(words.filter((x) => x.word !== w.word && Math.abs(x.word.length - w.word.length) <= 2), 3);
  return { type: 'abc-hear', word: w, options: shuffle([w, ...wrong]).map((x) => x.word), answer: w.word, unitId: w.unitId };
}

// The article: is the l of ال heard (moon letter) or does the next letter double (sun letter)?
function sunQ(w) {
  const moon = /^el\b/.test(w.item.tr);
  const yes = t('Sì, si sente'), no = t('No, la lettera dopo raddoppia');
  return { type: 'abc-sun', word: w, options: [yes, no], answer: moon ? yes : no, unitId: w.unitId };
}

function syllableQ(abc, l, signs) {
  const s = signs[Math.floor(Math.random() * signs.length)];
  const base = l.key.split(/[ ,(]/)[0];
  const opts = signs.map((x) => base + x.tr);
  return { type: 'abc-syllable', letter: l, sign: s, text: l.ch + s.ch, options: shuffle(opts), answer: base + s.tr };
}

// ---- Vowel marks (harakat) practice: module "Leggi con le vocali" ----
const SHORT = ['\u064E', '\u0650', '\u064F']; // fatha, kasra, damma
const shortCount = (ar) => [...ar].filter((c) => SHORT.includes(c)).length;

// Wrong versions of a vowelled word: the same letters with one or two short
// vowels swapped, so only the marks tell them apart.
export function vowelVariants(ar, n = 3) {
  const chars = [...ar];
  const at = chars.map((c, i) => (SHORT.includes(c) ? i : -1)).filter((i) => i >= 0);
  const out = new Set();
  for (let tries = 0; out.size < n && tries < 60; tries++) {
    const v = chars.slice();
    for (const i of sample(at, at.length > 2 && Math.random() < 0.5 ? 2 : 1)) {
      v[i] = sample(SHORT.filter((c) => c !== chars[i]), 1)[0];
    }
    const w = v.join('');
    if (w !== ar) out.add(w);
  }
  return [...out];
}

const clean = (ar) => ar.replace(/[؟?]/g, '').trim();
function vowelsQ(w, withAudio) {
  const right = clean(w.item.ar);
  const wrong = vowelVariants(right);
  if (wrong.length < 2) return null;
  return { type: 'abc-vowels', word: w, hear: withAudio, options: shuffle([right, ...wrong]), answer: right, unitId: w.unitId };
}

async function harakatSteps(abc, kind) {
  const words = await a1Words();
  const marked = shuffle(words.filter((w) => shortCount(w.item.ar) >= 2));
  const steps = [];
  if (kind === 'harakat-syl') {
    const signs = ['fatha', 'kasra', 'damma', 'sukun'].map((id) => abc.signs.find((x) => x.id === id));
    steps.push({ type: 'abc-info', title: t('Le vocali sulle lettere'), html: pick({ it: `
      <p>Ogni consonante può avere sopra o sotto un segno: <b>fatha</b> (a), <b>kasra</b> (i), <b>damma</b> (u), oppure il <b>sukun</b>, che la lascia senza vocale.</p>
      <div class="abc-demo" aria-hidden="true"><span class="ar">بَ بِ بُ بْ</span></div>
      <p class="note">ba, bi, bu, b. A Damasco la kasra spesso suona come una e, e la damma come una o.</p>`, nl: `
      <p>Bij elke medeklinker kan boven of onder een teken staan: <b>fatha</b> (a), <b>kasra</b> (i), <b>damma</b> (u, dus oe), of de <b>sukun</b>, die zegt dat er geen klinker volgt.</p>
      <div class="abc-demo" aria-hidden="true"><span class="ar">بَ بِ بُ بْ</span></div>
      <p class="note">ba, bi, bu, b. In Damascus klinkt de kasra vaak als een e en de damma als een o.</p>` }) });
    const ls = abc.order.map((id) => abc.byId[id]).filter((l) => l.joins && l.key);
    for (const l of sample(ls, 10)) steps.push(syllableQ(abc, l, signs));
    return steps;
  }
  if (kind === 'harakat-read') {
    for (const w of marked.slice(0, 6)) { const q = vowelsQ(w, false); if (q) steps.push(q); }
    for (const w of marked.slice(6, 9)) steps.push(readQ(w, words, true));
    return shuffle(steps);
  }
  if (kind === 'harakat-hear') {
    for (const w of marked.slice(0, 8)) { const q = vowelsQ(w, true); if (q) steps.push(q); }
    const ex = marked.find((w) => w.item.ar.length < 10);
    if (ex) steps.push({ type: 'speak', item: ex.item, unitId: ex.unitId });
    return steps;
  }
  // Mixed review: syllables, reading and listening.
  const signs = ['fatha', 'kasra', 'damma', 'sukun', 'shadda'].map((id) => abc.signs.find((x) => x.id === id)).filter((x) => x.tr || x.id === 'sukun');
  const ls = abc.order.map((id) => abc.byId[id]).filter((l) => l.joins && l.key);
  for (const l of sample(ls, 3)) steps.push(syllableQ(abc, l, signs));
  for (const [k, w] of marked.slice(0, 6).entries()) { const q = vowelsQ(w, k % 2 === 1); if (q) steps.push(q); }
  for (const w of marked.slice(6, 8)) steps.push(readQ(w, words, true));
  return shuffle(steps);
}

// Words that use only taught letters; prefer those with a new letter in them.
async function usableWords(abc, known, fresh = []) {
  const chars = new Set(known.flatMap((id) => [...abc.byId[id].ch]));
  if (known.includes('hamza')) for (const c of 'أإؤئآ') chars.add(c);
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
    if (les.signs.includes('shadda')) {
      const words = await a1Words();
      const marked = shuffle(words.filter((w) => w.item.ar.includes('\u0651')));
      for (const w of marked.slice(0, 3)) steps.push(readQ(w, words, true));
      const tan = words.find((w) => w.item.ar.includes('\u064B'));
      if (tan) steps.push(readQ(tan, words, true));
      steps.push({ type: 'abc-check', prompt: t('Cosa fa la shadda?'), options: [t('Raddoppia la consonante'), t('Allunga la vocale'), t('Toglie la vocale')], answer: t('Raddoppia la consonante'), explain: t('سكّر = sukkar: la k si sente due volte.') });
      return steps;
    }
    if (les.signs.includes('sukun')) {
      steps.push({ type: 'abc-info', title: t('Le vocali lunghe'), html: longVowelsHtml() });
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

  if (les.kind?.startsWith('harakat')) return harakatSteps(abc, les.kind);
  if (les.kind === 'review') return reviewSteps(abc, m.letters, known, 0.6);
  if (les.kind === 'reading') return readingSteps(abc, les);

  const fresh = les.letters.map((id) => abc.byId[id]);
  const steps = [];
  for (const l of fresh) {
    steps.push({ type: 'abc-letter', letter: l });
    steps.push(soundQ(abc, l, known));
    steps.push({ type: 'abc-trace', letter: l, form: 'iso', mode: 'guide' });
  }
  if (les.info) steps.push(...INFO[les.info]());
  const { all, preferred } = await usableWords(abc, known, les.letters);
  const practice = [];
  const many = fresh.length > 2;
  if (les.info === 'article') {
    const words = await a1Words();
    for (const w of shuffle(words.filter((x) => x.word.startsWith('ال'))).slice(0, 4)) practice.push(sunQ(w));
  }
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

// Module 9: read real words from a group of A1 units.
async function readingSteps(abc, les) {
  const words = await a1Words();
  const pool = shuffle(words.filter((w) => les.units.includes(w.unitId) && w.word.length >= 2));
  const steps = [];
  for (const w of pool.slice(0, 3)) steps.push(readQ(w, words));
  for (const w of pool.slice(3, 6)) steps.push(hearQ(w, words));
  if (pool[6]) steps.push(buildQ(pool[6], abc.sequence, abc));
  if (pool[7]) steps.push({ type: 'abc-trace', word: pool[7], mode: 'guide', unitId: pool[7].unitId });
  const ex = pool.find((w) => w.item.ar.length < 8) || pool[0];
  const out = shuffle(steps);
  if (ex) out.push({ type: 'speak', item: ex.item, unitId: ex.unitId });
  return out;
}

// Final alphabet test: 20 questions over every letter, writing included.
export async function buildAbcTest(abc) {
  const all = abc.sequence;
  const ls = all.map((id) => abc.byId[id]);
  const words = await a1Words();
  const steps = [];
  for (const l of sample(ls.filter((l) => abc.order.includes(l.id)), 6)) steps.push(soundQ(abc, l, abc.order));
  for (const l of shuffle(ls)) { if (steps.length >= 9) break; const q = familyQ(abc, l, all); if (q) steps.push(q); }
  for (const l of sample(ls.filter((l) => l.joins), 3)) steps.push(formQ(abc, l, abc.order));
  const ws = shuffle(words.filter((w) => w.word.length >= 3 && w.word.length <= 6));
  for (const w of ws.slice(0, 3)) steps.push(hearQ(w, words));
  for (const w of ws.slice(3, 5)) steps.push(readQ(w, words));
  steps.push(buildQ(ws[5], all, abc));
  for (const l of sample(ls.filter((l) => abc.order.includes(l.id)), 2)) steps.push({ type: 'abc-trace', letter: l, form: 'iso', mode: 'free' });
  return shuffle(steps).slice(0, 20);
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
  const guide = readingGuide();
  return [
    { type: 'abc-info', title: t('Da destra a sinistra'), html: pick({ it: `
      <p>L'arabo si scrive e si legge <b>da destra a sinistra</b>. Anche il libro si apre «al contrario».</p>
      <div class="abc-demo" aria-hidden="true"><span class="ar">مرحبا</span><span class="abc-demo-arrow">←</span></div>
      <p class="note">مرحبا = <i>mar7aba</i>, ciao. La prima lettera è a destra.</p>`, nl: `
      <p>Arabisch schrijf en lees je <b>van rechts naar links</b>. Ook een boek sla je dus «andersom» open.</p>
      <div class="abc-demo" aria-hidden="true"><span class="ar">مرحبا</span><span class="abc-demo-arrow">←</span></div>
      <p class="note">مرحبا = <i>mar7aba</i>, hallo. De eerste letter staat rechts.</p>` }) },
    { type: 'abc-info', title: t('Le lettere si legano'), html: pick({ it: `
      <p>Come nel corsivo, le lettere di una parola si <b>legano</b> tra loro. Per questo cambiano un po' forma.</p>
      <div class="abc-demo" aria-hidden="true"><span class="ar abc-split">ب ي ت</span><span class="abc-demo-arrow">→</span><span class="ar">بيت</span></div>
      <p class="note">ب + ي + ت = بيت, <i>bet</i>, casa.</p>`, nl: `
      <p>Net als bij schoonschrift zitten de letters van een woord <b>aan elkaar vast</b>. Daardoor verandert hun vorm een beetje.</p>
      <div class="abc-demo" aria-hidden="true"><span class="ar abc-split">ب ي ت</span><span class="abc-demo-arrow">→</span><span class="ar">بيت</span></div>
      <p class="note">ب + ي + ت = بيت, <i>bet</i>, huis.</p>` }) },
    { type: 'abc-info', title: t('Quattro forme'), html: pick({ it: `
      <p>Quasi ogni lettera ha <b>quattro forme</b>: da sola, all'inizio, in mezzo e alla fine della parola. Il corpo resta lo stesso: cambia solo il pezzo che la lega alle altre.</p>
      <ul class="abc-forms abc-forms-mini" role="list" aria-hidden="true"><li><span class="ar">ب</span><small>isolata</small></li><li><span class="ar">بـ</span><small>iniziale</small></li><li><span class="ar">ـبـ</span><small>centrale</small></li><li><span class="ar">ـب</span><small>finale</small></li></ul>
      <p>Sei lettere, <span class="ar">ا د ذ ر ز و</span>, non si legano a quella dopo: la parola continua staccata.</p>`, nl: `
      <p>Bijna elke letter heeft <b>vier vormen</b>: los, aan het begin, in het midden en aan het eind van een woord. De basis blijft gelijk: alleen het stukje dat de letter met de andere verbindt, verandert.</p>
      <ul class="abc-forms abc-forms-mini" role="list" aria-hidden="true"><li><span class="ar">ب</span><small>los</small></li><li><span class="ar">بـ</span><small>begin</small></li><li><span class="ar">ـبـ</span><small>midden</small></li><li><span class="ar">ـب</span><small>eind</small></li></ul>
      <p>Zes letters, <span class="ar">ا د ذ ر ز و</span>, zitten nooit vast aan de volgende letter: daar gaat het woord los verder.</p>` }) },
    { type: 'abc-info', title: t('I punti contano'), html: pick({ it: `
      <p>Molte lettere hanno lo <b>stesso corpo</b> e si distinguono solo per i punti: quanti sono e se stanno sopra o sotto.</p>
      <div class="abc-demo" aria-hidden="true"><span class="ar">ب ت ث</span></div>
      <p class="note">Un punto sotto: b. Due sopra: t. Tre sopra: th.</p>`, nl: `
      <p>Veel letters hebben <b>dezelfde basis</b> en verschillen alleen door de punten: hoeveel het er zijn, en of ze boven of onder staan.</p>
      <div class="abc-demo" aria-hidden="true"><span class="ar">ب ت ث</span></div>
      <p class="note">Eén punt onder: b. Twee boven: t. Drie boven: th.</p>` }) },
    { type: 'abc-info', title: t('E le vocali?'), html: pick({ it: `
      <p>Si scrivono le consonanti e le vocali lunghe. Le <b>vocali brevi</b> sono piccoli segni sopra o sotto la lettera, e di solito non si scrivono: si imparano con la parola.</p>
      <div class="abc-demo" aria-hidden="true"><span class="ar">بَ بِ بُ</span></div>
      <p class="note">ba, bi, bu. Li vedrai nel primo modulo.</p>`, nl: `
      <p>Medeklinkers en lange klinkers schrijf je op. <b>Korte klinkers</b> zijn kleine tekens boven of onder de letter, en meestal laat men ze weg: je leert ze samen met het woord.</p>
      <div class="abc-demo" aria-hidden="true"><span class="ar">بَ بِ بُ</span></div>
      <p class="note">ba, bi, bu. Je ziet ze in de eerste module.</p>` }) },
    { type: 'abc-check', prompt: t('Da che parte inizia una parola araba?'), options: [t('Da destra'), t('Da sinistra')], answer: t('Da destra'), explain: t('Si legge da destra a sinistra.') },
    ...(guide ? [{ type: 'abc-info', ...guide }] : []),
  ];
}

function longVowelsHtml() {
  return pick({ it: `
    <p>Le vocali lunghe si scrivono con una lettera: <span class="ar">ا</span> per a, <span class="ar">و</span> per u, <span class="ar">ي</span> per i.</p>
    <div class="abc-demo" aria-hidden="true"><span class="ar">بَا بُو بِي</span></div>
    <p class="note">ba, bu, bi lunghe. Nelle parole vere il sukun e le vocali brevi di solito non si scrivono: باب = <i>bab</i>, porta.</p>`, nl: `
    <p>Lange klinkers schrijf je met een letter: <span class="ar">ا</span> voor aa, <span class="ar">و</span> voor oe, <span class="ar">ي</span> voor ie.</p>
    <div class="abc-demo" aria-hidden="true"><span class="ar">بَا بُو بِي</span></div>
    <p class="note">Lange ba, bu en bi. In echte woorden laat men de sukun en de korte klinkers meestal weg: باب = <i>bab</i>, deur.</p>` });
}

// ---- Extra explanations inside letter lessons ----
const INFO = {
  hamza: () => [{ type: 'abc-info', title: t('Dove sta la hamza'), html: pick({ it: `
    <p>La hamza è un piccolo colpo di gola. Da sola si scrive <span class="ar">ء</span>, ma di solito sta sopra o sotto un'altra lettera, che le fa da «sedia»:</p>
    <div class="abc-demo" aria-hidden="true"><span class="ar">أ إ ؤ ئ</span></div>
    <p><span class="ar">أ</span> all'inizio con a o u: <span class="ar">أنا</span> = <i>ana</i>, io. <span class="ar">إ</span> all'inizio con i: <span class="ar">إمّي</span> = <i>immi</i>, mia madre.</p>
    <p class="note">A Damasco la hamza in mezzo alla parola spesso sparisce o diventa una y.</p>`, nl: `
    <p>De hamza is een korte stop in de keel, zoals in «be-amen». Los schrijf je <span class="ar">ء</span>, maar meestal staat hij boven of onder een andere letter, zijn «stoel»:</p>
    <div class="abc-demo" aria-hidden="true"><span class="ar">أ إ ؤ ئ</span></div>
    <p><span class="ar">أ</span> aan het begin met a of u: <span class="ar">أنا</span> = <i>ana</i>, ik. <span class="ar">إ</span> aan het begin met i: <span class="ar">إمّي</span> = <i>immi</i>, mijn moeder.</p>
    <p class="note">In Damascus valt de hamza midden in een woord vaak weg, of hij wordt een y (Nederlandse j).</p>` }) }],
  article: () => [{ type: 'abc-info', title: t("L'articolo ال"), html: pick({ it: `
    <p><span class="ar">ال</span> vuol dire «il, la, lo» e si attacca alla parola. Davanti a metà delle lettere la <b>l si sente</b> (lettere «lunari»), davanti alle altre <b>sparisce</b> e la lettera dopo si raddoppia (lettere «solari»).</p>
    <div class="abc-demo" aria-hidden="true"><span class="ar">اليوم</span><span class="abc-demo-arrow">·</span><span class="ar">الصبح</span></div>
    <p class="note"><span class="ar">اليوم</span> = <i>el yom</i>, oggi: la l si sente. <span class="ar">الصبح</span> = <i>es sube7</i>, la mattina: la l sparisce.</p>
    <p>Lettere solari: <span class="ar">ت ث د ذ ر ز س ش ص ض ط ظ ل ن</span></p>`, nl: `
    <p><span class="ar">ال</span> betekent «de» of «het» en zit vast aan het woord. Voor de helft van de letters <b>hoor je de l</b> («maanletters»), voor de andere <b>valt hij weg</b> en wordt de volgende letter dubbel («zonletters»).</p>
    <div class="abc-demo" aria-hidden="true"><span class="ar">اليوم</span><span class="abc-demo-arrow">·</span><span class="ar">الصبح</span></div>
    <p class="note"><span class="ar">اليوم</span> = <i>el yom</i>, vandaag: je hoort de l. <span class="ar">الصبح</span> = <i>es sube7</i>, de ochtend: de l valt weg.</p>
    <p>Zonletters: <span class="ar">ت ث د ذ ر ز س ش ص ض ط ظ ل ن</span></p>` }) }],
};
