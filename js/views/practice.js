// Speaking drill: say words you have already learned and compare with Amina.
import { getUnit } from '../data.js';
import * as store from '../store.js';
import * as speak from '../speak.js';
import { shuffle } from '../util.js';
import { modeSwitch } from './listen.js';

export async function render(el) {
  const keys = Object.keys(store.get().cards).filter((k) => !k.startsWith('alfabeto/'));
  const all = (await Promise.all(keys.map(async (k) => {
    const [u, id] = k.split('/');
    const unit = await getUnit(u);
    return unit?.byId[id] ? { unitId: u, item: unit.byId[id] } : null;
  }))).filter(Boolean);

  if (!all.length) {
    el.innerHTML = `
      <div class="page-head"><h1>Parla</h1>${modeSwitch('speak')}</div>
      <div class="empty"><p>Qui ripeti ad alta voce le parole già imparate e ti confronti con Amina. Completa almeno una lezione per iniziare.</p>
      <a class="btn" href="#/">Vai al percorso</a></div>`;
    return;
  }

  const rounds = shuffle(all).slice(0, 5);
  let r = 0;
  let cleanup = () => {};

  const draw = () => {
    cleanup();
    if (r >= rounds.length) {
      el.innerHTML = `<div class="page-head"><h1>Parla</h1>${modeSwitch('speak')}</div>
        <div class="empty"><p class="display" style="font-size:var(--text-xl);color:var(--ink)">Ben fatto!</p>
        <p>Hai ripetuto ${rounds.length} ${rounds.length === 1 ? 'parola' : 'parole'}.</p>
        <button class="btn" type="button" data-again>Ancora</button></div>`;
      el.querySelector('[data-again]').addEventListener('click', () => render(el));
      return;
    }
    const { unitId, item } = rounds[r];
    el.innerHTML = `
      <div class="page-head"><h1>Parla</h1>${modeSwitch('speak')}<p>${r + 1} di ${rounds.length} · ascolta, ripeti, confronta</p></div>
      <div class="page-body narrow ${store.settings().showTr ? '' : 'hide-tr'}">
        ${speak.cardHtml(item)}
        <div class="row" style="justify-content:space-between">
          <p class="note">La registrazione resta sul tuo dispositivo.</p>
          <button class="btn" type="button" data-next>${r + 1 < rounds.length ? 'Avanti' : 'Fine'}</button>
        </div>
      </div>`;
    cleanup = speak.wire(el, unitId, item);
    el.querySelector('[data-next]').addEventListener('click', () => { r += 1; draw(); });
  };
  window.addEventListener('hashchange', () => cleanup(), { once: true });
  draw();
}
