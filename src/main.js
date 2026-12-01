import './styles.css';
import { loadContent, melodyNotes } from './content.js';
import { KEY_MAP, KEY_STRING, STRINGS, midiToName, pitchHue, pitchToMidi } from './notes.js';
import { stepKey, prettyKey, describeSignature, signature } from './keysig.js';
import { MelodyMatcher } from './melody.js';
import { createSheet } from './sheet.js';
import { createReveal } from './reveal.js';
import { RENDERERS, h } from './panels.js';
import { renderMenu } from './menu.js';
import { Input } from './input.js';
import * as audio from './audio.js';

const content = loadContent();
const { settings, melodies, site } = content;

const app = document.getElementById('app');
const roomEl = document.getElementById('room');
const menuEl = document.getElementById('menu-root');

// Devices without a fine pointer and hover (phones, most tablets) start on the menu.
const touchOnly = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
const roomHref = touchOnly ? '/?room' : '/';

// ---------------------------------------------------------------- state

const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const state = {
  key: settings.defaultKey,
  melodyIndex: Math.max(0, melodies.findIndex((m) => m.notes.length)),
  showLetters: true,
  reducedMotion: motionQuery.matches || settings.startWithReducedMotion,
  motionChosen: false,
  heldKey: null,
  modifier: 0,
  playing: null,
  bowSpeed: 0,
  progress: -1,
  view: null,
};

const isReducedMotion = () => state.reducedMotion;
const currentMelody = () => melodies[state.melodyIndex] || null;

// --------------------------------------------------------------- toggles

const toggles = new Set();
function makeToggle(label, get, set) {
  const btn = h('button', { type: 'button', class: 'toggle', 'aria-pressed': String(get()) },
    h('span', { class: 'toggle-label' }, label),
    h('span', { class: 'toggle-state', 'aria-hidden': 'true' }));
  const sync = () => {
    btn.setAttribute('aria-pressed', String(get()));
    btn.querySelector('.toggle-state').textContent = get() ? 'On' : 'Off';
  };
  btn.addEventListener('click', () => {
    set(!get());
    toggles.forEach((t) => t());
  });
  sync();
  toggles.add(sync);
  return btn;
}

function applyMotion() {
  document.documentElement.classList.toggle('reduced-motion', state.reducedMotion);
}
const motionToggle = () => makeToggle('Reduce motion', () => state.reducedMotion, (v) => {
  state.reducedMotion = v;
  state.motionChosen = true;
  applyMotion();
});
motionQuery.addEventListener?.('change', (e) => {
  if (state.motionChosen) return;
  state.reducedMotion = e.matches || settings.startWithReducedMotion;
  applyMotion();
  toggles.forEach((t) => t());
});
applyMotion();

// ---------------------------------------------------------------- reveal

const reveal = createReveal({ appRoot: app, isReducedMotion, intensity: settings.revealIntensity });

function openPanel(name, { hues = [] } = {}) {
  const render = RENDERERS[name];
  if (!render) return;
  input?.reset();
  audio.stopNote();
  clearToast();
  const { el, labelId } = render(content);
  reveal.show(el, { labelId, hues });
}

// ------------------------------------------------------------------ toast

const toast = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
document.body.appendChild(toast);
let toastTimer = 0;
function clearToast() {
  clearTimeout(toastTimer);
  toast.classList.remove('shown');
  toast.textContent = '';
}
function say(msg) {
  toast.textContent = msg;
  toast.classList.add('shown');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('shown'), 3200);
}

// ------------------------------------------------------------------- menu

function showMenu() {
  state.view = 'menu';
  clearToast();
  input?.reset();
  audio.stopNote();
  roomEl.hidden = true;
  menuEl.hidden = false;
  menuEl.replaceChildren(renderMenu(content, {
    openPanel,
    onRoomLink: navigate,
    roomHref,
    touchOnly,
    motionToggle: motionToggle(),
  }));
  document.title = `${site.name} · Menu`;
  menuEl.querySelector('h1')?.focus({ preventScroll: true });
}

// ------------------------------------------------------------------- room

let scene = null;
let input = null;
let sheet = null;
let matcher = null;
let roomUi = null;
let roomFailed = false;

function keyLetterSummary() {
  const sig = signature(state.key);
  const marks = sig.sharps.length ? '♯'.repeat(sig.sharps.length) : sig.flats.length ? '♭'.repeat(sig.flats.length) : '♮';
  return marks;
}

function redrawSheet() {
  if (!sheet) return;
  const melody = currentMelody();
  const progress = matcher && melody ? matcher.progress(melody, performance.now()) : 0;
  state.progress = progress;
  sheet.draw({ melody, keyName: state.key, showLetters: state.showLetters, progress });
  scene?.sheetUpdated();
}

