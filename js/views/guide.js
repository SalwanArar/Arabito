// How to use Arabito (#/guida): a short tour where the learner tries the real
// controls once, on example content. Nothing done here counts as progress.
// It opens by itself on a first visit and stays reachable from the home page
// and the profile. It runs inside the lesson runner (lesson.js run).
import { getUnit } from '../data.js';
import * as store from '../store.js';
import * as audio from '../audio.js';
import * as speak from '../speak.js';
import { esc, icon, arHtml, trHtml } from '../util.js';
import { t, pick, langSwitch, wireLangSwitch } from '../i18n.js';
import { createPad, letterGlyph } from '../trace.js';
import { getAlphabet } from './alphabet.js';
import { run } from './lesson.js';

const UNIT = 'a1-u01';

export async function render(el) {
  const [unit, abc] = await Promise.all([getUnit(UNIT), getAlphabet()]);
  const word = unit.byId.marhaba;
  const options = ['shukran', 'marhaba', 'maa-salame', 'sabah-elkher'].map((id) => unit.byId[id]);
  const letter = abc.byId.ba;
  store.markGuideSeen();
  run(el, {
    kicker: t('Come si usa Arabito'),
    closeLabel: t('Chiudi la guida'),
    queue: [
      { type: 'welcome' },
      { type: 'word', item: word },
      { type: 'answer', item: word, options },
      { type: 'speak-try', item: word },
      { type: 'write', letter },
      { type: 'card', item: word },
      { type: 'path' },
      { type: 'places' },
    ],
    custom: steps,
    finish: () => done(el),
  });
}

const foot = (label = t('Avanti')) => `<div class="lesson-foot"><button class="btn block" type="button" data-next>${label}</button></div>`;
const wireNext = (ctx) => ctx.el.querySelector('[data-next]').addEventListener('click', ctx.next);
const lead = (html) => `<p class="guide-lead">${html}</p>`;
const rows = (list) => `<ul class="guide-rows" role="list">${list.map(([mark, title, text]) => `<li>${mark}<div><b>${title}</b><span>${text}</span></div></li>`).join('')}</ul>`;
const swatch = (file) => `<span class="swatch"><img src="assets/marble/${file}.svg" alt="" width="52" height="52"></span>`;
const badge = (name) => `<span class="guide-badge">${icon(name)}</span>`;

