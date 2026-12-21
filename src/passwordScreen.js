// ---------------------------------------------------------------------------
// Password screen — transitional state in the app flow ("Noir-Immersive").
//
// A full-viewport, solid dark (#3D3D3D) screen whose only element is a
// rounded, pill-shaped password input styled like the project's standard
// buttons (see src/style.css `button`, `.secondary`, `.password-entry`), with a
// Figma-matched glass treatment: 100% opacity, 59px radius, 8% noise + 20%
// radial light-blue fill, 100% radial stroke, and a slow noise sheen.
//
// Vanilla JS only. No frameworks. Spanish UI (lang="es").
//
// Flow integration:
//   showPasswordScreen({ onSuccess, onCancel, force, trigger }) shows the
//   transition; a listener on the element validates `input`/`click` (and
//   Enter); on success the state is persisted in BOTH sessionStorage and
//   localStorage under PASSWORD_SCREEN_STORAGE_KEY, a CustomEvent is
//   dispatched, the screen fades out (CSS opacity transition + rAF), and
//   `onSuccess` runs to continue the existing flow.
//
// Validation:
//   validatePassword(value, expected?) — trims, case-insensitive match against
//   the expected password. The expected password resolves (in order) from
//   window.PASSWORD_SCREEN_PASSWORD, localStorage[PASSWORD_SCREEN_EXPECTED_KEY],
//   or DEFAULT_PASSWORD. `expected` can be passed explicitly for testing.
//   (Integration point: swap DEFAULT_PASSWORD / storage for a real credential.)
// ---------------------------------------------------------------------------

import { MORSE_CUE_SYMBOLS, MORSE_AUDIO_DURATION_SEC } from './morseCueTimeline.js';

export const PASSWORD_SCREEN_ID = 'password-screen';
export const PASSWORD_INPUT_ID = 'passwordScreenInput';
export const PASSWORD_SCREEN_TEXT = 'Descifrá el código secreto';

// persistence (localStorage + sessionStorage, transmedia flow)
export const PASSWORD_SCREEN_STORAGE_KEY = 'passwordScreenUnlocked';
export const PASSWORD_SCREEN_SESSION_KEY = 'passwordScreenUnlocked';
export const PASSWORD_SCREEN_UNLOCKED_VALUE = 'true';
export const PASSWORD_SCREEN_EXPECTED_KEY = 'passwordScreenExpected';

// expected password (integration point — set window.PASSWORD_SCREEN_PASSWORD
// or localStorage[PASSWORD_SCREEN_EXPECTED_KEY] to override at runtime)
export const DEFAULT_PASSWORD = 'PARALELO';
export const PASSWORD_SCREEN_PASSWORD = DEFAULT_PASSWORD;

// which carousel navigation choice triggers the transition (menuCarousel.js)
export const PASSWORD_GATED_CAROUSEL_INDEX = 3;

// fade timing (ms) — keep in sync with CSS `--password-fade`
export const DEFAULT_FADE_MS = 350;

const boundInputs = new WeakSet();
let active = null; // current pending request: {screen,input,onSuccess,onCancel,resolve,settled,fadeMs,trigger}

// Morse hint: loops while the password screen is visible (the Morse code spells the password).
const MORSE_SOUND_URL = new URL('./sound/MorseParalelo.wav', import.meta.url).href;
let morseAudio = null;
let morseGestureArmed = false;
let morsePlaying = false; // true from 'playing' until pause/ended/error; not `paused`, which a blocked play() can leave unreliable
// Base level of the morse loop. The page-wide volume control (volumeControl.js) scales it.
const MORSE_VOLUME = 0.5;
const MORSE_START_DELAY_MS = 2000; // silence after the screen appears before the morse sound and light cue start
// The password input stays disabled until one full pass of the morse pattern has played.
const INPUT_LOCK_MS = MORSE_START_DELAY_MS + MORSE_AUDIO_DURATION_SEC * 1000;
let inputLockTimer = null;
let morseStartTimer = null;
let morseDelayDone = false; // gestures only retry the loop once the start delay has elapsed

function getMorseAudio() {
  if (!morseAudio && typeof Audio === 'function') {
    morseAudio = new Audio(MORSE_SOUND_URL);
    morseAudio.loop = true;
    morseAudio.preload = 'auto';
    morseAudio.volume = MORSE_VOLUME;
    // once it is audibly playing, no more retries are needed
    morseAudio.addEventListener('playing', () => {
      morsePlaying = true;
      disarmMorseGesture();
    });
    ['pause', 'ended', 'emptied', 'error'].forEach((type) => {
      morseAudio.addEventListener(type, () => { morsePlaying = false; });
    });
  }
  return morseAudio;
}

