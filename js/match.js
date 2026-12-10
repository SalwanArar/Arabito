// Compares the learner's recording with the model clip, on the device.
// Both are turned into MFCC frames (a standard description of how speech
// sounds, roughly independent of loudness), normalised per recording so a
// different voice matters less, then aligned with dynamic time warping so a
// slower or faster speaker is not penalised. The result is a distance: lower
// means closer to the model. It checks "same sounds in the same order", not
// accent details, and works for Syrian because it compares with Amina's
// clip, not with a standard-Arabic recogniser.
const SR = 16000;
const FRAME = 400;  // 25 ms
const HOP = 160;    // 10 ms
const NFFT = 512;
const NMEL = 26;
const NCEP = 13;

export async function toMono16k(audioBuffer) {
  const len = Math.ceil(audioBuffer.duration * SR);
  const off = new OfflineAudioContext(1, len, SR);
  const src = off.createBufferSource();
  src.buffer = audioBuffer;
  src.connect(off.destination);
  src.start();
  return (await off.startRendering()).getChannelData(0);
}

// Keep only the part with speech: from the first to the last loud frame.
function trim(x) {
  const n = Math.floor((x.length - FRAME) / HOP) + 1;
  if (n < 3) return x;
  const e = new Float32Array(n);
  let max = 0;
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = 0; k < FRAME; k++) { const v = x[i * HOP + k]; s += v * v; }
    e[i] = s / FRAME; if (e[i] > max) max = e[i];
  }
  const gate = max * 0.02; // about 17 dB under the loudest frame
  let a = 0, b = n - 1;
  while (a < b && e[a] < gate) a++;
  while (b > a && e[b] < gate) b--;
  return x.subarray(Math.max(0, (a - 3) * HOP), Math.min(x.length, (b + 3) * HOP + FRAME));
}

const banks = new Map();
let dct = null, win = null;
function setup(warp) {
  win = new Float32Array(FRAME).map((_, i) => 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (FRAME - 1)));
  const mel = (f) => 2595 * Math.log10(1 + f / 700);
  const hz = (m) => 700 * (10 ** (m / 2595) - 1);
  const lo = mel(80), hi = mel(7600);
  // warp > 1 stretches the filters up, matching a shorter vocal tract (higher voice).
  const pts = Array.from({ length: NMEL + 2 }, (_, i) => Math.min(NFFT / 2, Math.floor(((NFFT + 1) * warp * hz(lo + ((hi - lo) * i) / (NMEL + 1))) / SR)));
  const melBank = [];
  for (let m = 1; m <= NMEL; m++) {
    const f = new Float32Array(NFFT / 2 + 1);
    for (let k = pts[m - 1]; k < pts[m]; k++) f[k] = (k - pts[m - 1]) / Math.max(1, pts[m] - pts[m - 1]);
    for (let k = pts[m]; k < pts[m + 1]; k++) f[k] = (pts[m + 1] - k) / Math.max(1, pts[m + 1] - pts[m]);
    melBank.push(f);
  }
  banks.set(warp, melBank);
  dct = Array.from({ length: NCEP }, (_, c) => Float32Array.from({ length: NMEL }, (_, m) => Math.cos((Math.PI * c * (m + 0.5)) / NMEL)));
}

// In-place radix-2 FFT, returns the power spectrum.
function power(frame) {
  const re = new Float64Array(NFFT), im = new Float64Array(NFFT);
  re.set(frame);
  for (let i = 1, j = 0; i < NFFT; i++) {
    let bit = NFFT >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; }
  }
  for (let len = 2; len <= NFFT; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < NFFT; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
  const p = new Float64Array(NFFT / 2 + 1);
  for (let k = 0; k <= NFFT / 2; k++) p[k] = re[k] * re[k] + im[k] * im[k];
  return p;
}

export function mfcc(signal, warp = 1) {
  if (!banks.has(warp)) setup(warp);
  const melBank = banks.get(warp);
  const x = trim(signal);
  const n = Math.max(0, Math.floor((x.length - FRAME) / HOP) + 1);
  const out = [];
  const buf = new Float32Array(FRAME);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < FRAME; k++) {
      const v = x[i * HOP + k] - 0.97 * (k ? x[i * HOP + k - 1] : 0);
      buf[k] = v * win[k];
    }
    const p = power(buf);
    const logm = melBank.map((f) => { let s = 0; for (let k = 0; k < f.length; k++) s += f[k] * p[k]; return Math.log(s + 1e-10); });
    // Drop c0 (overall loudness), keep the shape of the spectrum.
    out.push(Float32Array.from({ length: NCEP - 1 }, (_, c) => dct[c + 1].reduce((s, d, m) => s + d * logm[m], 0)));
  }
  // Normalise each coefficient over the recording (mean 0, variance 1).
  const D = NCEP - 1;
  for (let c = 0; c < D; c++) {
    let mu = 0; for (const f of out) mu += f[c]; mu /= out.length || 1;
    let v = 0; for (const f of out) v += (f[c] - mu) ** 2; const sd = Math.sqrt(v / (out.length || 1)) || 1;
    for (const f of out) f[c] = (f[c] - mu) / sd;
  }
  return out;
}

