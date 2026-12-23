// Tracing pad: the learner writes a letter or word with a finger, pen or
// mouse over (or without) a guide, and the strokes are checked on the device.
// Stroke data comes from tools/strokes (Noto Naskh Arabic, thinned to centre
// lines): data/alfabeto/strokes.json for letter forms ("ba.iso"), and
// strokes-words.json for A1 words.
import { t } from './i18n.js';

const NS = 'http://www.w3.org/2000/svg';
const cache = {};
const load = (file) => {
  if (!cache[file]) cache[file] = fetch(`data/alfabeto/${file}`).then((r) => {
    if (!r.ok) throw new Error(`${file}: ${r.status}`);
    return r.json();
  }).catch((e) => { delete cache[file]; throw e; });
  return cache[file];
};
export const letterGlyph = async (id, form = 'iso') => (await load('strokes.json'))[`${id}.${form}`] || null;
export const wordGlyph = async (word) => (await load('strokes-words.json'))[word] || null;
export const hasWord = async (word) => Boolean((await load('strokes-words.json'))[word]);

export const FORM_KEYS = ['iso', 'ini', 'med', 'fin'];
export const FORM_NAMES = { iso: t('isolata'), ini: t('iniziale'), med: t('centrale'), fin: t('finale') };

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Points every `step` em along a polyline.
function resample(pts, step) {
  if (pts.length < 2) return pts.slice();
  const out = [pts[0]];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const len = Math.hypot(x1 - x0, y1 - y0);
    let d = step - carry;
    while (d <= len) {
      out.push([x0 + ((x1 - x0) * d) / len, y0 + ((y1 - y0) * d) / len]);
      d += step;
    }
    carry = len - (d - step);
  }
  out.push(pts[pts.length - 1]);
  return out;
}
const length = (pts) => pts.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
const near = (p, pts, tol) => pts.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= tol);
const pathD = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(3)} ${p[1].toFixed(3)}`).join('');

// Compare what was drawn with the model. Lenient on shape, strict on where
// the first stroke starts and on writing the body before the dots.
export function check(g, drawn, { word = false } = {}) {
  // The pad scales every glyph to fill it, so tolerances follow the glyph's size.
  const size = Math.max(g.w, g.bottom - g.top);
  const tol = (0.07 + g.sw * 0.6) * Math.min(1, Math.max(0.55, size / 0.8));
  const step = 0.015;
  const ink = drawn.filter((s) => s.length > 0);
  if (!ink.length) return { ok: false, why: 'empty', msg: t('Scrivi sulla pagina con il dito, la penna o il mouse.') };
  const model = g.strokes.flatMap((s) => resample(s, step));
  const dots = g.dots.map(([x, y]) => [x, y]);
  const user = ink.flatMap((s) => (s.length > 1 ? resample(s, step) : s));
  const dotTol = Math.max(tol * 1.4, 0.08);
  const strokeLen = (s) => length(s);
  const isDotStroke = (s) => strokeLen(s) < Math.max(0.12, g.sw * 2.2);

  if (!word && g.strokes.length) {
    const first = ink.find((s) => !isDotStroke(s)) || ink[0];
    if (dots.length && isDotStroke(ink[0]) && ink.length > 1) {
      return { ok: false, why: 'order', msg: t('Prima il corpo della lettera, poi i punti.') };
    }
    const start = g.strokes[0][0];
    if (Math.hypot(first[0][0] - start[0], first[0][1] - start[1]) > tol * 2.2) {
      return { ok: false, why: 'start', msg: t('Parti dal punto rosa: in arabo si scrive da destra.') };
    }
    // Direction: a quarter of the way along, the pen should be where the model's is.
    const m0 = g.strokes[0];
    if (length(m0) > 0.2 && length(first) > 0.1) {
      const at = (pts, f) => { const r = resample(pts, length(pts) / 40); return r[Math.round(f * (r.length - 1))]; };
      const off = [0.2, 0.35].filter((f) => { const a = at(first, f), b = at(m0, f); return Math.hypot(a[0] - b[0], a[1] - b[1]) > tol * 2.5; });
      if (off.length === 2) return { ok: false, why: 'direction', msg: t('Segui la direzione della freccia, dal punto rosa.') };
    }
  }
  const covered = model.filter((p) => near(p, user, tol * 1.1)).length / model.length;
  const inside = user.filter((p) => near(p, model, tol * 1.5) || near(p, dots, dotTol)).length / user.length;
  const missingDots = dots.filter((d) => !near(d, user, dotTol)).length;
  const extraDots = ink.filter(isDotStroke).filter((s) => !near(s[0], dots, dotTol) && !near(s[0], model, tol)).length;
  if (covered < 0.75) return { ok: false, why: 'missing', msg: t('Manca un pezzo: segui tutta la traccia.'), covered, inside };
  if (inside < 0.75) return { ok: false, why: 'outside', msg: t('Sei uscito dalla forma: resta più vicino alla traccia.'), covered, inside };
  if (missingDots) return { ok: false, why: 'dots', msg: dots.length === 1 ? t('Manca il punto.') : t('Mancano dei punti.'), covered, inside };
  if (extraDots) return { ok: false, why: 'extra', msg: t('Ci sono punti in più.'), covered, inside };
  return { ok: true, msg: covered > 0.92 && inside > 0.92 ? t('Perfetto!') : t('Bene!'), covered, inside };
}

// mode: 'guide' (full trace), 'start' (only the starting dot), 'free' (blank)
export function createPad(host, g, { mode = 'guide', label = t('Pagina per scrivere'), word = false } = {}) {
  const padX = 0.12, padY = 0.1;
  const x0 = -padX, y0 = g.top - padY, w = g.w + padX * 2, h = g.bottom - g.top + padY * 2;
  host.innerHTML = '';
  host.classList.add('trace-host');
  host.style.setProperty('--trace-aspect', `${w} / ${h}`);
  // Small glyphs (a medial form) get a smaller page, so marks keep a sensible size.
  host.style.maxWidth = `${Math.max(240, Math.round(w * 560))}px`;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `${x0} ${y0} ${w} ${h}`);
  svg.setAttribute('class', 'trace-pad');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', label);
  svg.setAttribute('tabindex', '-1');
  host.append(svg);
  const sw = Math.max(g.sw, 0.03);

  const layer = (cls) => { const el = document.createElementNS(NS, 'g'); el.setAttribute('class', cls); svg.append(el); return el; };
  // Writing line: the baseline.
  const base = document.createElementNS(NS, 'line');
  Object.entries({ x1: x0, x2: x0 + w, y1: 0, y2: 0, class: 'trace-baseline' }).forEach(([k, v]) => base.setAttribute(k, v));
  svg.append(base);
  const guide = layer('trace-guide');
  const demo = layer('trace-demo');
  const marks = layer('trace-marks');
  const inkL = layer('trace-ink');

  const poly = (parent, pts, cls, width) => {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', pathD(pts));
    p.setAttribute('class', cls);
    if (width) p.setAttribute('stroke-width', width);
    parent.append(p);
    return p;
  };
  const dot = (parent, [x, y, r], cls) => {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', Math.max(r, sw * 0.6));
    c.setAttribute('class', cls);
    parent.append(c);
    return c;
  };
  const startMark = ([x, y], n) => {
    const c = dot(marks, [x, y, sw * 0.75], 'trace-start');
    if (n) {
      const t = document.createElementNS(NS, 'text');
      t.setAttribute('x', x + sw * 1.1); t.setAttribute('y', y - sw * 0.9);
      t.setAttribute('font-size', Math.max(sw * 1.8, 0.07));
      t.setAttribute('class', 'trace-num');
      t.textContent = n;
      marks.append(t);
    }
    return c;
  };

  const drawGuide = () => {
    guide.innerHTML = ''; marks.innerHTML = '';
    if (mode === 'guide') {
      for (const s of g.strokes) poly(guide, s, 'trace-guide-body', sw * 1.5);
      for (const s of g.strokes) poly(guide, s, 'trace-guide-line', sw * 0.12);
      for (const d of g.dots) dot(guide, d, 'trace-guide-dot');
      // Words: only the first start is numbered, the rest are small dots.
      g.strokes.forEach((s, i) => {
        if (word && i) { dot(marks, [s[0][0], s[0][1], sw * 0.4], 'trace-start trace-start-small'); return; }
        startMark(s[0], g.strokes.length > 1 && !word ? i + 1 : '');
      });
    } else if (mode === 'start' && g.strokes.length) {
      startMark(g.strokes[0][0]);
    }
  };
  drawGuide();

  // ---- Drawing ----
  let strokes = [];
  let live = null, livePath = null;
  const toEm = (e) => {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const m = svg.getScreenCTM().inverse();
    const q = pt.matrixTransform(m);
    return [q.x, q.y];
  };
  const onDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    svg.setPointerCapture?.(e.pointerId);
    stopDemo();
    live = [toEm(e)];
    livePath = poly(inkL, live, 'trace-ink-line', sw * 0.9);
    livePath.setAttribute('d', `${pathD(live)}l0.001 0`);
    host.dispatchEvent(new CustomEvent('trace:change'));
  };
  const onMove = (e) => {
    if (!live) return;
    e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) {
      const p = toEm(ev);
      const q = live[live.length - 1];
      if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.004) live.push(p);
    }
    livePath.setAttribute('d', `${pathD(live)}l0.001 0`);
  };
  const onUp = () => {
    if (!live) return;
    strokes.push(live);
    live = null; livePath = null;
    host.dispatchEvent(new CustomEvent('trace:change'));
  };
  svg.addEventListener('pointerdown', onDown);
  svg.addEventListener('pointermove', onMove);
  svg.addEventListener('pointerup', onUp);
  svg.addEventListener('pointercancel', onUp);
  svg.addEventListener('pointerleave', onUp);

  // ---- Demo: the model writes itself, stroke by stroke, dots last ----
  let timers = [];
  const stopDemo = () => { timers.forEach(clearTimeout); timers = []; demo.innerHTML = ''; };
  const playDemo = () => {
    stopDemo();
    if (reduced()) {
      // No animation: numbered starts and arrows at the end of each stroke.
      g.strokes.forEach((s, i) => {
        poly(demo, s, 'trace-demo-line', sw * 0.5);
        const a = s[s.length - 1], b = s[Math.max(0, s.length - 2)];
        const ang = Math.atan2(a[1] - b[1], a[0] - b[0]);
        const L = sw * 1.4;
        poly(demo, [[a[0] + L * Math.cos(ang + 2.5), a[1] + L * Math.sin(ang + 2.5)], a, [a[0] + L * Math.cos(ang - 2.5), a[1] + L * Math.sin(ang - 2.5)]], 'trace-demo-line', sw * 0.4);
        const t = document.createElementNS(NS, 'text');
        t.setAttribute('x', s[0][0] + sw); t.setAttribute('y', s[0][1] - sw);
        t.setAttribute('font-size', Math.max(sw * 1.8, 0.07));
        t.setAttribute('class', 'trace-num');
        t.textContent = i + 1;
        demo.append(t);
      });
      for (const d of g.dots) dot(demo, d, 'trace-demo-dot');
      if (mode !== 'guide') timers.push(setTimeout(() => { demo.innerHTML = ''; }, 3000));
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      let t = 0;
      const speed = 0.9; // em per second
      for (const s of g.strokes) {
        const len = length(s);
        const dur = Math.max(350, (len / speed) * 1000);
        timers.push(setTimeout(() => {
          const p = poly(demo, s, 'trace-demo-line', sw * 0.9);
          p.style.strokeDasharray = `${len} ${len}`;
          p.style.strokeDashoffset = len;
          p.getBoundingClientRect();
          p.style.transition = `stroke-dashoffset ${dur}ms linear`;
          p.style.strokeDashoffset = 0;
          const pen = dot(demo, [s[0][0], s[0][1], sw * 0.55], 'trace-pen');
          const pts = resample(s, len / 40);
          pts.forEach((q, i) => timers.push(setTimeout(() => { pen.setAttribute('cx', q[0]); pen.setAttribute('cy', q[1]); }, (dur * i) / pts.length)));
          timers.push(setTimeout(() => pen.remove(), dur + 30));
        }, t));
        t += dur + 250;
      }
      for (const d of g.dots) {
        timers.push(setTimeout(() => dot(demo, d, 'trace-demo-dot trace-pop'), t));
        t += 280;
      }
      // Without the guide, the demo fades away so the page is blank again.
      timers.push(setTimeout(() => {
        if (mode !== 'guide') { demo.classList.add('trace-fade'); timers.push(setTimeout(() => { demo.innerHTML = ''; demo.classList.remove('trace-fade'); }, 600)); }
        resolve();
      }, t + 500));
    });
  };

  return {
    strokes: () => strokes,
    clear() { strokes = []; inkL.innerHTML = ''; host.dispatchEvent(new CustomEvent('trace:change')); },
    undo() { strokes.pop(); inkL.lastChild?.remove(); host.dispatchEvent(new CustomEvent('trace:change')); },
    demo: playDemo,
    stopDemo,
    setMode(m) { mode = m; drawGuide(); },
    check() { return check(g, strokes, { word }); },
    // After a check in 'free' or 'start' mode, show the model under the ink.
    reveal() { if (mode !== 'guide') { const m = mode; mode = 'guide'; drawGuide(); mode = m; } },
    destroy() { stopDemo(); host.innerHTML = ''; },
  };
}