// Autoplay policies may block the loop until the visitor interacts with the page,
// and whether they do varies per visit. So while the screen is up and the loop
// is not yet audibly playing, every gesture / focus / tab-visible retries play().
// Listeners are only removed once the audio reports `playing`.
const MORSE_RETRY_EVENTS = ['pointerdown', 'mousedown', 'keydown', 'touchend', 'click'];

function disarmMorseGesture() {
  if (!morseGestureArmed) return;
  morseGestureArmed = false;
  MORSE_RETRY_EVENTS.forEach((type) => document.removeEventListener(type, onMorseRetry, true));
  window.removeEventListener('focus', onMorseRetry);
  document.removeEventListener('visibilitychange', onMorseRetry);
}

function armMorseGesture() {
  if (morseGestureArmed) return;
  morseGestureArmed = true;
  MORSE_RETRY_EVENTS.forEach((type) => document.addEventListener(type, onMorseRetry, true));
  window.addEventListener('focus', onMorseRetry);
  document.addEventListener('visibilitychange', onMorseRetry);
}

function onMorseRetry() {
  if (!active || active.settled) { disarmMorseGesture(); return; }
  if (document.visibilityState === 'hidden') return;
  if (!morseDelayDone) return; // the scheduled start is still pending
  startMorse();
}

function scheduleMorseStart(delayMs) {
  clearMorseStartTimer();
  morseDelayDone = false;
  morseStartTimer = window.setTimeout(() => {
    morseStartTimer = null;
    morseDelayDone = true;
    startMorse();
  }, delayMs);
}

function clearMorseStartTimer() {
  if (morseStartTimer !== null) { window.clearTimeout(morseStartTimer); morseStartTimer = null; }
  morseDelayDone = false;
}

function lockPasswordInput(input) {
  clearInputLock();
  if (!input) return;
  input.disabled = true;
  inputLockTimer = window.setTimeout(() => {
    inputLockTimer = null;
    input.disabled = false;
    if (active && !active.settled) {
      try { input.focus(); } catch { /* noop */ }
    }
  }, INPUT_LOCK_MS);
}

function clearInputLock() {
  if (inputLockTimer !== null) { window.clearTimeout(inputLockTimer); inputLockTimer = null; }
}

function startMorse() {
  const audio = getMorseAudio();
  if (!audio) return;
  if (morsePlaying) return; // already audibly playing
  armMorseGesture();
  try {
    const playing = audio.play();
    if (playing && typeof playing.then === 'function') {
      playing.then(() => { /* playing handler disarms the retries */ },
        () => { /* blocked: stays armed, retried on the next gesture */ });
    }
  } catch { /* stays armed */ }
}

function stopMorse() {
  clearMorseStartTimer();
  clearInputLock();
  disarmMorseGesture();
  stopMorseCue();
  morsePlaying = false;
  if (!morseAudio) return;
  morseAudio.pause();
  morseAudio.currentTime = 0;
}

// --------------------------------------------------------------------------
// Morse visual cue: one symbol per dot/dash in the audio (MORSE_CUE_SYMBOLS,
// generated from MorseParalelo.wav). A symbol lights while the playing audio is
// inside its time window, so the cue follows the sound. Nothing lights while the
// audio is not playing (e.g. autoplay still blocked).
// --------------------------------------------------------------------------
const MORSE_LETTER_GAP_SEC = 0.7; // silence this long before a symbol starts a new letter
const MORSE_CUE_REVEAL_MS = MORSE_START_DELAY_MS; // the visual cue appears together with the sound
const cueBound = new WeakSet();
let cueBox = null;        // the cue row element
let cueEls = [];          // one element per symbol, in MORSE_CUE_SYMBOLS order
let cueRevealTimer = null;
let cueRunning = false;
let cueFrame = null;      // requestAnimationFrame id while running
let cueLitIndex = -2;     // last lit symbol (avoids redundant DOM writes)

// Build the cue row once, inside the screen, just above the volume slider.
function bindMorseCue(screen) {
  if (!screen || cueBound.has(screen) || typeof document === 'undefined') return;
  cueBound.add(screen);
  const box = document.createElement('div');
  box.className = 'password-morse';
  box.setAttribute('aria-hidden', 'true');
  cueBox = box;
  cueEls = MORSE_CUE_SYMBOLS.map(([, , isDash, gapBefore]) => {
    const el = document.createElement('span');
    el.className = 'password-morse-sym '
      + (isDash ? 'is-dash' : 'is-dot')
      + (gapBefore >= MORSE_LETTER_GAP_SEC ? ' is-spaced' : '');
    box.appendChild(el);
    return el;
  });
  screen.appendChild(box);
}

