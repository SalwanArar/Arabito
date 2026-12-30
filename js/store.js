// Learner progress, saved on the device (localStorage). Every record carries
// a timestamp so a backup code from another device can be merged without
// losing work.
import { today, daysBetween } from './util.js';

const KEY = 'arabito.progress.v1';
const listeners = new Set();

// Languages the app speaks. A first visit follows the browser; progress saved
// before Dutch existed stays Italian, whatever the browser says.
const SPOKEN = ['it', 'nl'];
const browserLang = () => (navigator.languages || [navigator.language || ''])
  .map((l) => l.slice(0, 2).toLowerCase()).find((l) => SPOKEN.includes(l)) || 'it';

const blank = () => ({
  v: 1,
  units: {},     // unitId -> { done: number of lessons finished, t }
  cards: {},     // "unitId/itemId" -> { box: 0..5, due: 'YYYY-MM-DD', t }
  streak: { count: 0, last: null, t: 0 },
  settings: { showTr: true, lang: browserLang(), t: 0 },
  tests: {},     // level -> { best: percent, passed: bool, t }
  abc: { letters: {}, lessons: {}, quiz: {} }, // Alfabeto: letterId -> { seen, t }; moduleId -> { done, t }; moduleId -> { best, passed, t }
  guide: { seen: false, t: 0 }, // the how-to-use guide; outside settings so opening it never makes them look newer than a backup's
  updatedAt: 0,
});

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = { ...blank(), ...JSON.parse(raw) };
      s.abc = { ...blank().abc, ...s.abc };
      s.settings = { lang: 'it', ...s.settings };
      return s;
    }
  } catch { /* private mode or corrupt data: start fresh */ }
  return blank();
}

let state = load();

function save({ silent = false } = {}) {
  state.updatedAt = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
  if (!silent) listeners.forEach((fn) => fn(state));
}

export const get = () => state;
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

// ---- Lessons and units ----
export const lessonsDone = (unitId) => state.units[unitId]?.done ?? 0;

export function completeLesson(unitId, lessonIndex) {
  const cur = lessonsDone(unitId);
  if (lessonIndex + 1 > cur) state.units[unitId] = { done: lessonIndex + 1, t: Date.now() };
  bumpStreak();
  save();
}

// ---- Streak ----
function bumpStreak() {
  const d = today();
  const s = state.streak;
  if (s.last === d) return;
  s.count = s.last && daysBetween(s.last, d) === 1 ? s.count + 1 : 1;
  s.last = d;
  s.t = Date.now();
}

export function streak() {
  const s = state.streak;
  if (!s.last) return 0;
  return daysBetween(s.last, today()) <= 1 ? s.count : 0;
}

// ---- Flashcards: a small Leitner system ----
const INTERVALS = [0, 1, 2, 4, 8, 16]; // days until the next review, by box

export function addCards(keys) {
  const d = today();
  let changed = false;
  for (const k of keys) {
    if (!state.cards[k]) { state.cards[k] = { box: 0, due: d, t: Date.now() }; changed = true; }
  }
  if (changed) save();
}

export function rateCard(key, grade) { // grade: 0 again, 1 hard, 2 good
  const c = state.cards[key] || { box: 0 };
  const box = grade === 0 ? 0 : grade === 1 ? Math.max(1, c.box) : Math.min(5, c.box + 1);
  const due = new Date();
  due.setDate(due.getDate() + (grade === 0 ? 0 : INTERVALS[box]));
  state.cards[key] = { box, due: today(due), t: Date.now() };
  save();
}

export const dueCards = () => {
  const d = today();
  return Object.entries(state.cards).filter(([, c]) => c.due <= d).map(([k]) => k);
};

// ---- Level tests ----
export const testResult = (level) => state.tests?.[level] ?? null;
export const levelPassed = (level) => !!state.tests?.[level]?.passed;
export function recordTest(level, pct, passed) {
  const cur = testResult(level);
  state.tests = { ...state.tests, [level]: {
    best: Math.max(pct, cur?.best ?? 0),
    passed: passed || !!cur?.passed, // a pass is never taken back
    t: Date.now(),
  } };
  save();
}