const steps = {
  welcome(s, ctx) {
    ctx.shell(`
      <h1 class="prompt">${pick({ it: 'Impara a usare Arabito provandolo', nl: 'Leer Arabito kennen door het uit te proberen' })}</h1>
      ${lead(pick({
    it: 'In 8 brevi passi provi una volta ogni esercizio: ascoltare, rispondere, parlare, scrivere e ripassare. È solo una prova, quindi puoi sbagliare: non cambia i tuoi progressi.',
    nl: 'In 8 korte stappen probeer je elke oefening één keer: luisteren, antwoorden, spreken, schrijven en herhalen. Het is maar een proef, dus fouten maken mag: je voortgang verandert niet.',
  }))}
      <div class="panel"><h2>${t('Lingua')}</h2>${langSwitch()}</div>
      <p class="note">${pick({ it: 'Usi già Arabito su un altro dispositivo?', nl: 'Gebruik je Arabito al op een ander apparaat?' })} <a href="#/profilo">${t('Carica il codice')}</a></p>`,
    `<div class="lesson-foot split"><a class="btn ghost" href="#/">${t('Salta la guida')}</a><button class="btn" type="button" data-next>${t('Inizia')}</button></div>`);
    wireLangSwitch(ctx.el);
    wireNext(ctx);
  },

  word({ item }, ctx) {
    ctx.shell(`
      <h1 class="prompt">${pick({ it: 'Ogni parola si legge in tre modi', nl: 'Elk woord zie je op drie manieren' })}</h1>
      <div class="card">
        ${arHtml(item.ar, 'big')}
        ${trHtml(item.tr)}
        <div class="it">${esc(item.it)}</div>
        ${ctx.audioButtons()}
      </div>
      ${rows([
    [arHtml('ع', 'guide-sign'), pick({ it: 'In arabo', nl: 'In het Arabisch' }), pick({ it: 'Si legge da destra a sinistra.', nl: 'Je leest van rechts naar links.' })],
    ['<i class="guide-sign" translate="no">7</i>', pick({ it: 'In lettere latine', nl: 'In Latijnse letters' }), pick({ it: 'Ti dice come si pronuncia. I numeri sono suoni che l\'italiano non ha: 7 è una h forte, dalla gola.', nl: 'Zo spreek je het uit. De cijfers zijn klanken die het Nederlands niet heeft: 7 is een sterke h, diep uit de keel.' })],
    [badge('speaker'), pick({ it: 'Prova ora', nl: 'Probeer het nu' }), pick({ it: 'Tocca «Ascolta», poi «Lento» per sentire bene ogni suono.', nl: `Tik op «${t('Ascolta')}» en daarna op «${t('Lento')}» om elke klank goed te horen.` })],
  ])}`, foot());
    ctx.el.querySelector('.lesson-body').classList.remove('hide-tr'); // this step explains it
    ctx.wireAudio((slow) => audio.play(UNIT, item, { slow }));
    wireNext(ctx);
  },

  answer({ item, options }, ctx) {
    ctx.shell(`
      <h1 class="prompt">${t('Ascolta e scegli il significato')}</h1>
      ${lead(pick({
    it: 'Dopo le parole nuove arrivano le domande. Tocca la risposta che ti sembra giusta.',
    nl: 'Na de nieuwe woorden komen de vragen. Tik op het antwoord dat volgens jou klopt.',
  }))}
      <div class="card">${arHtml(item.ar, 'big')}${trHtml(item.tr)}${ctx.audioButtons()}</div>
      <div class="options" role="radiogroup" aria-label="${t('Risposte')}">
        ${options.map((o) => `<button class="option" type="button" role="radio" aria-checked="false" data-v="${esc(o.id)}">${esc(o.it)}</button>`).join('')}
      </div>`);
    ctx.wireAudio((slow) => audio.play(UNIT, item, { slow }));
    ctx.el.querySelectorAll('.option').forEach((b) => b.addEventListener('click', () => {
      if (!ctx.answer()) return;
      const ok = b.dataset.v === item.id;
      ctx.mark(b, ok, (x) => x.dataset.v === item.id);
      ctx.feedback(ok, `${ok ? '' : `${t('<b>{tr}</b> significa «{meaning}».', { tr: esc(item.tr), meaning: esc(item.it) })} `}${pick({
        it: 'Nelle lezioni, una domanda sbagliata torna una volta alla fine, così la riprovi.',
        nl: 'In de lessen komt een foute vraag aan het eind één keer terug, zodat je het opnieuw kunt proberen.',
      })}`);
    }));
  },

  'speak-try'({ item }, ctx) {
    ctx.shell(`
      <h1 class="prompt">${t('Dillo ad alta voce')}</h1>
      ${lead(pick({
    it: 'Ascolta Amina, la voce di Arabito. Poi tocca «Registra», ripeti la parola e tocca «Stop». Senti le due voci una dopo l\'altra e giudichi tu: non c\'è un voto.',
    nl: `Luister naar Amina, de stem van Arabito. Tik dan op «${t('Registra')}», zeg het woord na en tik op «Stop». Je hoort de twee stemmen na elkaar en oordeelt zelf: je krijgt geen cijfer.`,
  }))}
      ${speak.cardHtml(item)}
      <p class="note">${pick({
    it: 'Il browser ti chiede il permesso di usare il microfono. La registrazione resta sul tuo dispositivo e non viene salvata. Se in una lezione non puoi parlare, tocca «Ora non posso»: questi esercizi si fermano per un\'ora.',
    nl: `Je browser vraagt of de microfoon aan mag. De opname blijft op je apparaat en wordt niet bewaard. Kun je tijdens een les niet praten? Tik op «${t('Ora non posso')}»: deze oefeningen stoppen dan een uur.`,
  })}</p>`, foot());
    ctx.onLeave(speak.wire(ctx.el, UNIT, item));
    wireNext(ctx);
  },

  async write({ letter }, ctx) {
    const glyph = await letterGlyph(letter.id, 'iso');
    if (!glyph) { ctx.next(); return; }
    ctx.shell(`
      <h1 class="prompt">${pick({ it: 'Scrivi con il dito, la penna o il mouse', nl: 'Schrijf met je vinger, een pen of de muis' })}</h1>
      ${lead(pick({
    it: `Questa è la lettera ${esc(letter.name)}. Guarda come si scrive, poi parti dal punto rosa e segui la traccia. Prima la linea, alla fine il puntino.`,
    nl: `Dit is de letter ${esc(letter.name)}. Kijk hoe je hem schrijft, begin dan bij de roze stip en volg het spoor. Eerst de lijn, op het eind de punt.`,
  }))}
      <div class="trace-box"></div>
      <p class="trace-hint" role="status"></p>
      <div class="trace-tools">
        <button class="btn ghost" type="button" data-demo>${icon('play')}${t('Guarda')}</button>
        <button class="btn ghost" type="button" data-clear>${icon('x')}${t('Cancella')}</button>
        <button class="btn ghost" type="button" data-check disabled>${icon('check')}${t('Controlla')}</button>
      </div>`, foot());
    const $ = (q) => ctx.el.querySelector(q);
    const host = $('.trace-box'), hint = $('.trace-hint'), check = $('[data-check]');
    const pad = createPad(host, glyph, { mode: 'guide', label: t('Pagina per scrivere {what}', { what: letter.name }) });
    host.addEventListener('trace:change', () => { check.disabled = !pad.strokes().length; });
    $('[data-demo]').addEventListener('click', () => pad.demo());
    $('[data-clear]').addEventListener('click', () => { pad.clear(); hint.textContent = ''; });
    check.addEventListener('click', () => {
      const res = pad.check();
      hint.classList.toggle('ok', res.ok);
      hint.textContent = res.ok ? res.msg : `${res.msg} ${t('Cancella e riprova.')}`;
    });
    pad.demo();
    wireNext(ctx);
  },

  card({ item }, ctx) {
    const said = [
      pick({ it: '«Di nuovo»: la carta torna subito, in questo ripasso.', nl: `«${t('Di nuovo')}»: de kaart komt meteen terug, in deze ronde.` }),
      pick({ it: '«Difficile»: la carta torna presto.', nl: `«${t('Difficile')}»: de kaart komt snel terug.` }),
      pick({ it: '«La sapevo»: la carta torna sempre più tardi, fino a 16 giorni dopo.', nl: `«${t('La sapevo')}»: de kaart komt steeds later terug, tot 16 dagen later.` }),
    ];
    ctx.shell(`
      <h1 class="prompt">${pick({ it: 'Ripassa con le carte', nl: 'Herhaal met de kaarten' })}</h1>
      ${lead(pick({
    it: 'Le parole di ogni lezione diventano carte. Prova a ricordare il significato, poi tocca la carta per girarla e di\' quanto la sapevi.',
    nl: 'De woorden van elke les worden kaarten. Probeer de betekenis te bedenken, tik op de kaart om hem om te draaien en zeg hoe goed je het wist.',
  }))}
      <button class="card flashcard guide-card" type="button" aria-pressed="false"></button>
      <div class="rate" hidden>
        <button class="btn bad" type="button" data-g="0">${t('Di nuovo')}</button>
        <button class="btn ghost" type="button" data-g="1">${t('Difficile')}</button>
        <button class="btn ok" type="button" data-g="2">${t('La sapevo')}</button>
      </div>
      <p class="guide-said" role="status"></p>`, foot());
    const card = ctx.el.querySelector('.flashcard');
    let flipped = false;
    const draw = () => {
      card.setAttribute('aria-pressed', flipped);
      card.innerHTML = `${arHtml(item.ar, 'big')}${flipped
        ? `${trHtml(item.tr)}<span class="it">${esc(item.it)}</span>`
        : `<span class="note">${icon('flip')} ${t('Tocca per vedere il significato')}</span>`}`;
      if (flipped) ctx.el.querySelector('.rate').hidden = false;
    };
    card.addEventListener('click', () => { flipped = !flipped; draw(); });
    ctx.el.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => {
      ctx.el.querySelector('.guide-said').textContent = said[Number(b.dataset.g)];
    }));
    draw();
    wireNext(ctx);
  },

  path(s, ctx) {
    ctx.shell(`
      <h1 class="prompt">${pick({ it: 'Segui il percorso, un\'unità alla volta', nl: 'Volg de route, unit voor unit' })}</h1>
      ${lead(pick({
    it: 'Ogni unità ha più lezioni. Il pulsante in alto nella pagina iniziale riprende sempre da dove eri.',
    nl: 'Elke unit heeft meerdere lessen. Met de knop bovenaan de startpagina ga je altijd verder waar je was.',
  }))}
      ${rows([
    [swatch('current'), pick({ it: 'Carta a righe: in corso', nl: 'Gestreept papier: bezig' }), pick({ it: 'È l\'unità da fare ora.', nl: 'Dit is de unit die nu aan de beurt is.' })],
    [swatch('done-1'), pick({ it: 'Carta marmorizzata: completata', nl: 'Gemarmerd papier: voltooid' }), pick({ it: 'Puoi riaprirla quando vuoi.', nl: 'Je kunt hem altijd weer openen.' })],
    [`<span class="swatch locked">${icon('lock')}</span>`, pick({ it: 'Lucchetto: bloccata', nl: 'Slotje: nog dicht' }), pick({ it: 'Si apre quando finisci l\'unità prima.', nl: 'Gaat open als je de vorige unit afmaakt.' })],
    [`<span class="swatch trophy">${icon('trophy')}</span>`, pick({ it: 'Test di fine livello', nl: 'Toets aan het eind van het niveau' }), pick({ it: 'Si apre dopo tutte le unità. Con l\'80% di risposte giuste sblocchi il livello successivo.', nl: 'Gaat open na alle units. Met 80% goede antwoorden open je het volgende niveau.' })],
  ])}`, foot());
    wireNext(ctx);
  },

  places(s, ctx) {
    ctx.shell(`
      <h1 class="prompt">${pick({ it: 'Dove trovi ogni cosa', nl: 'Waar je alles vindt' })}</h1>
      ${lead(pick({
    it: 'Un buon ritmo per ogni giorno: una lezione, poi le carte da ripassare, poi un po\' di pratica.',
    nl: 'Een goed ritme voor elke dag: één les, dan je kaarten herhalen, dan nog even oefenen.',
  }))}
      ${rows([
    [badge('path'), t('Percorso'), pick({ it: 'Le lezioni, in ordine.', nl: 'De lessen, op volgorde.' })],
    [badge('nib'), t('Alfabeto'), pick({ it: 'Leggere e scrivere le lettere. Consigliato prima di A1.', nl: 'De letters lezen en schrijven. Aanbevolen vóór A1.' })],
    [badge('cards'), t('Carte'), pick({ it: 'Le parole da ripassare oggi.', nl: 'De woorden om vandaag te herhalen.' })],
    [badge('headphones'), t('Pratica'), pick({ it: 'Ascolto e pronuncia delle parole già imparate.', nl: 'Luisteren en spreken met woorden die je al kent.' })],
    [badge('user'), t('Profilo'), pick({ it: 'Lingua, aiuti per la lettura e codice di backup.', nl: 'Taal, hulp bij het lezen en je back-upcode.' })],
  ])}
      <p class="guide-tip"><b>${pick({ it: 'Non perdere i progressi.', nl: 'Raak je voortgang niet kwijt.' })}</b> ${pick({
    it: 'Sono salvati solo su questo dispositivo. In Profilo copia ogni tanto il codice di backup e incollalo sul telefono, sul tablet o sul computer per continuare lì.',
    nl: `Die staat alleen op dit apparaat. Kopieer in «${t('Profilo')}» af en toe je back-upcode en plak hem op je telefoon, tablet of computer om daar verder te gaan.`,
  })}</p>`, foot(t('Fine')));
    wireNext(ctx);
  },
};

