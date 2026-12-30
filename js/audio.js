// Plays the recorded or generated clip for an item: audio/<unitId>/<itemId>.mp3.
// Until clips exist, it falls back to the device's Arabic voice. That voice
// speaks standard Arabic, not Syrian, so the UI says so when it is used.
let current = null;
const missing = new Set();

function speakFallback(text, slow) {
  if (!('speechSynthesis' in window)) return Promise.resolve(false);
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ar-SY';
  const voices = speechSynthesis.getVoices();
  const v = voices.find((x) => x.lang === 'ar-SY') || voices.find((x) => x.lang?.startsWith('ar'));
  if (v) u.voice = v;
  u.rate = slow ? 0.6 : 0.9;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
  return Promise.resolve(true);
}

export async function play(unitId, item, { slow = false } = {}) {
  const src = `audio/${unitId}/${item.id}.mp3`;
  if (current) { current.pause(); current = null; }
  if (!missing.has(src)) {
    const a = new Audio(src);
    a.playbackRate = slow ? 0.7 : 1;
    a.preservesPitch = true;
    current = a;
    try { await a.play(); return 'clip'; } catch (e) {
      // Stopped by a newer play, or autoplay blocked until the first tap: the clip exists.
      if (e.name === 'AbortError' || e.name === 'NotAllowedError') return 'stopped';
      missing.add(src);
    }
  }
  await speakFallback(item.ar.replace(/[؟?،,]/g, ' '), slow);
  return 'device';
}

// Speak a whole sentence (array of words) through the same path.
export const playSentence = (unitId, s, opts) => play(unitId, { id: s.id, ar: s.ar.join(' ') }, opts);