// ---- Alfabeto (the alphabet section, outside the levels) ----
export const lettersSeen = () => Object.keys(state.abc?.letters || {}).filter((k) => state.abc.letters[k]?.seen);
export const letterSeen = (id) => !!state.abc?.letters?.[id]?.seen;
export function markLetterSeen(id) {
  if (letterSeen(id)) return;
  state.abc = { ...state.abc, letters: { ...state.abc?.letters, [id]: { seen: true, t: Date.now() } } };
  save({ silent: true });
}
export function markLetterTraced(id) {
  const cur = state.abc?.letters?.[id];
  if (cur?.traced) return;
  state.abc = { ...state.abc, letters: { ...state.abc?.letters, [id]: { seen: true, traced: true, t: Date.now() } } };
  save({ silent: true });
}
export const letterTraced = (id) => !!state.abc?.letters?.[id]?.traced;
export const abcLessonsDone = (m) => state.abc?.lessons?.[m]?.done ?? 0;
export function completeAbcLesson(m, li, letterIds = []) {
  const now = Date.now();
  const abc = { letters: {}, lessons: {}, quiz: {}, ...state.abc };
  if (li + 1 > abcLessonsDone(m)) abc.lessons = { ...abc.lessons, [m]: { done: li + 1, t: now } };
  abc.letters = { ...abc.letters };
  for (const id of letterIds) if (!abc.letters[id]?.seen) abc.letters[id] = { seen: true, t: now };
  state.abc = abc;
  bumpStreak();
  save();
}
export const abcQuiz = (m) => state.abc?.quiz?.[m] ?? null;
export function recordAbcQuiz(m, pct, passed) {
  const cur = abcQuiz(m);
  state.abc = { ...state.abc, quiz: { ...state.abc?.quiz, [m]: { best: Math.max(pct, cur?.best ?? 0), passed: passed || !!cur?.passed, t: Date.now() } } };
  if (passed) bumpStreak();
  save();
}

// ---- Guide (how to use the app) ----
export const guideSeen = () => !!state.guide?.seen;
export function markGuideSeen() {
  if (guideSeen()) return;
  state.guide = { seen: true, t: Date.now() };
  save({ silent: true });
}
export const hasProgress = () => [state.units, state.cards, state.abc?.letters, state.abc?.lessons].some((x) => Object.keys(x || {}).length > 0);

// ---- Settings ----
export const settings = () => state.settings;
export function setSetting(name, value) {
  state.settings = { ...state.settings, [name]: value, t: Date.now() };
  save();
}

// ---- Merge (used by "load code") ----
// Compares two progress objects, ignoring when they were last saved.
export const same = (a, b) => JSON.stringify({ ...a, updatedAt: 0 }) === JSON.stringify({ ...b, updatedAt: 0 });

const newer = (a, b) => ((b?.t ?? 0) > (a?.t ?? 0) ? b : a);

export function merge(remote) {
  if (!remote || remote.v !== 1) return false;
  const out = blank();
  for (const k of new Set([...Object.keys(state.units), ...Object.keys(remote.units || {})])) {
    const a = state.units[k], b = remote.units?.[k];
    // Lessons finished never go backwards.
    out.units[k] = (a?.done ?? 0) >= (b?.done ?? 0) ? a : b;
  }
  for (const k of new Set([...Object.keys(state.cards), ...Object.keys(remote.cards || {})])) {
    out.cards[k] = newer(state.cards[k], remote.cards?.[k]);
  }
  for (const k of new Set([...Object.keys(state.tests || {}), ...Object.keys(remote.tests || {})])) {
    const a = state.tests?.[k], b = remote.tests?.[k];
    out.tests[k] = a && b ? { best: Math.max(a.best, b.best), passed: a.passed || b.passed, t: Math.max(a.t, b.t) } : a || b;
  }
  const la = state.abc?.letters || {}, lb = remote.abc?.letters || {};
  for (const k of new Set([...Object.keys(la), ...Object.keys(lb)])) out.abc.letters[k] = newer(la[k], lb[k]);
  const sa = state.abc?.lessons || {}, sb = remote.abc?.lessons || {};
  for (const k of new Set([...Object.keys(sa), ...Object.keys(sb)])) out.abc.lessons[k] = (sa[k]?.done ?? 0) >= (sb[k]?.done ?? 0) ? sa[k] : sb[k];
  const qa = state.abc?.quiz || {}, qb = remote.abc?.quiz || {};
  for (const k of new Set([...Object.keys(qa), ...Object.keys(qb)])) {
    const a = qa[k], b = qb[k];
    out.abc.quiz[k] = a && b ? { best: Math.max(a.best, b.best), passed: a.passed || b.passed, t: Math.max(a.t, b.t) } : a || b;
  }
  out.guide = state.guide?.seen ? state.guide : remote.guide || state.guide;
  out.streak = newer(state.streak, remote.streak);
  // Codes made before the app had languages carry none: keep this device's.
  out.settings = { lang: state.settings.lang, ...newer(state.settings, remote.settings) };
  const changed = same(out, state) === false;
  if (changed) { state = out; save(); }
  return changed;
}

// ---- Backup code (works without an account) ----
export const exportCode = () => btoa(unescape(encodeURIComponent(JSON.stringify(state))));
export function importCode(code) {
  const data = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
  return merge(data);
}

export function reset() {
  state = { ...blank(), settings: { ...blank().settings, lang: state.settings.lang } };
  save();
}
