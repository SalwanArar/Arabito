// Hidden page (#/calibra) to tune the speaking score on a real voice.
// The learner records 10 words; each recording is scored against its own
// word and against 3 other words, which gives both "right" and "wrong"
// scores from the same voice and microphone. Results can be copied as JSON.
import { getUnit } from '../data.js';
import * as match from '../match.js';
import { record } from '../speak.js';
import { esc, icon, arHtml, trHtml, sample } from '../util.js';

const WORDS = [['a1-u01', 'marhaba'], ['a1-u01', 'shukran'], ['a1-u01', 'ahlan'], ['a1-u02', 'ismi'], ['a1-u02', 'min-wen'],
  ['a1-u02', 'tsharrafna'], ['a1-u03', 'n3'], ['a1-u03', 'n5'], ['a1-u04', 'bayyi'], ['a1-u04', 'ukhti']];

export async function render(el) {
  const list = [];
  for (const [u, id] of WORDS) {
    const unit = await getUnit(u);
    const item = unit?.byId[id] || unit?.items[0];
    if (item) list.push({ unit, item });
  }
  const results = [];
  let i = 0, session = null;
  const url = (u, id) => `audio/${u}/${id}.mp3`;

  const draw = () => {
    if (i >= list.length) {
      const json = JSON.stringify(results);
      el.innerHTML = `<div class="page-head"><h1>Calibrazione</h1><p>Fatto, grazie! Copia i risultati e incollali nella chat.</p></div>
        <div class="page-body narrow"><button class="btn" type="button" data-copy>Copia i risultati</button><span class="note copy-status" role="status"></span>
        <textarea rows="6" readonly>${esc(json)}</textarea>${table()}</div>`;
      el.querySelector('[data-copy]').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(json); el.querySelector('.copy-status').textContent = ' Copiato.'; }
        catch { el.querySelector('textarea').select(); el.querySelector('.copy-status').textContent = ' Seleziona il testo e copialo.'; }
      });
      return;
    }
    const { unit, item } = list[i];
    el.innerHTML = `
      <div class="page-head"><h1>Calibrazione</h1><p>Parola ${i + 1} di ${list.length}. Ascolta Amina, poi dilla una volta, normalmente.</p></div>
      <div class="page-body narrow">
        <div class="card">${arHtml(item.ar, 'big')}${trHtml(item.tr)}<div class="it">${esc(item.it)}</div>
          <div class="audio-row"><button class="btn ghost" type="button" data-play>${icon('speaker')}Amina</button>
          <button class="btn rec" type="button" data-rec>${icon('mic')}<span>Registra</span></button></div>
          <p class="note status" role="status"></p></div>
        ${table()}
      </div>`;
    el.querySelector('[data-play]').addEventListener('click', () => new Audio(url(unit.id, item.id)).play());
    const btn = el.querySelector('[data-rec]'), status = el.querySelector('.status');
    btn.addEventListener('click', async () => {
      if (session) { session.stop(); return; }
      try { session = await record(); } catch { status.textContent = 'Microfono non disponibile.'; return; }
      btn.querySelector('span').textContent = 'Stop'; btn.classList.add('is-on'); status.textContent = 'Parla ora…';
      const blob = await session.done; session = null;
      status.textContent = 'Calcolo…';
      const cohortOf = (t) => unit.items.filter((x) => x.id !== t.id).slice(0, 12).map((x) => url(unit.id, x.id));
      const right = await match.score(url(unit.id, item.id), blob, cohortOf(item));
      const wrong = [];
      for (const w of sample(unit.items.filter((x) => x.id !== item.id), 3)) {
        const r = await match.score(url(unit.id, w.id), blob, cohortOf(w));
        wrong.push({ id: w.id, rel: r.rel, d: r.distance, pct: r.pct });
      }
      results.push({ word: item.id, unit: unit.id, rel: right.rel, d: right.distance, pct: right.pct, level: right.level, wrong });
      i += 1; draw();
    });
  };
  const table = () => results.length ? `<div class="panel"><p>${results.map((r) => `${esc(r.word)}: <b>${r.pct ?? '–'}%</b> (rapporto ${r.rel ?? '–'}) · parole sbagliate: ${r.wrong.map((w) => `${w.pct ?? '–'}%`).join(', ')}`).join('<br>')}</p></div>` : '';
  draw();
}
