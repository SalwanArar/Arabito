// Optional cloud sync through Firebase (free Spark plan).
// Progress lives in Firestore at progress/{uid}. Local progress is always
// the source of truth on the device; the cloud copy is merged in on sign-in
// and whenever another device saves.
import { firebaseConfig } from './firebase-config.js';
import * as store from './store.js';

const V = '13.4.0';
const CDN = `https://www.gstatic.com/firebasejs/${V}`;

let fb = null;          // loaded Firebase modules and instances
let user = null;
let unsubDoc = null;
let pushTimer = null;
let applyingRemote = false;
const listeners = new Set();

export const enabled = () => Boolean(firebaseConfig);
export const currentUser = () => user;
export const onUser = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach((fn) => fn(user));

async function load() {
  if (fb || !enabled()) return fb;
  const [{ initializeApp }, auth, fs] = await Promise.all([
    import(`${CDN}/firebase-app.js`),
    import(`${CDN}/firebase-auth.js`),
    import(`${CDN}/firebase-firestore.js`),
  ]);
  const app = initializeApp(firebaseConfig);
  fb = { auth, fs, a: auth.getAuth(app), db: fs.getFirestore(app) };
  return fb;
}

export async function init() {
  if (!enabled()) return;
  try {
    const { auth, a } = await load();
    await auth.getRedirectResult(a).catch(() => {});
    auth.onAuthStateChanged(a, (u) => {
      user = u;
      emit();
      if (u) attach(u); else detach();
    });
    store.onChange(() => { if (user && !applyingRemote) schedulePush(); });
  } catch (e) {
    console.warn('Sync unavailable', e);
  }
}

function docRef(u) { return fb.fs.doc(fb.db, 'progress', u.uid); }

function attach(u) {
  detach();
  unsubDoc = fb.fs.onSnapshot(docRef(u), (snap) => {
    if (snap.metadata.hasPendingWrites) return;
    const remote = snap.exists() ? safeParse(snap.data().data) : null;
    applyingRemote = true;
    if (remote) store.merge(remote);
    applyingRemote = false;
    // Push when the cloud is empty or this device has something the cloud lacks.
    if (!remote || !store.same(store.get(), remote)) schedulePush(0);
  });
}

function detach() { if (unsubDoc) { unsubDoc(); unsubDoc = null; } }

function schedulePush(delay = 1500) {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(push, delay);
}

async function push() {
  if (!user) return;
  const s = store.get();
  try {
    await fb.fs.setDoc(docRef(user), { data: JSON.stringify(s), updatedAt: s.updatedAt });
  } catch (e) { console.warn('Sync push failed', e); }
}

const safeParse = (t) => { try { return JSON.parse(t); } catch { return null; } };

export async function signIn() {
  const { auth, a } = await load();
  const provider = new auth.GoogleAuthProvider();
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  // Installed apps on iOS block popups, so use a full-page redirect there.
  if (standalone) return auth.signInWithRedirect(a, provider);
  try { await auth.signInWithPopup(a, provider); }
  catch (e) { if (e.code === 'auth/popup-blocked') await auth.signInWithRedirect(a, provider); else throw e; }
}

export async function signOut() {
  const { auth, a } = await load();
  await auth.signOut(a);
}
