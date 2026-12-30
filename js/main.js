// Hash router: #/ home, #/lezione/<unit>/<lesson>, #/alfabeto, #/alfabeto/modulo|lezione|quiz/..., #/alfabeto/lettera/<id>, #/carte, #/ascolto, #/profilo, #/guida
import * as home from './views/home.js';
import * as lesson from './views/lesson.js';
import * as cards from './views/cards.js';
import * as listen from './views/listen.js';
import * as profile from './views/profile.js';
import * as practice from './views/practice.js';
import * as calibrate from './views/calibrate.js';
import * as guide from './views/guide.js';
import * as store from './store.js';
import { setShowVowels } from './util.js';

import * as alphabet from './views/alphabet.js';
import { t, lang, langSwitch, wireLangSwitch } from './i18n.js';

setShowVowels(store.settings().showVowels);

// index.html is written in Italian; translate what it already shows.
if (lang !== 'it') {
  document.documentElement.lang = lang;
  document.title = t(document.title);
  const desc = document.querySelector('meta[name="description"]');
  desc.content = t(desc.content);
  document.querySelectorAll('[data-t]').forEach((n) => { n.innerHTML = t(n.innerHTML); });
  document.querySelectorAll('[data-t-label]').forEach((n) => n.setAttribute('aria-label', t(n.getAttribute('aria-label'))));
}

const view = document.getElementById('main');
const tabbar = document.querySelector('.tabbar');

const routes = [
  [/^#\/lezione\/([\w-]+)\/(\d+)$/, (m) => lesson.render(view, m[1], m[2]), null],
  [/^#\/test\/(a1|a2|b1|b2|c1)$/i, (m) => lesson.renderTest(view, m[1].toUpperCase()), null],
  [/^#\/alfabeto\/lettera\/([\w-]+)$/, (m) => alphabet.renderLetter(view, m[1]), 'abc'],
  [/^#\/alfabeto\/modulo\/(\w+)$/, (m) => alphabet.renderModule(view, m[1]), 'abc'],
  [/^#\/alfabeto\/lezione\/(\w+)\/(\d+)$/, (m) => alphabet.renderLesson(view, m[1], m[2]), null],
  [/^#\/alfabeto\/test$/, () => alphabet.renderAbcTest(view), null],
  [/^#\/alfabeto\/quiz\/(\w+)$/, (m) => alphabet.renderQuiz(view, m[1]), null],
  [/^#\/tratti$/, () => alphabet.renderStrokeReview(view), 'abc'],
  [/^#\/alfabeto$/, () => alphabet.render(view), 'abc'],
  [/^#\/calibra$/, () => calibrate.render(view), 'listen'],
  [/^#\/parla$/, () => practice.render(view), 'listen'],
  [/^#\/carte$/, () => cards.render(view), 'cards'],
  [/^#\/ascolto$/, () => listen.render(view), 'listen'],
  [/^#\/guida$/, () => guide.render(view), null],
  [/^#\/profilo$/, () => profile.render(view), 'profile'],
  [/^(#\/?)?$/, () => home.render(view), 'home'],
];

const sideLang = document.querySelector('.side-lang');
sideLang.innerHTML = langSwitch(true);
wireLangSwitch(sideLang);

let rendering = 0;
async function route() {
  const hash = location.hash;
  const match = routes.find(([re]) => re.test(hash)) || routes[routes.length - 1];
  const [re, run, tab] = match;
  const id = ++rendering;
  view.className = 'view';
  tabbar.hidden = tab === null;
  tabbar.querySelectorAll('a').forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  try {
    await run(hash.match(re) || []);
  } catch (e) {
    console.error(e);
    if (id === rendering) view.innerHTML = `<div class="empty"><p>${t('Qualcosa è andato storto nel caricamento. Controlla la connessione e riprova.')}</p><a class="btn" href="#/">${t('Torna al percorso')}</a></div>`;
  }
  if (id === rendering) { window.scrollTo(0, 0); view.focus({ preventScroll: true }); }
}

// The very first visit starts with the guide on how to use the app.
if (/^(#\/?)?$/.test(location.hash) && !store.guideSeen() && !store.hasProgress()) history.replaceState(null, '', '#/guida');

window.addEventListener('hashchange', route);
route();


if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // When a new version takes over, reload once so the page runs the new code.
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !reloaded) { reloaded = true; location.reload(); }
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
}
