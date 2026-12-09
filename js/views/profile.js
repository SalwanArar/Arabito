// Profile: sync account, display settings and a backup code.
import * as store from '../store.js';
import * as sync from '../sync.js';
import { esc, icon } from '../util.js';

export function render(el) {
  const s = store.settings();
  const u = sync.currentUser();
  const st = store.get();
  const learned = Object.keys(st.cards).length;
  const lessons = Object.values(st.units).reduce((n, x) => n + (x?.done ?? 0), 0);

  el.innerHTML = `
    <div class="page-head"><h1>Profilo</h1><p>${lessons} ${lessons === 1 ? 'lezione completata' : 'lezioni completate'} · ${learned} ${learned === 1 ? 'parola' : 'parole'}</p></div>
    <div class="page-body profile-grid">
      <section class="panel" aria-labelledby="h-sync">
        <h2 id="h-sync">Sincronizza i tuoi progressi</h2>
        ${!sync.enabled() ? `<p>La sincronizzazione non è ancora attiva in questa versione. I progressi sono salvati su questo dispositivo; usa il codice qui sotto per spostarli.</p>`
          : u ? `<p>Accesso effettuato come <b>${esc(u.displayName || u.email || '')}</b>. I progressi si aggiornano su tutti i tuoi dispositivi.</p>
                 <button class="btn ghost" type="button" data-signout>Esci</button>`
              : `<p>Accedi per continuare da telefono, tablet o computer dove ti eri fermato.</p>
                 <button class="btn" type="button" data-signin>${icon('cloud')}Accedi con Google</button>
                 <p class="sync-error" role="alert" hidden></p>`}
      </section>

      <section class="panel" aria-labelledby="h-show">
        <h2 id="h-show">Lettura</h2>
        <label class="row"><span>Mostra la trascrizione latina<br><span class="note">Per esempio <i>kifik?</i> sotto l'arabo</span></span>
          <input class="switch" type="checkbox" data-setting="showTr" ${s.showTr ? 'checked' : ''}></label>
      </section>

      <section class="panel panel-tall" aria-labelledby="h-code">
        <h2 id="h-code">Codice di backup</h2>
        <p>Copia il codice e incollalo su un altro dispositivo per portare con te i progressi, anche senza account.</p>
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

  el.querySelector('[data-setting="showTr"]').addEventListener('change', (e) => store.setSetting('showTr', e.target.checked));
  el.querySelector('[data-signin]')?.addEventListener('click', async () => {
    try { await sync.signIn(); } catch (e) {
      const p = el.querySelector('.sync-error');
      p.hidden = false;
      p.textContent = 'Accesso non riuscito. Controlla la connessione e riprova.';
    }
  });
  el.querySelector('[data-signout]')?.addEventListener('click', () => sync.signOut());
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
