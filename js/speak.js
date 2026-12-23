// Speaking practice: the learner records a word, then sees and hears their
// voice next to Amina's. Recordings stay in memory on the device: they are
// never uploaded and are dropped when the step ends.
import { esc, icon, arHtml, trHtml } from './util.js';
import * as store from './store.js';
import * as match from './match.js';
import { getUnit } from './data.js';
import { t } from './i18n.js';

export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

// "Non posso parlare ora" turns speaking steps off for an hour.
export const speakingPaused = () => (store.settings().speakOffUntil ?? 0) > Date.now();
export const pauseSpeaking = () => store.setSetting('speakOffUntil', Date.now() + 60 * 60 * 1000);

const MAX_MS = 6000;
// Automatic scoring is off: on a real voice it could not tell right words
// from wrong ones (see js/match.js and #/calibra). Comparison is by ear.
const SCORE = false;

export async function record() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const rec = new MediaRecorder(stream);
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise((resolve) => {
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      resolve(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }));
    };
  });
  rec.start();
  const timer = setTimeout(() => { if (rec.state === 'recording') rec.stop(); }, MAX_MS);
  return { stop: () => { clearTimeout(timer); if (rec.state === 'recording') rec.stop(); }, done };
}

// Loudness over time, with the silence at both ends cut off, as values 0..1.
let ctx = null;
async function peaks(source, bars = 40) {
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  const bytes = source instanceof Blob ? await source.arrayBuffer() : await (await fetch(source)).arrayBuffer();
  const buf = await ctx.decodeAudioData(bytes);
  const d = buf.getChannelData(0);
  let max = 0;
  for (let i = 0; i < d.length; i++) max = Math.max(max, Math.abs(d[i]));
  if (!max) return new Array(bars).fill(0);
  const gate = max * 0.12;
  let a = 0, b = d.length - 1;
  while (a < b && Math.abs(d[a]) < gate) a++;
  while (b > a && Math.abs(d[b]) < gate) b--;
  const len = Math.max(1, b - a);
  const out = [];
  for (let k = 0; k < bars; k++) {
    const s = a + Math.floor((k * len) / bars), e = a + Math.floor(((k + 1) * len) / bars);
    let sum = 0;
    for (let i = s; i < e; i++) sum += d[i] * d[i];
    out.push(Math.sqrt(sum / Math.max(1, e - s)));
  }
  const top = Math.max(...out) || 1;
  return out.map((v) => v / top);
}

const wave = (p) => p.map((v) => `<i style="height:${Math.max(8, Math.round(v * 100))}%"></i>`).join('');
const flat = (n = 40) => new Array(n).fill(0);

const VERDICT = {
  good: ['check', t('Molto vicino ad Amina!')],
  ok: ['flip', t('Ci sei quasi: riascolta Amina e riprova.')],
  bad: ['x', t('Non sembra ancora la stessa parola. Riascolta e riprova.')],
};
function showVerdict(el, r) {
  if (!r) { el.hidden = true; return; }
  el.hidden = false;
  el.className = `verdict ${r.level}`;
  if (r.level === 'error') { el.className = 'verdict silent'; el.innerHTML = `${icon('x')}<span>${t('Non riesco a valutare la registrazione su questo browser. Confronta ad orecchio.')}</span>`; return; }
  if (r.level === 'silent') { el.innerHTML = `${icon('mic')}<span>${t('Non ti ho sentito bene. Avvicinati al microfono e riprova.')}</span>`; return; }
  const [ic, text] = VERDICT[r.level];
  el.innerHTML = `${icon(ic)}<span><b>${r.pct}%</b> · ${text}</span><small title="Distanza ${r.distance}${r.rel ? ` · rapporto ${r.rel}` : ''}">${t('Valutazione automatica in prova')}</small>`;
}

// Other words of the same unit, up to 12, to compare the recording with.
async function cohort(unitId, item) {
  const unit = await getUnit(unitId).catch(() => null);
  if (!unit) return [];
  return unit.items.filter((x) => x.id !== item.id).slice(0, 12).map((x) => `audio/${unitId}/${x.id}.mp3`);
}