function setKey(key) {
  state.key = key;
  if (roomUi) {
    roomUi.dialName.textContent = prettyKey(key);
    roomUi.dialMarks.textContent = keyLetterSummary();
    roomUi.dial.setAttribute('aria-label', `Key signature: ${prettyKey(key)}, ${describeSignature(key)}. Activate for the next key, or press [ and ].`);
  }
  redrawSheet();
}

function selectMelody(i, { applyKey = true } = {}) {
  if (!melodies.length) return;
  state.melodyIndex = (i + melodies.length) % melodies.length;
  const m = currentMelody();
  if (applyKey && m.key) setKey(m.key);
  else redrawSheet();
  if (roomUi) {
    roomUi.melodyName.textContent = m.title;
    roomUi.melodyCount.textContent = `${state.melodyIndex + 1} of ${melodies.length}`;
  }
  if (!m.notes.length) say('Melody not yet added');
}

function updateNowPlaying() {
  if (!roomUi) return;
  const parts = [];
  if (state.playing !== null) parts.push(`Playing ${midiToName(state.playing).replace('#', '♯')}`);
  else if (state.heldKey) parts.push(`Holding ${state.heldKey.toUpperCase()} (${STRINGS[KEY_STRING[state.heldKey]]} string): move the mouse to bow`);
  else parts.push('Hold a key and move the mouse to bow');
  if (state.modifier < 0) parts.push('next note lowered (♭)');
  if (state.modifier > 0) parts.push('next note raised (♯)');
  roomUi.now.textContent = parts.join(' · ');
}

function buildRoomUi() {
  const dialName = h('span', { class: 'dial-name' });
  const dialMarks = h('span', { class: 'dial-marks', 'aria-hidden': 'true' });
  const dial = h('button', { type: 'button', class: 'key-dial' }, dialMarks, dialName);
  dial.addEventListener('click', (e) => setKey(stepKey(state.key, e.shiftKey ? -1 : 1)));
  dial.addEventListener('contextmenu', (e) => { e.preventDefault(); setKey(stepKey(state.key, -1)); });

  const melodyName = h('span', { class: 'melody-name' });
  const melodyCount = h('span', { class: 'melody-count' });
  const now = h('p', { class: 'now-playing' });

  const lettersToggle = makeToggle('Key letters', () => state.showLetters, (v) => { state.showLetters = v; redrawSheet(); });
  const soundToggle = makeToggle('Sound', () => !audio.isMuted(), (v) => audio.setMuted(!v));

  const keyRows = [
    ['G string', 'z x c v', 'G A B C'],
    ['D string', 'a s d f', 'D E F G'],
    ['A string', 'q w e r', 'A B C D'],
    ['E string', '1 2 3 4', 'E F G A'],
  ];
  // Open on large screens; on smaller ones it starts folded so the stand stays visible.
  const roomy = window.innerWidth >= 1200 && window.innerHeight >= 760;
  const help = h('details', { class: 'help', open: roomy },
    h('summary', {}, 'How to play'),
    h('ul', { class: 'help-list' },
      h('li', {}, 'Hold a note key with your left hand, then move the mouse sideways across the strings to bow.'),
      h('li', {}, 'Before bowing: left-click lowers the note a semitone (↓ on the sheet), right-click raises it (↑).'),
      h('li', {}, 'No mouse? Hold Space and press ← or →.'),
      h('li', {}, 'The key dial on the stand sets sharps and flats. Click it or press [ and ].'),
      h('li', {}, 'Play a melody from the sheet to open a panel.'),
    ),
    h('table', { class: 'keymap' },
      h('caption', { class: 'visually-hidden' }, 'Key map'),
      h('tbody', {}, keyRows.map(([s, keys, notes]) => h('tr', {},
        h('th', { scope: 'row' }, s), h('td', { class: 'keys' }, keys), h('td', {}, notes)))),
    ),
  );

  const devLines = import.meta.env.DEV ? melodyNotes(melodies) : [];
  const ui = h('div', { class: 'hud' },
    h('div', { class: 'hud-top' },
      h('a', { class: 'skip-link', href: '/menu', onclick: navigate }, 'Skip to menu'),
      h('p', { class: 'hud-name' }, site.name),
      h('div', { class: 'hud-toggles', role: 'group', 'aria-label': 'Settings' }, lettersToggle, motionToggle(), soundToggle),
    ),
    help,
    h('div', { class: 'hud-bottom' },
      h('div', { class: 'melody-picker', role: 'group', 'aria-label': 'Melody on the stand' },
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Previous melody', onclick: () => selectMelody(state.melodyIndex - 1) }, '‹'),
        h('div', { class: 'melody-label', 'aria-live': 'polite' }, melodyName, melodyCount),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Next melody', onclick: () => selectMelody(state.melodyIndex + 1) }, '›'),
      ),
      now,
    ),
    dial,
    import.meta.env.DEV && devLines.length ? h('aside', { class: 'dev-notes dev-notes-room', 'aria-label': 'Development notes' },
      h('p', { class: 'dev-notes-title' }, 'Dev only: melodies'),
      h('ul', {}, devLines.map((l) => h('li', {}, l)))) : null,
  );
  return { ui, dial, dialName, dialMarks, melodyName, melodyCount, now };
}

