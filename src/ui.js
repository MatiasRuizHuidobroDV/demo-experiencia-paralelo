// DOM references, panel state, canvas fitting.
const startButton = document.getElementById('startButton');
const restartButton = document.getElementById('restartButton');
const downloadPngButton = document.getElementById('downloadPng');
const downloadSvgButton = document.getElementById('downloadSvg');
const introPanel = document.getElementById('intro-panel');
const capturePanel = document.getElementById('capture-panel');
const processingPanel = document.getElementById('processing-panel');
const resultPanel = document.getElementById('result-panel');
const captureStatus = document.getElementById('capture-status');
const captureTime = document.getElementById('capture-time');
const captureFill = document.getElementById('capture-fill');
// The art canvas: #artCanvas in demo.html; the final-artwork view binds its own with bindArtCanvas().
let canvas = document.getElementById('artCanvas');
let ctx = canvas ? canvas.getContext('2d') : null;

// transitional screens inserted after the intro video
const prepareSensesScreen = document.getElementById('prepare-senses-screen');
const noRightPathScreen = document.getElementById('no-right-path-screen');

const PANELS = [introPanel, capturePanel, processingPanel, resultPanel].filter(Boolean);

// Ensure canvas fills the full viewport and accounts for devicePixelRatio
let logicalSize = { w: 0, h: 0, dpr: 1 };
const canvasResizeListeners = new Set();