function setCueLit(index) {
  if (index === cueLitIndex) return;
  if (cueLitIndex >= 0 && cueEls[cueLitIndex]) cueEls[cueLitIndex].classList.remove('is-lit');
  if (index >= 0 && cueEls[index]) cueEls[index].classList.add('is-lit');
  cueLitIndex = index;
}

function symbolAt(timeSec) {
  for (let i = 0; i < MORSE_CUE_SYMBOLS.length; i++) {
    const [start, dur] = MORSE_CUE_SYMBOLS[i];
    if (timeSec >= start && timeSec < start + dur) return i;
  }
  return -1;
}

function tickMorseCue() {
  cueFrame = null;
  if (!cueRunning) return;
  const playing = morseAudio && !morseAudio.paused;
  setCueLit(playing ? symbolAt(morseAudio.currentTime) : -1);
  cueFrame = window.requestAnimationFrame(tickMorseCue);
}

function startMorseCue() {
  if (cueRunning || cueEls.length === 0) return;
  cueRunning = true;
  // the visual cue appears only after MORSE_CUE_REVEAL_MS on screen (sound plays from the start)
  if (cueBox) {
    cueBox.classList.remove('is-revealed');
    if (cueRevealTimer !== null) window.clearTimeout(cueRevealTimer);
    cueRevealTimer = window.setTimeout(() => {
      cueRevealTimer = null;
      if (cueBox) cueBox.classList.add('is-revealed');
    }, MORSE_CUE_REVEAL_MS);
  }
  tickMorseCue();
}

function stopMorseCue() {
  cueRunning = false;
  if (cueRevealTimer !== null) { window.clearTimeout(cueRevealTimer); cueRevealTimer = null; }
  if (cueBox) cueBox.classList.remove('is-revealed');
  if (cueFrame !== null) { window.cancelAnimationFrame(cueFrame); cueFrame = null; }
  setCueLit(-1);
}

// --------------------------------------------------------------------------
// storage helpers (safe in private-mode / disabled storage)
// --------------------------------------------------------------------------
function safeStorage(name) {
  try { return typeof window !== 'undefined' ? window[name] : null; } catch { return null; }
}
function storageGet(store, key) { try { return store ? store.getItem(key) : null; } catch { return null; } }
function storageSet(store, key, value) { try { if (store) store.setItem(key, value); } catch { /* noop */ } }
function storageRemove(store, key) { try { if (store) store.removeItem(key); } catch { /* noop */ } }

export function isPasswordScreenUnlocked() {
  const session = safeStorage('sessionStorage');
  const local = safeStorage('localStorage');
  return storageGet(session, PASSWORD_SCREEN_SESSION_KEY) === PASSWORD_SCREEN_UNLOCKED_VALUE
    || storageGet(local, PASSWORD_SCREEN_STORAGE_KEY) === PASSWORD_SCREEN_UNLOCKED_VALUE;
}

export function markPasswordScreenUnlocked() {
  storageSet(safeStorage('sessionStorage'), PASSWORD_SCREEN_SESSION_KEY, PASSWORD_SCREEN_UNLOCKED_VALUE);
  storageSet(safeStorage('localStorage'), PASSWORD_SCREEN_STORAGE_KEY, PASSWORD_SCREEN_UNLOCKED_VALUE);
}

export function clearPasswordScreenUnlocked() {
  storageRemove(safeStorage('sessionStorage'), PASSWORD_SCREEN_SESSION_KEY);
  storageRemove(safeStorage('localStorage'), PASSWORD_SCREEN_STORAGE_KEY);
}

// --------------------------------------------------------------------------
// validation
// --------------------------------------------------------------------------
export function resolveExpectedPassword() {
  try {
    if (typeof window !== 'undefined'
      && typeof window.PASSWORD_SCREEN_PASSWORD === 'string'
      && window.PASSWORD_SCREEN_PASSWORD.length > 0) {
      return window.PASSWORD_SCREEN_PASSWORD;
    }
  } catch { /* noop */ }
  const stored = storageGet(safeStorage('localStorage'), PASSWORD_SCREEN_EXPECTED_KEY);
  if (typeof stored === 'string' && stored.length > 0) return stored;
  return DEFAULT_PASSWORD;
}