function onMatched(melody) {
  if (!melody.reveal) {
    say(`${melody.title}: this melody does not open a panel yet.`);
    return;
  }
  const hues = melody.notes.map((n) => pitchHue(pitchToMidi(n)));
  // Let the last note ring before the reveal.
  setTimeout(() => {
    if (state.view === 'room' && !reveal.isOpen()) openPanel(melody.reveal, { hues });
  }, 650);
}

async function initRoom() {
  sheet = createSheet();
  matcher = new MelodyMatcher(melodies);
  const { createScene } = await import('./scene.js');
  try {
    scene = createScene(roomEl, { sheetCanvas: sheet.canvas, isReducedMotion });
  } catch (err) {
    console.error(err);
    roomFailed = true;
    say('3D is not available in this browser, so here is the menu.');
    return false;
  }
  roomUi = buildRoomUi();
  roomEl.appendChild(roomUi.ui);

  input = new Input({
    surface: roomEl,
    getKey: () => state.key,
    isActive: () => state.view === 'room' && !reveal.isOpen(),
    onGesture: () => audio.unlockAudio(),
    onKeyStep: (d) => setKey(stepKey(state.key, d)),
    onHeld: (key) => {
      state.heldKey = key;
      if (key) scene.violin.setBow(input.bowPos, KEY_STRING[key]);
      updateNowPlaying();
    },
    onModifier: (m) => { state.modifier = m; updateNowPlaying(); },
    onBow: (pos, speed) => {
      state.bowSpeed = speed;
      scene.violin.setBow(pos, null);
      audio.setBowSpeed(speed);
    },
    onStrokeStart: ({ key, midi }) => {
      state.playing = midi;
      audio.startNote(midi);
      audio.setBowSpeed(state.bowSpeed);
      scene.violin.setBow(input.bowPos, KEY_STRING[key]);
      scene.violin.setActiveString(KEY_STRING[key]);
      updateNowPlaying();
      const matched = matcher.push(midi, performance.now());
      redrawSheet();
      if (matched) onMatched(matched);
    },
    onStrokeEnd: () => {
      state.playing = null;
      audio.stopNote();
      scene.violin.setActiveString(null);
      updateNowPlaying();
    },
  });

  setKey(state.key);
  selectMelody(state.melodyIndex, { applyKey: false });
  updateNowPlaying();
  document.fonts?.load('700 48px Caveat').then(redrawSheet).catch(() => {});

  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (state.view === 'room' && !reveal.isOpen()) {
      input.update(now, dt);
      const melody = currentMelody();
      if (melody && matcher.progress(melody, now) !== state.progress) redrawSheet();
      const p = scene.dialScreenPosition();
      roomUi.dial.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-100%, -50%)`;
      scene.render(dt, { speed: state.bowSpeed });
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return true;
}

let roomReady = null;
async function showRoom() {
  state.view = 'room';
  menuEl.hidden = true;
  menuEl.replaceChildren();
  roomEl.hidden = false;
  document.title = `${site.name} · Practice room`;
  if (!roomReady) roomReady = initRoom();
  const ok = await roomReady;
  if (!ok || roomFailed) {
    showMenu();
    return;
  }
  roomEl.querySelector('.skip-link')?.focus({ preventScroll: true });
}

// ----------------------------------------------------------------- routing

function route() {
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const wantsRoom = new URLSearchParams(location.search).has('room');
  if (reveal.isOpen()) reveal.hide();
  if (path === '/menu' || (touchOnly && !wantsRoom) || roomFailed) showMenu();
  else showRoom();
}

function navigate(e) {
  const a = e.currentTarget;
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  history.pushState({}, '', a.getAttribute('href'));
  route();
}

window.addEventListener('popstate', route);
route();

// Keep the key map importable for debugging in the console during development.
if (import.meta.env.DEV) window.__violin = { KEY_MAP, state, content, get matcher() { return matcher; } };
