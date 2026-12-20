// ---------------------------------------------------------------------------
// Page-wide volume control. Included on every page of the experience.
//
// One master level (0..1) scales every sound the page plays:
//   - every <audio>/<video> element, parsed from HTML, created with
//     document.createElement, or created with `new Audio()`;
//   - each element keeps the volume its own code asked for (e.g. the
//     background track at 0.5), and the audible level is requested x master.
//
// How: HTMLMediaElement.prototype.volume is wrapped so that the value the
// code sets is stored, and the native volume is set to requested x master.
// Reading `.volume` returns the audible (scaled) level. The wrap runs at
// module load, so this file must be loaded before any page script that
// plays audio.
//
// Persistence: sessionStorage, like the rest of the per-visit state in this
// app (backgroundMusicState, passwordScreenUnlocked). It survives navigation
// between pages in the same tab, and a new visit starts at full volume.
// ---------------------------------------------------------------------------
import './styles/volume.css';

const STORAGE_KEY = 'paraleloVolume';

const clamp01 = (value) => Math.min(1, Math.max(0, value));

function readStored() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const n = raw === null ? NaN : Number(raw);
    return Number.isFinite(n) ? clamp01(n) : 1;
  } catch {
    return 1;
  }
}

function store(value) {
  try { sessionStorage.setItem(STORAGE_KEY, String(value)); } catch { /* storage disabled */ }
}

let master = readStored();

// The native property descriptor, captured before we wrap it.
const nativeVolume = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume');
const requested = new WeakMap(); // element -> volume the page code asked for (0..1)
const known = new Set();         // elements that have had a volume set (for master changes)

function applyTo(el) {
  const want = requested.has(el) ? requested.get(el) : 1;
  nativeVolume.set.call(el, clamp01(want * master));
}

Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
  configurable: true,
  enumerable: nativeVolume.enumerable,
  get() {
    return nativeVolume.get.call(this);
  },
  set(value) {
    const n = Number(value);
    const want = Number.isFinite(n) ? clamp01(n) : 1;
    requested.set(this, want);
    known.add(this);
    applyTo(this);
  },
});

// Elements that never had a volume set (parsed from HTML, or created without
// one) still need the master level before they sound.
document.addEventListener(
  'loadstart',
  (event) => {
    if (event.target instanceof HTMLMediaElement) applyTo(event.target);
  },
  true,
);

// `new Audio()` elements are detached, so their events never reach document.
// Apply the master level at creation as well.
const NativeAudio = window.Audio;
function PageAudio(src) {
  const audio = src === undefined ? new NativeAudio() : new NativeAudio(src);
  applyTo(audio);
  return audio;
}
PageAudio.prototype = NativeAudio.prototype;
window.Audio = PageAudio;

// Media elements made with document.createElement('audio' | 'video').
const nativeCreateElement = document.createElement.bind(document);
document.createElement = (tagName, options) => {
  const el = nativeCreateElement(tagName, options);
  if (el instanceof HTMLMediaElement) applyTo(el);
  return el;
};

function setMaster(value) {
  master = clamp01(value);
  store(master);
  const all = new Set([...known, ...document.querySelectorAll('audio, video')]);
  all.forEach(applyTo);
}

// --------------------------------------------------------------------------
// UI: a glass pill, bottom right, above every page layer (password screen,
// galaxy transition, flashback overlay).
// --------------------------------------------------------------------------
function mountControl() {
  const wrap = document.createElement('div');
  wrap.className = 'volume-control';
  // Keys pressed on the slider must not advance screens that listen on document.
  wrap.addEventListener('keydown', (event) => event.stopPropagation());

  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('fill', 'none');
  icon.setAttribute('stroke', 'currentColor');
  icon.setAttribute('stroke-width', '2');
  icon.setAttribute('stroke-linecap', 'round');
  icon.setAttribute('stroke-linejoin', 'round');
  icon.setAttribute('aria-hidden', 'true');
  icon.classList.add('volume-icon');
  icon.innerHTML = '<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>';

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '1';
  slider.step = '0.01';
  slider.value = String(master);
  slider.className = 'volume-slider';
  slider.setAttribute('aria-label', 'Volumen');
  slider.title = 'Volumen';

  const output = document.createElement('output');
  output.className = 'volume-value';
  output.setAttribute('aria-hidden', 'true');
  const showValue = () => { output.textContent = `${Math.round(master * 100)}%`; };
  showValue();

  slider.addEventListener('input', () => {
    setMaster(Number(slider.value));
    showValue();
  });

  wrap.append(icon, slider, output);
  document.body.append(wrap);
}

// Sweep elements already in the page (sync, before any script plays them).
document.querySelectorAll('audio, video').forEach(applyTo);

if (document.body) {
  mountControl();
} else {
  document.addEventListener('DOMContentLoaded', mountControl, { once: true });
}