// The card for one word. Use with wire() after it is in the page.
export const cardHtml = (item) => `
  <div class="card speak-card">
    ${arHtml(item.ar, 'big')}
    ${trHtml(item.tr)}
    <div class="it">${esc(item.it)}</div>
    <div class="compare">
      <div class="wave-row" data-who="model">
        <button class="icon-btn" type="button" data-play-model aria-label="${t('Ascolta Amina')}">${icon('speaker')}</button>
        <span class="wave-name">Amina</span>
        <div class="wave model" aria-hidden="true">${wave(flat())}</div>
      </div>
      <div class="wave-row" data-who="me">
        <button class="icon-btn" type="button" data-play-me aria-label="${t('Ascolta la tua voce')}" disabled>${icon('speaker')}</button>
        <span class="wave-name">${t('Tu')}</span>
        <div class="wave me" aria-hidden="true">${wave(flat())}</div>
      </div>
    </div>
    <div class="verdict" role="status" hidden></div>
    <button class="btn rec" type="button" data-rec aria-pressed="false">${icon('mic')}<span>${t('Registra')}</span></button>
    <p class="note speak-status" role="status">${t('Ascolta Amina, poi registrati e confronta.')}</p>
  </div>`;

// Wires the card. onRecorded runs after each finished recording.
export function wire(root, unitId, item, { onRecorded = () => {} } = {}) {
  const src = `audio/${unitId}/${item.id}.mp3`;
  const status = root.querySelector('.speak-status');
  const recBtn = root.querySelector('[data-rec]');
  const meBtn = root.querySelector('[data-play-me]');
  let player = null, mine = null, session = null;

  const play = (url) => { player?.pause(); player = new Audio(url); return player.play().catch(() => {}); };
  root.querySelector('[data-play-model]').addEventListener('click', () => play(src));
  meBtn.addEventListener('click', () => mine && play(mine));

  peaks(src).then((p) => { root.querySelector('.wave.model').innerHTML = wave(p); }).catch(() => {});

  if (!canRecord()) {
    recBtn.disabled = true;
    status.textContent = t('Questo browser non può registrare. Ripeti la parola ad alta voce dopo Amina.');
    onRecorded();
    return () => {};
  }

  recBtn.addEventListener('click', async () => {
    if (session) { session.stop(); return; }
    try {
      player?.pause();
      session = await record();
    } catch {
      status.textContent = t('Non riesco a usare il microfono. Controlla i permessi del browser, oppure ripeti ad alta voce e vai avanti.');
      onRecorded();
      return;
    }
    recBtn.classList.add('is-on');
    recBtn.setAttribute('aria-pressed', 'true');
    recBtn.querySelector('span').textContent = 'Stop';
    status.textContent = t('Sto registrando… parla ora.');
    const blob = await session.done;
    session = null;
    recBtn.classList.remove('is-on');
    recBtn.setAttribute('aria-pressed', 'false');
    recBtn.querySelector('span').textContent = t('Registra di nuovo');
    if (mine) URL.revokeObjectURL(mine);
    mine = URL.createObjectURL(blob);
    meBtn.disabled = false;
    try {
      root.querySelector('.wave.me').innerHTML = wave(await peaks(blob));
      status.textContent = t('Ascolta le due voci una dopo l\'altra. Riprova quante volte vuoi.');
    } catch {
      status.textContent = t('Registrazione fatta. Ascoltala e confrontala con Amina.');
    }
    if (SCORE) showVerdict(root.querySelector('.verdict'), await match.score(src, blob, await cohort(unitId, item)).catch((e) => { console.error('match', e); return { level: 'error' }; }));
    // Play Amina, then the learner, so the two can be heard one after the other.
    play(src);
    player.onended = () => { if (mine) play(mine); };
    onRecorded();
  });

  return () => { session?.stop(); player?.pause(); if (mine) URL.revokeObjectURL(mine); };
}