/**
 * Validate a password attempt.
 * @param {string} value raw input
 * @param {string} [expected] override; defaults to resolveExpectedPassword()
 * @returns {boolean}
 */
export function validatePassword(value, expected = resolveExpectedPassword()) {
  if (typeof value !== 'string') return false;
  const candidate = value.trim();
  if (candidate.length === 0) return false;
  // no expected configured -> any non-empty password is accepted
  if (expected === null || expected === undefined) return true;
  const target = String(expected).trim();
  if (target.length === 0) return true;
  // case-insensitive: "paralelo", "Paralelo" and "PARALELO" all unlock
  return candidate.toLowerCase() === target.toLowerCase();
}

// --------------------------------------------------------------------------
// motion / events
// --------------------------------------------------------------------------
function prefersReducedMotion() {
  try {
    return typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch { return false; }
}

function dispatchScreenEvent(name, detail) {
  try {
    if (typeof document !== 'undefined' && typeof CustomEvent === 'function') {
      document.dispatchEvent(new CustomEvent(name, { detail }));
    }
  } catch { /* noop */ }
}

// --------------------------------------------------------------------------
// DOM
// --------------------------------------------------------------------------
function getScreen() {
  return typeof document !== 'undefined' ? document.getElementById(PASSWORD_SCREEN_ID) : null;
}

function getInput(screen) {
  const root = screen || getScreen();
  if (root && typeof root.querySelector === 'function') {
    const inside = root.querySelector('#' + PASSWORD_INPUT_ID);
    if (inside) return inside;
  }
  return typeof document !== 'undefined' ? document.getElementById(PASSWORD_INPUT_ID) : null;
}

function clearFeedback(input) {
  if (!input) return;
  input.classList.remove('is-valid', 'is-invalid');
}

function updateFeedback(input) {
  if (!input) return;
  const value = input.value || '';
  const ok = validatePassword(value);
  input.classList.toggle('is-valid', ok);
  input.classList.toggle('is-invalid', !ok && value.trim().length > 0);
}

// --------------------------------------------------------------------------
// listeners: `input`, `click`, Enter
// --------------------------------------------------------------------------
function attachListeners(screen, input) {
  if (!input || boundInputs.has(input)) return;
  boundInputs.add(input);

  input.addEventListener('input', () => {
    updateFeedback(input);
    if (active && !active.settled && validatePassword(input.value)) {
      attemptComplete();
    }
  });

  input.addEventListener('click', () => {
    // requirement: listen for input/click
    updateFeedback(input);
    if (active && !active.settled && validatePassword(input.value)) {
      attemptComplete();
    }
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      attemptComplete();
    }
  });
}

function attemptComplete() {
  if (!active || active.settled) return;
  const { input } = active;
  if (validatePassword(input ? input.value : '')) {
    complete();
  } else {
    updateFeedback(input);
  }
}

// --------------------------------------------------------------------------
// fade in / out (CSS transition + requestAnimationFrame)
// --------------------------------------------------------------------------
function fadeInScreen(screen, fadeMs) {
  screen.classList.remove('hidden');
  screen.removeAttribute('hidden');
  screen.setAttribute('aria-hidden', 'false');
  void screen.offsetWidth; // force reflow so opacity transition runs
  requestAnimationFrame(() => {
    requestAnimationFrame(() => screen.classList.add('is-visible'));
  });
}

function fadeOutScreen(screen, fadeMs, done) {
  if (!screen) { done && done(); return; }
  screen.classList.remove('is-visible');
  const finish = () => {
    screen.classList.add('hidden');
    screen.setAttribute('hidden', '');
    screen.setAttribute('aria-hidden', 'true');
    done && done();
  };
  const duration = prefersReducedMotion() ? 0 : Math.max(0, fadeMs);
  if (duration === 0) { finish(); return; }
  window.setTimeout(finish, duration);
}

// --------------------------------------------------------------------------
// completion
// --------------------------------------------------------------------------
function complete() {
  const ctx = active;
  if (!ctx || ctx.settled) return;
  ctx.settled = true;
  stopMorse();

  const { screen, input } = ctx;
  const value = input ? input.value : '';

  // persist successful entry for the transmedia flow
  markPasswordScreenUnlocked();
  dispatchScreenEvent('password-screen-unlocked', { value });
  if (input) clearFeedback(input);

  fadeOutScreen(screen, ctx.fadeMs, () => {
    if (input) { input.value = ''; clearFeedback(input); }
    if (active === ctx) active = null;
    dispatchScreenEvent('password-screen-hidden', { unlocked: true });
    try { ctx.onSuccess && ctx.onSuccess(value, { trigger: ctx.trigger }); }
    catch (err) { console.warn('passwordScreen onSuccess error:', err); }
    ctx.resolve && ctx.resolve(true);
  });
}