function done(el) {
  const started = store.hasProgress();
  el.innerHTML = `
    <div class="done-screen">
      <div class="done-swatch"><img src="assets/marble/done-2.svg" alt=""></div>
      <h1 class="prompt">${pick({ it: 'Ora sai come funziona', nl: 'Nu weet je hoe het werkt' })}</h1>
      <p class="note" style="font-size:var(--text-md);max-width:36ch">${started ? '' : `${pick({
    it: 'Se non leggi ancora l\'arabo, comincia dall\'alfabeto. Se vuoi parlare subito, vai alla prima lezione.',
    nl: 'Lees je nog geen Arabisch? Begin dan met het alfabet. Wil je meteen praten, ga dan naar de eerste les.',
  })} `}${pick({ it: 'Ritrovi questa guida nel profilo.', nl: 'Je vindt deze uitleg terug in je profiel.' })}</p>
      <div style="display:grid;gap:10px;width:100%;max-width:320px">
        ${started
    ? `<a class="btn block" href="#/">${t('Torna al percorso')}</a>`
    : `<a class="btn block" href="#/alfabeto">${t('Comincia dall\'alfabeto')} ${icon('arrow')}</a>
        <a class="btn ghost block" href="#/lezione/${UNIT}/0">${t('Vai alla prima lezione')}</a>`}
      </div>
    </div>`;
  el.querySelector('.btn')?.focus();
}
