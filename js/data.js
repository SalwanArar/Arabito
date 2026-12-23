import { localize } from './i18n.js';

// Loads course and unit files. Each file is fetched once per session.
const cache = new Map();

async function getJSON(path) {
  if (!cache.has(path)) {
    cache.set(path, fetch(path).then((r) => {
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return r.json();
    }).then(localize));
  }
  return cache.get(path);
}

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];

export const getCourse = (level = 'A1') => getJSON(`data/${level.toLowerCase()}/course.json`);

export async function getUnit(unitId) {
  const level = unitId.split('-')[0];
  const course = await getCourse(level.toUpperCase());
  const meta = course.units.find((u) => u.id === unitId);
  if (!meta || !meta.file) return null;
  const unit = await getJSON(`data/${level}/${meta.file}`);
  unit.level = course.level;
  unit.byId = Object.fromEntries(unit.items.map((it) => [it.id, it]));
  unit.sentenceById = Object.fromEntries((unit.sentences || []).map((s) => [s.id, s]));
  return unit;
}

// Card key: unique across units.
export const cardKey = (unitId, itemId) => `${unitId}/${itemId}`;