// --------------------------------------------------------------------------
// public API
// --------------------------------------------------------------------------

/**
 * Show the password transitional state.
 * @param {Object} [options]
 * @param {Function} [options.onSuccess] called after validation + persistence + fade-out
 * @param {Function} [options.onCancel] called if cancelled
 * @param {boolean} [options.force=false] show even if already unlocked
 * @param {number} [options.fadeDuration] ms; default DEFAULT_FADE_MS (0 if reduced motion)
 * @param {*} [options.trigger] originating experience / navigation choice (passed to onSuccess)
 * @returns {Promise<boolean>} resolves true on success, false on cancel
 */
export function showPasswordScreen(options = {}) {
  const {
    onSuccess = null,
    onCancel = null,
    force = false,
    fadeDuration = null,
    trigger = null,
  } = options;

  const fadeMs = typeof fadeDuration === 'number'
    ? fadeDuration
    : (prefersReducedMotion() ? 0 : DEFAULT_FADE_MS);

  // already unlocked + not forced -> skip straight through
  if (!force && isPasswordScreenUnlocked()) {
    return Promise.resolve().then(() => {
      onSuccess && onSuccess(null, { trigger, skipped: true });
      return true;
    });
  }

  const screen = getScreen();
  const input = getInput(screen);

  if (!screen) {
    // no DOM section present -> don't block the flow
    console.warn('passwordScreen: #' + PASSWORD_SCREEN_ID + ' not found; skipping');
    return Promise.resolve().then(() => {
      onSuccess && onSuccess(null, { trigger, skipped: true });
      return true;
    });
  }

  return new Promise((resolve) => {
    active = { screen, input, onSuccess, onCancel, resolve, settled: false, fadeMs, trigger };

    attachListeners(screen, input);
    bindMorseCue(screen);
    if (input) { input.value = ''; clearFeedback(input); }
    lockPasswordInput(input);

    fadeInScreen(screen, fadeMs);
    scheduleMorseStart(MORSE_START_DELAY_MS);
    startMorseCue();
    dispatchScreenEvent('password-screen-shown', { trigger });

    // focus after paint
    if (input) requestAnimationFrame(() => { try { input.focus(); } catch { /* noop */ } });
  });
}

/** Hide the password screen with a fade-out. */
export function hidePasswordScreen(fadeDuration = null) {
  const screen = getScreen();
  stopMorse();
  if (!screen) return;
  const fadeMs = typeof fadeDuration === 'number'
    ? fadeDuration
    : (prefersReducedMotion() ? 0 : DEFAULT_FADE_MS);
  fadeOutScreen(screen, fadeMs, () => dispatchScreenEvent('password-screen-hidden', { unlocked: isPasswordScreenUnlocked() }));
}

/** Cancel the pending request (fades out, calls onCancel, resolves false). */
export function cancelPasswordScreen() {
  const ctx = active;
  if (!ctx) { hidePasswordScreen(); return; }
  ctx.settled = true;
  stopMorse();
  fadeOutScreen(ctx.screen, ctx.fadeMs, () => {
    if (active === ctx) active = null;
    try { ctx.onCancel && ctx.onCancel(); } catch (err) { console.warn('passwordScreen onCancel error:', err); }
    ctx.resolve && ctx.resolve(false);
  });
}

// expose for console / cross-module integration without a bundler
if (typeof window !== 'undefined') {
  window.PasswordScreen = {
    show: showPasswordScreen,
    hide: hidePasswordScreen,
    cancel: cancelPasswordScreen,
    validatePassword,
    isUnlocked: isPasswordScreenUnlocked,
    markUnlocked: markPasswordScreenUnlocked,
    clearUnlocked: clearPasswordScreenUnlocked,
    PASSWORD_SCREEN_ID,
    PASSWORD_INPUT_ID,
    PASSWORD_SCREEN_TEXT,
    PASSWORD_SCREEN_STORAGE_KEY,
    PASSWORD_SCREEN_SESSION_KEY,
    PASSWORD_SCREEN_EXPECTED_KEY,
    PASSWORD_SCREEN_PASSWORD,
    DEFAULT_PASSWORD,
  };
}
