// Flashcards due today. Tap to turn the card, then say how well you knew it.
import { getUnit } from '../data.js';
import * as store from '../store.js';
import * as audio from '../audio.js';
import { esc, icon, arHtml, trHtml } from '../util.js';
import { t } from '../i18n.js';
import { getAlphabet } from './alphabet.js';
import { forms } from '../abc-lessons.js';

async function resolve(key) {
  const [unitId, itemId] = key.split('/');
  if (unitId === 'alfabeto') {
    const l = (await getAlphabet()).byId[itemId];
    return l ? { key, unitId, letter: l, item: { id: l.id, ar: l.nameAr } } : null;
  }
  const unit = await getUnit(unitId);
  return unit ? { key, unitId, item: unit.byId[itemId] } : null;
}

export async function render(el) {
  const keys = store.dueCards();
  const cards = (await Promise.all(keys.map(resolve))).filter((c) => c && c.item);
  const totalKnown = Object.keys(store.get().cards).length;
  let i = 0;
  let flipped = false;

  const draw = () => {
    if (i >= cards.length) {
      el.innerHTML = `
        <div class="page-head"><h1>${t('Carte')}</h1></div>
        <div class="empty">
          <p>${totalKnown ? t('Nessuna carta da ripassare oggi. Torna domani!') : t('Le parole che impari nelle lezioni diventano carte da ripassare qui.')}</p>
          <a class="btn" href="#/">${totalKnown ? t('Torna al percorso') : t('Inizia la prima lezione')}</a>
        </div>`;
      return;
    }
    const { item, unitId, letter } = cards[i];
    if (letter && !cards[i].shown) {
      const f = forms(letter);
      cards[i].shown = f[Math.floor(Math.random() * f.length)];
    }
    const front = letter
      ? `${arHtml(cards[i].shown, 'big')}${flipped ? `<span class="it">${esc(letter.name)}</span><span class="tr">${esc(letter.sound)}</span>` : `<span class="note">${icon('flip')} ${t('Tocca: che lettera è?')}</span>`}`
      : `${arHtml(item.ar, 'big')}
          ${flipped ? `${trHtml(item.tr)}<span class="it">${esc(item.it)}</span>` : `<span class="note">${icon('flip')} ${t('Tocca per vedere il significato')}</span>`}`;
    el.innerHTML = `
      <div class="page-head"><h1>${t('Carte')}</h1><p>${t('{n} di {total} da ripassare oggi', { n: i + 1, total: cards.length })}</p></div>
      <div class="page-body narrow ${store.settings().showTr ? '' : 'hide-tr'}">
        <button class="card flashcard" type="button" aria-pressed="${flipped}">
          ${front}
        </button>
        <div class="audio-row" style="margin:0">
          <button class="btn ghost" type="button" data-play>${icon('speaker')}${t('Ascolta')}</button>
        </div>
        ${flipped ? `
          <div class="rate">
            <button class="btn bad" type="button" data-g="0">${t('Di nuovo')}</button>
            <button class="btn ghost" type="button" data-g="1">${t('Difficile')}</button>
            <button class="btn ok" type="button" data-g="2">${t('La sapevo')}</button>
          </div>` : ''}
      </div>`;
    el.querySelector('.flashcard').addEventListener('click', () => { flipped = !flipped; draw(); });
    el.querySelector('[data-play]').addEventListener('click', () => audio.play(unitId, item));
    if (letter) el.querySelector('[data-play]').innerHTML = `${icon('speaker')}${t('Il nome')}`;
    el.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => {
      store.rateCard(cards[i].key, Number(b.dataset.g));
      if (b.dataset.g === '0') cards.push(cards[i]);
      i += 1; flipped = false; draw();
    }));
    if (flipped) el.querySelector('[data-g="2"]')?.focus();
  };
  draw();
}
