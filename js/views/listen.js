// Listening drill: hear a word you have already met and pick its meaning.
import { getUnit } from '../data.js';
import * as store from '../store.js';
import * as audio from '../audio.js';
import { esc, icon, arHtml, trHtml, shuffle, distractors } from '../util.js';
import { t } from '../i18n.js';

// Switch between hearing (Ascolto) and speaking (Parla) practice.
export const modeSwitch = (mode) => `
  <nav class="seg" aria-label="${t('Tipo di esercizio')}">
    <a href="#/ascolto" ${mode === 'listen' ? 'aria-current="page"' : ''}>${icon('headphones')}${t('Ascolta')}</a>
    <a href="#/parla" ${mode === 'speak' ? 'aria-current="page"' : ''}>${icon('mic')}${t('Parla')}</a>
  </nav>`;

export async function render(el) {
  const keys = Object.keys(store.get().cards).filter((k) => !k.startsWith('alfabeto/'));
  const all = (await Promise.all(keys.map(async (k) => {
    const [u, id] = k.split('/');
    const unit = await getUnit(u);
    return unit?.byId[id] ? { unitId: u, item: unit.byId[id] } : null;
  }))).filter(Boolean);

  if (all.length < 4) {
    el.innerHTML = `
      <div class="page-head"><h1>${t('Ascolto')}</h1>${modeSwitch('listen')}</div>
      <div class="empty"><p>${t('Qui ti alleni ad ascoltare le parole già imparate. Completa almeno una lezione per iniziare.')}</p>
      <a class="btn" href="#/">${t('Vai al percorso')}</a></div>`;
    return;
  }

  const rounds = shuffle(all).slice(0, 10);
  let r = 0, score = 0;

  const draw = () => {
    if (r >= rounds.length) {
      el.innerHTML = `<div class="page-head"><h1>${t('Ascolto')}</h1>${modeSwitch('listen')}</div>
        <div class="empty"><p class="display" style="font-size:var(--text-xl);color:var(--ink)">${t('{n} su {total}', { n: score, total: rounds.length })}</p>
        <button class="btn" type="button" data-again>${t('Ancora')}</button></div>`;
      el.querySelector('[data-again]').addEventListener('click', () => render(el));
      return;
    }
    const { unitId, item } = rounds[r];
    const options = shuffle([item, ...distractors(all.map((x) => x.item), item, 3)]);
    el.innerHTML = `
      <div class="page-head"><h1>${t('Ascolto')}</h1>${modeSwitch('listen')}<p>${t('{n} di {total} · ascolta senza leggere', { n: r + 1, total: rounds.length })}</p></div>
      <div class="page-body narrow">
        <div class="card">
          <button class="btn" type="button" data-play style="min-height:64px;padding:0 28px">${icon('speaker')}${t('Ascolta')}</button>
          <div class="reveal" hidden>${arHtml(item.ar, 'big')}${trHtml(item.tr)}</div>
        </div>
        <div class="options" role="radiogroup" aria-label="${t('Che cosa hai sentito?')}">
          ${options.map((o) => `<button class="option" type="button" role="radio" aria-checked="false" data-v="${esc(o.id)}">${esc(o.it)}</button>`).join('')}
        </div>
      </div>`;
    const play = () => audio.play(unitId, item);
    el.querySelector('[data-play]').addEventListener('click', play);
    play().catch(() => {});
    el.querySelectorAll('.option').forEach((b) => b.addEventListener('click', () => {
      const ok = b.dataset.v === item.id;
      if (ok) score += 1;
      el.querySelectorAll('.option').forEach((x) => { x.disabled = true; if (x.dataset.v === item.id) x.classList.add('is-right'); });
      if (!ok) b.classList.add('is-wrong');
      el.querySelector('.reveal').hidden = false;
      setTimeout(() => { r += 1; draw(); }, ok ? 900 : 1800);
    }));
  };
  draw();
}
