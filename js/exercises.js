// Builds the sequence of steps for one lesson from the unit's data.
import { shuffle, sample, distractors, plain } from './util.js';
import { t } from './i18n.js';

export function buildLesson(unit, lessonIndex) {
  const lesson = unit.lessons[lessonIndex];
  const items = lesson.items.map((id) => unit.byId[id]).filter(Boolean);
  const sentences = (lesson.sentences || []).map((id) => unit.sentenceById[id]).filter(Boolean);
  const pool = unit.items;

  const steps = [];
  if (lesson.letters) return withUnit(buildLetterLesson(unit, lesson), unit);
  // 1. Meet each new word, each followed right away by a quick check.
  for (const it of items) {
    steps.push({ type: 'intro', item: it });
    steps.push(listenMeaning(it, pool));
  }
  // 2. Mixed practice.
  const practice = [];
  for (const it of items) practice.push(itToAr(it, pool));
  for (const it of items) practice.push(listenMeaning(it, pool));
  for (const s of sentences) practice.push(buildSentence(s, unit));
  steps.push(...shuffle(practice));
  // 3. Say two of the new words out loud, then compare with the recording.
  for (const it of sample(items, 2)) steps.push({ type: 'speak', item: it });
  return withUnit(steps, unit);
}

// Every step knows its unit, so audio works in mixed sessions such as the level test.
const withUnit = (steps, unit) => steps.map((s) => ({ ...s, unitId: unit.id }));

// Level test: questions drawn from every unit of the level, no new words.
export function buildTest(units, { listen = 6, choose = 6, build = 4, letters = 4 } = {}) {
  const used = new Set();
  const fresh = (list) => {
    const left = list.filter((x) => !used.has(x));
    const x = (left.length ? left : list)[Math.floor(Math.random() * (left.length || list.length))];
    used.add(x);
    return x;
  };
  const steps = [];
  for (const u of shuffle(units).slice(0, listen)) steps.push(withUnit([listenMeaning(fresh(u.items), u.items)], u)[0]);
  for (const u of shuffle(units).slice(0, choose)) steps.push(withUnit([itToAr(fresh(u.items), u.items)], u)[0]);
  const withSentences = units.filter((u) => (u.sentences || []).length);
  for (const u of shuffle(withSentences).slice(0, build)) steps.push(withUnit([buildSentence(fresh(u.sentences), u)], u)[0]);
  const allLetters = units.flatMap((u) => (u.letters || []).filter((l) => l.forms?.length !== 1 ).map((l) => ({ l, u })));
  for (const { l, u } of sample(allLetters, letters)) {
    const others = shuffle(LETTER_SOUNDS.filter((x) => x !== short(l.sound))).slice(0, 3);
    steps.push({ type: 'letter-sound', letter: l, options: shuffle([short(l.sound), ...others]), answer: short(l.sound), unitId: u.id });
  }
  return shuffle(steps);
}

function listenMeaning(item, pool) {
  const wrong = distractors(pool, item, 3).map((x) => x.it);
  return { type: 'listen', item, options: shuffle([item.it, ...wrong]), answer: item.it };
}

function itToAr(item, pool) {
  const wrong = distractors(pool, item, 3);
  return { type: 'choose-ar', item, options: shuffle([item, ...wrong]), answer: item.id };
}

function buildSentence(sentence, unit) {
  const others = unit.items.flatMap((it) => it.ar.split(' ')).filter((w) => !sentence.ar.includes(w));
  const extra = sample([...new Set(others)], 2);
  const tiles = shuffle([...sentence.ar, ...extra]).map((w, i) => ({ i, w }));
  return { type: 'build', sentence, tiles };
}

// ---- Alphabet lessons: each unit teaches 2 to 4 letters ----
const short = (sound) => sound.split(':')[0].trim();

function buildLetterLesson(unit, lesson) {
  const all = unit.letters || [];
  const letters = lesson.letters.map((ch) => all.find((l) => l.ch === ch)).filter(Boolean);
  const steps = [];
  for (const l of letters) {
    const example = l.example ? unit.byId[l.example] : null;
    steps.push({ type: 'letter', letter: l, example });
  }
  const practice = [];
  for (const l of letters) {
    const others = shuffle(LETTER_SOUNDS.filter((x) => x !== short(l.sound))).slice(0, 3);
    practice.push({ type: 'letter-sound', letter: l, options: shuffle([short(l.sound), ...others]), answer: short(l.sound) });
    const has = (it) => plain(it.ar).includes(l.ch); // the words carry vowel marks
    const withIt = unit.items.filter(has);
    const without = unit.items.filter((it) => !has(it));
    if (withIt.length && without.length >= 3) {
      const right = withIt[Math.floor(Math.random() * withIt.length)];
      practice.push({ type: 'letter-spot', letter: l, options: shuffle([right, ...sample(without, 3)]), answer: right.id });
    }
  }
  steps.push(...shuffle(practice));
  return steps;
}

// Written exactly like the start of each letter's `sound` in the unit files,
// in every language, so the right answer is never offered twice.
const LETTER_SOUNDS = ['m', t('r (arrotata, come in italiano)'), '7', t('a lunga'), 'n', 's', t('w oppure u lunga'), 't', t('y oppure i lunga'), 'b', 'kh', 'j', '2', t('h leggera, aspirata'), 'sh', 'l', '3', 'gh', 'd', 'k', 'f', t('s enfatica, più profonda'), 'z'];

// The four written forms of a letter, using the joining stroke (tatweel).
export function letterForms(l) {
  const T = '\u0640';
  if (l.forms) return l.forms;
  return l.joins
    ? [l.ch, l.ch + T, T + l.ch + T, T + l.ch]
    : [l.ch, T + l.ch];
}
