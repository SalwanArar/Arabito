// Profile: display settings and the backup code that moves progress between devices.
import * as store from '../store.js';
import { setShowVowels, esc, icon } from '../util.js';
import { t, lang, langSwitch, wireLangSwitch } from '../i18n.js';
import { readingGuide } from '../reading-guide.js';


export function render(el) {
  const s = store.settings();
  const st = store.get();
  const learned = Object.keys(st.cards).filter((k) => !k.startsWith('alfabeto/')).length;
  const lessons = Object.values(st.units).reduce((n, x) => n + (x?.done ?? 0), 0);
  const letters = store.lettersSeen().filter((id) => !['ta-marbuta', 'alif-maqsura', 'hamza', 'lam-alif', 'al'].includes(id)).length;

  el.innerHTML = `
    <div class="page-head"><h1>${t('Profilo')}</h1><p>${lessons} ${lessons === 1 ? t('lezione completata') : t('lezioni completate')} · ${learned} ${learned === 1 ? t('parola') : t('parole')} · <a href="#/alfabeto">${t('Alfabeto: {n} di {total} lettere', { n: letters, total: 28 })}${store.abcQuiz('test')?.passed ? t(', test superato') : ''}</a></p></div>
    <div class="page-body profile-grid">
      <section class="panel" aria-labelledby="h-lang">
        <h2 id="h-lang">${t('Lingua')}</h2>
        <p class="note">${t('Menu, spiegazioni e significati. I progressi restano gli stessi.')}</p>
        ${langSwitch()}
      </section>

      <section class="panel" aria-labelledby="h-guide">
        <h2 id="h-guide">${t('Come si usa Arabito')}</h2>
        <p>${t('Prova ogni esercizio una volta, senza cambiare i tuoi progressi.')}</p>
        <a class="btn ghost" style="justify-self:start" href="#/guida">${t('Apri la guida')} ${icon('arrow')}</a>
      </section>

      <section class="panel" aria-labelledby="h-show">
        <h2 id="h-show">${t('Lettura')}</h2>
        <label class="row"><span>${t('Mostra la trascrizione latina')}<br><span class="note">${t('Per esempio <i>kifik?</i> sotto l\'arabo')}</span></span>
          <input class="switch" type="checkbox" data-setting="showTr" ${s.showTr ? 'checked' : ''}></label>
        <label class="row"><span>${t('Mostra le vocali (حَرَكات)')}<br><span class="note">${t('Per esempio')} <span lang="ar" dir="rtl">مَرْحَبا</span> ${t('invece di')} <span lang="ar" dir="rtl">مرحبا</span></span></span>
          <input class="switch" type="checkbox" data-setting="showVowels" ${s.showVowels !== false ? 'checked' : ''}></label>
        <label class="row"><span>${t('Esercizi di scrittura nelle lezioni A1')}<br><span class="note">${t('Una parola da tracciare in ogni lezione')}</span></span>
          <input class="switch" type="checkbox" data-setting="writeA1" ${s.writeA1 !== false ? 'checked' : ''}></label>
        ${readingGuide() ? `<details class="guide"><summary>${esc(readingGuide().title)}</summary>${readingGuide().html}</details>` : ''}
      </section>

      <section class="panel panel-tall" aria-labelledby="h-code">
        <h2 id="h-code">${t('Codice di backup')}</h2>
        <p>${t('Copia il codice e incollalo su un altro dispositivo per portare con te i progressi. I progressi sono salvati solo su questo dispositivo: copia il codice ogni tanto per non perderli.')}</p>
        <div class="row" style="justify-content:flex-start;flex-wrap:wrap">
          <button class="btn ghost" type="button" data-copy>${t('Copia il codice')}</button>
          <span class="note copy-status" role="status"></span>
        </div>
        <label for="code-in" class="note">${t('Incolla un codice')}</label>
        <textarea id="code-in" name="backup-code" rows="3" spellcheck="false" autocomplete="off" placeholder="${t('Incolla qui il codice…')}"></textarea>
        <div class="row" style="justify-content:flex-start;flex-wrap:wrap">
          <button class="btn" type="button" data-load>${t('Carica il codice')}</button>
          <span class="note load-status" role="status"></span>
        </div>
      </section>

      <p class="note">${t('Arabito è gratuito e open source. Contenuti in revisione da un parlante nativo. Voce: Amina, generata con Leva-TTS (uso non commerciale, CC BY-NC 4.0); alcune parole sono registrate da un parlante nativo.')}</p>
    </div>`;

  wireLangSwitch(el);
  el.querySelectorAll('[data-setting]').forEach((x) => x.addEventListener('change', (e) => store.setSetting(x.dataset.setting, e.target.checked)));
  el.querySelector('[data-copy]').addEventListener('click', async () => {
    const out = el.querySelector('.copy-status');
    try { await navigator.clipboard.writeText(store.exportCode()); out.textContent = t('Copiato.'); }
    catch { el.querySelector('#code-in').value = store.exportCode(); out.textContent = t('Copia il codice dal riquadro qui sotto.'); }
  });
  el.querySelector('[data-load]').addEventListener('click', () => {
    const out = el.querySelector('.load-status');
    const v = el.querySelector('#code-in').value;
    if (!v.trim()) { out.textContent = t('Incolla prima un codice.'); return; }
    try {
      store.importCode(v);
      out.textContent = t('Progressi caricati.');
      // The code may come from a device set to the other language.
      if (store.settings().lang !== lang) location.reload();
    }
    catch { out.textContent = t('Codice non valido. Copialo di nuovo per intero.'); }
  });
}