function fitCanvasToViewport() {
  if (!canvas) return;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const w = Math.max(320, Math.floor(window.innerWidth));
  const h = Math.max(240, Math.floor(window.innerHeight));

  // CSS sizes the canvas to its wrapper; give the wrapper the artwork's aspect
  // ratio so the whole piece is shown, scaled down without cropping or stretching
  if (canvas.parentElement) canvas.parentElement.style.aspectRatio = `${w} / ${h}`;

  // assigning width/height wipes the bitmap even when the value is unchanged,
  // so only touch it when the backing size really changed
  const backingW = Math.floor(w * dpr);
  const backingH = Math.floor(h * dpr);
  const backingChanged = canvas.width !== backingW || canvas.height !== backingH;
  if (backingChanged) {
    canvas.width = backingW;
    canvas.height = backingH;
    // set transform so drawing uses CSS pixel coordinates
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // remember LOGICAL (CSS px) size; composition/art must use this, not backing-store px
  logicalSize = { w, h, dpr };

  if (backingChanged) canvasResizeListeners.forEach((listener) => listener());
}

// initialize and keep in sync with window size
fitCanvasToViewport();
window.addEventListener('resize', fitCanvasToViewport);

/** Subscribe to canvas resizes (the bitmap is cleared when it resizes, so pages must redraw). */
export function onCanvasResize(listener) {
  canvasResizeListeners.add(listener);
  return () => canvasResizeListeners.delete(listener);
}

export const dom = {
  startButton,
  restartButton,
  downloadPngButton,
  downloadSvgButton,
  canvas,
  ctx,
  prepareSensesScreen,
  noRightPathScreen
};

/**
 * Use `element` as the art canvas (fitted to the viewport like #artCanvas), or pass null
 * when the view that owns it goes away.
 * @returns {CanvasRenderingContext2D|null}
 */
export function bindArtCanvas(element) {
  canvas = element || null;
  ctx = canvas ? canvas.getContext('2d') : null;
  dom.canvas = canvas;
  dom.ctx = ctx;
  fitCanvasToViewport();
  return ctx;
}

// let other modules refit when needed
export function fitCanvasToViewportExport() { fitCanvasToViewport(); }

// logical canvas size in CSS px (backing store is w*dpr x h*dpr); use for composition size
export function getLogicalSize() { return { ...logicalSize }; }

function showOnly(activePanel) {
  for (const panel of PANELS) {
    if (panel === activePanel) {
      panel.classList.remove('hidden');
    } else {
      panel.classList.add('hidden');
    }
  }
}

export function showIntroPanel() { showOnly(introPanel); }
export function showCapturePanel() { showOnly(capturePanel); }
export function showProcessingPanel() { showOnly(processingPanel); }
export function showResultPanel() { showOnly(resultPanel); }

export function setCaptureStatus(text) {
  captureStatus.textContent = text;
}

export function setCaptureTime(seconds) {
  captureTime.textContent = String(Math.ceil(seconds));
}

export function setCaptureProgress(percent) {
  captureFill.style.width = `${percent}%`;
}

export function clearCanvas() {
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

// ---- Transitional screens: PrepareSensesScreen & NoRightPathScreen --------
// Full-screen noir overlays shown after the intro video. These are independent
// of the app-panel `showOnly()` system; they toggle `.hidden` + `.is-visible`
// and rely on the `.prepare-senses` / `.no-right-path` styles in style.css.
function prefersReducedMotion() {
  try {
    return typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function fadeInScreen(screen) {
  if (!screen) return;
  screen.classList.remove('hidden');
  screen.removeAttribute('hidden');
  screen.setAttribute('aria-hidden', 'false');
  void screen.offsetWidth; // force reflow so the opacity transition runs
  requestAnimationFrame(() => {
    requestAnimationFrame(() => screen.classList.add('is-visible'));
  });
}

function fadeOutScreen(screen, fadeMs, done) {
  if (!screen) { if (done) done(); return; }
  screen.classList.remove('is-visible');
  const finish = () => {
    screen.classList.add('hidden');
    screen.setAttribute('hidden', '');
    screen.setAttribute('aria-hidden', 'true');
    if (done) done();
  };
  const duration = prefersReducedMotion() ? 0 : Math.max(0, fadeMs);
  if (duration === 0) { finish(); return; }
  window.setTimeout(finish, duration);
}

function createTransitionalScreen(element) {
  return {
    element,
    get isVisible() { return !!element && element.classList.contains('is-visible'); },
    show() { fadeInScreen(element); },
    hide(fadeMs = DEFAULT_SCREEN_FADE_MS, done) { fadeOutScreen(element, fadeMs, done); },
  };
}

const DEFAULT_SCREEN_FADE_MS = 180;

/** PrepareSensesScreen — pulsating keyboard / mouse / headphones peripherals. */
export const PrepareSensesScreen = createTransitionalScreen(prepareSensesScreen);

/** NoRightPathScreen — "no hay un camino correcto" message. */
export const NoRightPathScreen = createTransitionalScreen(noRightPathScreen);

// Show a transitional screen and WAIT for the user to advance.
// No auto-advance: resolves on the FIRST user **click** OR **key press**
// (on the screen / `>` arrow button, or anywhere via document keydown),
// then fades the screen out. `fadeMs` fade honored; reduced-motion -> instant.
function showTransitionalScreen(screen, fadeMs) {
  return new Promise((resolve) => {
    // no DOM section present -> don't block the flow
    if (!screen || !screen.element) { resolve(); return; }

    const el = screen.element;
    let settled = false;

    const cleanup = () => {
      el.removeEventListener('click', onAdvance);
      el.removeEventListener('keydown', onAdvance);
      document.removeEventListener('keydown', onAdvance);
    };

    const onAdvance = (event) => {
      if (settled) return;
      if (event && event.type === 'keydown') {
        if (event.repeat) return; // ignore key auto-repeat
        if (event.cancelable) event.preventDefault();
      }
      settled = true;
      cleanup();
      screen.hide(fadeMs, () => resolve());
    };

    screen.show();

    // user can click anywhere on the screen / arrow, or press any key
    el.addEventListener('click', onAdvance);
    el.addEventListener('keydown', onAdvance);
    document.addEventListener('keydown', onAdvance);
  });
}

/**
 * Show PrepareSensesScreen; waits for user click OR key press to advance.
 * Resolves after it has faded out. `@param {Object} [options] { fadeMs }`
 * @returns {Promise<void>}
 */
export function showPrepareSensesScreen(options = {}) {
  const { fadeMs = DEFAULT_SCREEN_FADE_MS } = options;
  return showTransitionalScreen(PrepareSensesScreen, fadeMs);
}

/**
 * Show NoRightPathScreen; waits for user click OR key press to advance.
 * Resolves after it has faded out. `@param {Object} [options] { fadeMs }`
 * @returns {Promise<void>}
 */
export function showNoRightPathScreen(options = {}) {
  const { fadeMs = DEFAULT_SCREEN_FADE_MS } = options;
  return showTransitionalScreen(NoRightPathScreen, fadeMs);
}

export function hidePrepareSensesScreen(fadeMs = DEFAULT_SCREEN_FADE_MS) {
  PrepareSensesScreen.hide(fadeMs);
}

export function hideNoRightPathScreen(fadeMs = DEFAULT_SCREEN_FADE_MS) {
  NoRightPathScreen.hide(fadeMs);
}
