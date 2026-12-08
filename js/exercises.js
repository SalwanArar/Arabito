// Builds the sequence of steps for one lesson from the unit's data.
import { shuffle, sample, distractors } from './util.js';

export function buildLesson(unit, lessonIndex) {
  const lesson = unit.lessons[lessonIndex];
  const items = lesson.items.map((id) => unit.byId[id]).filter(Boolean);
  const sentences = (lesson.sentences || []).map((id) => unit.sentenceById[id]).filter(Boolean);
  const pool = unit.items;

  const steps = [];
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
  return steps;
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