// Average frame distance along the best alignment of the two recordings.
export function dtw(a, b) {
  const n = a.length, m = b.length;
  if (!n || !m) return Infinity;
  const d = (i, j) => { let s = 0; for (let k = 0; k < a[i].length; k++) s += (a[i][k] - b[j][k]) ** 2; return Math.sqrt(s); };
  let prev = new Float64Array(m + 1).fill(Infinity), cur = new Float64Array(m + 1);
  const pl = new Float64Array(m + 1), cl = new Float64Array(m + 1);
  prev[0] = 0;
  for (let i = 1; i <= n; i++) {
    cur.fill(Infinity);
    for (let j = 1; j <= m; j++) {
      const c = d(i - 1, j - 1);
      let best = prev[j - 1], len = pl[j - 1];
      if (prev[j] < best) { best = prev[j]; len = pl[j]; }
      if (cur[j - 1] < best) { best = cur[j - 1]; len = cl[j - 1]; }
      cur[j] = best + c; cl[j] = len + 1;
    }
    [prev, cur] = [cur, prev];
    pl.set(cl);
  }
  return prev[m] / pl[m];
}

// Voices differ in vocal tract length (a man's formants sit lower than
// Amina's), so the learner is analysed at a few frequency warps and the
// closest one counts.
//
// Absolute distances depend a lot on the microphone, the room and the
// voice, so the score is relative: how close the recording is to the target
// word compared with how close it is to other words of the same unit.
// On the A1 clips in a deeper, echoey, noisy simulated voice, the right
// word gives a ratio of 0.53-0.79 and a wrong word 1.01-1.37.
const WARPS = [0.82, 0.9, 1, 1.1, 1.2];
export const GOOD = 0.85;
export const OK = 1.0;

let ctx = null;
const models = new Map();
async function decode(bytes) {
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  return toMono16k(await ctx.decodeAudioData(bytes));
}
const model = (url) => {
  if (!models.has(url)) models.set(url, fetch(url).then((r) => r.arrayBuffer()).then(decode).then((x) => mfcc(x)));
  return models.get(url);
};

// Ratio to a percentage: 0.55 or less is 100, GOOD is 75, OK is 45, 1.3 is 0.
function percent(r) {
  const pts = [[0.55, 100], [GOOD, 75], [OK, 45], [1.3, 0]];
  if (r <= pts[0][0]) return 100;
  for (let k = 1; k < pts.length; k++) {
    const [x0, y0] = pts[k - 1], [x1, y1] = pts[k];
    if (r <= x1) return Math.round(y0 + ((r - x0) / (x1 - x0)) * (y1 - y0));
  }
  return 0;
}

export async function score(modelUrl, blob, cohortUrls = []) {
  const learner = await decode(await blob.arrayBuffer());
  const frames = WARPS.map((w) => mfcc(learner, w));
  if (frames[2].length < 15) return { level: 'silent' };
  const dist = (m) => Math.min(...frames.map((f) => dtw(m, f)));
  const target = await model(modelUrl);
  let d = dist(target);
  const ratio = Math.max(target.length, frames[2].length) / Math.max(1, Math.min(target.length, frames[2].length));
  if (ratio > 2.5) d += 0.5 * (ratio - 2.5); // much longer or shorter: extra words or noise
  const others = (await Promise.all(cohortUrls.map((u) => model(u).catch(() => null)))).filter(Boolean);
  if (others.length < 3) {
    // Not enough other words to compare with: fall back to the absolute distance.
    const rel = d / 3.6;
    return { level: rel <= GOOD ? 'good' : rel <= OK ? 'ok' : 'bad', pct: percent(rel), distance: +d.toFixed(2) };
  }
  const near = others.map(dist).sort((a, b) => a - b).slice(0, 5);
  const rel = d / (near.reduce((a, b) => a + b, 0) / near.length);
  return { level: rel <= GOOD ? 'good' : rel <= OK ? 'ok' : 'bad', pct: percent(rel), distance: +d.toFixed(2), rel: +rel.toFixed(2) };
}
