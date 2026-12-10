// Profile: display settings and the backup code that moves progress between devices.
import * as store from '../store.js';
import { setShowVowels } from '../util.js';


export function render(el) {
  const s = store.settings();
  const st = store.get();
  const learned = Object.keys(st.cards).filter((k) => !k.startsWith('alfabeto/')).length;
  const lessons = Object.values(st.units).reduce((n, x) => n + (x?.done ?? 0), 0);
  const letters = store.lettersSeen().filter((id) => !['ta-marbuta', 'alif-maqsura', 'hamza', 'lam-alif', 'al'].includes(id)).length;

  el.innerHTML = `
    <div class="page-head"><h1>Profilo</h1><p>${lessons} ${lessons === 1 ? 'lezione completata' : 'lezioni completate'} · ${learned} ${learned === 1 ? 'parola' : 'parole'} · <a href="#/alfabeto">Alfabeto: ${letters} di 28 lettere${store.abcQuiz('test')?.passed ? ', test superato' : ''}</a></p></div>
    <div class="page-body profile-grid">
      <section class="panel" aria-labelledby="h-show">
        <h2 id="h-show">Lettura</h2>
        <label class="row"><span>Mostra la trascrizione latina<br><span class="note">Per esempio <i>kifik?</i> sotto l'arabo</span></span>
          <input class="switch" type="checkbox" data-setting="showTr" ${s.showTr ? 'checked' : ''}></label>
        <label class="row"><span>Mostra le vocali (حَرَكات)<br><span class="note">Per esempio <span lang="ar" dir="rtl">مَرْحَبا</span> invece di <span lang="ar" dir="rtl">مرحبا</span></span></span>
          <input class="switch" type="checkbox" data-setting="showVowels" ${s.showVowels !== false ? 'checked' : ''}></label>
        <label class="row"><span>Esercizi di scrittura nelle lezioni A1<br><span class="note">Una parola da tracciare in ogni lezione</span></span>
          <input class="switch" type="checkbox" data-setting="writeA1" ${s.writeA1 !== false ? 'checked' : ''}></label>
      </section>

      <section class="panel panel-tall" aria-labelledby="h-code">
        <h2 id="h-code">Codice di backup</h2>
        <p>Copia il codice e incollalo su un altro dispositivo per portare con te i progressi. I progressi sono salvati solo su questo dispositivo: copia il codice ogni tanto per non perderli.</p>
        <div class="row" style="justify-content:flex-start;flex-wrap:wrap">
          <button class="btn ghost" type="button" data-copy>Copia il codice</button>
          <span class="note copy-status" role="status"></span>
        </div>
        <label for="code-in" class="note">Incolla un codice</label>
        <textarea id="code-in" name="backup-code" rows="3" spellcheck="false" autocomplete="off" placeholder="Incolla qui il codice…"></textarea>
        <div class="row" style="justify-content:flex-start;flex-wrap:wrap">
          <button class="btn" type="button" data-load>Carica il codice</button>
          <span class="note load-status" role="status"></span>
        </div>
      </section>

      <p class="note">Arabito è gratuito e open source. Contenuti in revisione da un parlante nativo. Voce: Amina, generata con Leva-TTS (uso non commerciale, CC BY-NC 4.0); alcune parole sono registrate da un parlante nativo.</p>
    </div>`;

  el.querySelectorAll('[data-setting]').forEach((x) => x.addEventListener('change', (e) => store.setSetting(x.dataset.setting, e.target.checked)));
  el.querySelector('[data-copy]').addEventListener('click', async () => {
    const out = el.querySelector('.copy-status');
    try { await navigator.clipboard.writeText(store.exportCode()); out.textContent = 'Copiato.'; }
    catch { el.querySelector('#code-in').value = store.exportCode(); out.textContent = 'Copia il codice dal riquadro qui sotto.'; }
  });
  el.querySelector('[data-load]').addEventListener('click', () => {
    const out = el.querySelector('.load-status');
    const v = el.querySelector('#code-in').value;
    if (!v.trim()) { out.textContent = 'Incolla prima un codice.'; return; }
    try { store.importCode(v); out.textContent = 'Progressi caricati.'; }
    catch { out.textContent = 'Codice non valido. Copialo di nuovo per intero.'; }
  });
}
