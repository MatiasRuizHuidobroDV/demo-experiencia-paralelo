// ---------------------------------------------------------------------------
// experienceTransition.js — "galaxy-like" immersive transition.
//
// Used between PrepareSensesScreen and NoRightPathScreen to evoke a sense of
// space and unlocked creativity. Project is Noir-Immersive (`#0f1218` + accent
// `#f5b53f`). Vanilla JS + Canvas 2D; no framework. Honors reduced-motion.
//
// Public API:
//   triggerGalaxyTransition(options) -> Promise<void>
//     options.duration   total on-screen time incl. fades (ms, default 2400)
//     options.fadeMs     fade in/out duration (ms, default 900)
//     options.reducedMotion  force reduced-motion (default: prefersReducedMotion)
//
// Implementation: a full-screen `.galaxy-transition-overlay` (black, CSS fade
// + `.is-active`, see src/style.css) holding a Canvas 2D starfield WARP: stars
// stream outward from the center (radial warp + slow galaxy spin + streaks),
// with a subtle central nebula glow in the noir accent + brand colors. Under
// `prefers-reduced-motion`, the starfield is skipped; only a quick fade runs.
// CSS class names match `src/style.css`; no new assets required.
// ---------------------------------------------------------------------------

export const GALAXY_TRANSITION_OVERLAY_ID = 'galaxy-transition-overlay';
export const GALAXY_TRANSITION_OVERLAY_CLASS = 'galaxy-transition-overlay';
export const GALAXY_TRANSITION_CANVAS_CLASS = 'galaxy-transition-canvas';
export const DEFAULT_GALAXY_DURATION_MS = 2400;
export const DEFAULT_GALAXY_FADE_MS = 900;

// noir accent + Paralelo brand colors for the starfield
const STAR_COLORS = ['#ffffff', '#f5b53f', '#00adc8', '#f49dd3', '#f4c153', '#4773fc'];
const STAR_COUNT = 320;
const REDUCED_MOTION_DURATION_MS = 400;

let activeTransition = null;

function prefersReducedMotion() {
  try {
    return typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function sleep(ms) {
  return new Promise((resolve) => { window.setTimeout(resolve, Math.max(0, ms)); });
}

function nextFrame() {
  return new Promise((resolve) => { requestAnimationFrame(() => resolve()); });
}

function hexToRgb(hex) {
  let h = String(hex).replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = Number.parseInt(h, 16);
  if (Number.isNaN(n)) return [255, 255, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// --------------------------------------------------------------------------
// Canvas 2D starfield warp
// --------------------------------------------------------------------------
function createStarfield(overlay) {
  const canvas = document.createElement('canvas');
  canvas.className = GALAXY_TRANSITION_CANVAS_CLASS;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.position = 'absolute';
  canvas.style.inset = '0';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.pointerEvents = 'none';
  overlay.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.remove();
    return { destroy() { /* noop */ } };
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const stars = [];
  let w = 0;
  let h = 0;
  let cx = 0;
  let cy = 0;
  let maxDist = 1;
  let rotation = 0;
  let rafId = null;
  let startedAt = 0;
  let lastTime = 0;
  let running = true;

  function makeStar() {
    const color = STAR_COLORS[Math.floor(Math.random() * STAR_COLORS.length)];
    return {
      a: Math.random() * Math.PI * 2,
      d: Math.random() * maxDist * 0.15,
      speed: 0.4 + Math.random() * 1.6,
      r: 0.5 + Math.random() * 1.6,
      rgb: hexToRgb(color),
      tw: Math.random() * Math.PI * 2,
    };
  }

  function seedStars() {
    stars.length = 0;
    for (let i = 0; i < STAR_COUNT; i += 1) stars.push(makeStar());
  }

  function resize() {
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = w / 2;
    cy = h / 2;
    maxDist = Math.hypot(w, h) / 2 + 40;
    seedStars();
  }

  function render(dt, elapsed) {
    ctx.clearRect(0, 0, w, h);

    // subtle central nebula glow (noir accent + brand teal on black)
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxDist * 0.6);
    glow.addColorStop(0, 'rgba(245, 181, 63, 0.10)');
    glow.addColorStop(0.35, 'rgba(0, 173, 200, 0.06)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    rotation += dt * 0.05; // slow galaxy spin
    const warpSpeed = 240 + elapsed * 140; // accelerating warp/zoom

    for (const star of stars) {
      star.d += star.speed * warpSpeed * dt;

      if (star.d > maxDist) {
        star.d = Math.random() * 4;
        star.a = Math.random() * Math.PI * 2;
        continue;
      }

      const ang = star.a + rotation;
      const x = cx + Math.cos(ang) * star.d;
      const y = cy + Math.sin(ang) * star.d;

      // streak tail: where the star was a moment ago
      const prevD = Math.max(0, star.d - star.speed * warpSpeed * dt * 3 - 3);
      const px = cx + Math.cos(ang) * prevD;
      const py = cy + Math.sin(ang) * prevD;

      const progress = clamp(star.d / maxDist, 0, 1);
      const twinkle = 0.75 + 0.25 * Math.sin(elapsed * 3 + star.tw);
      const alpha = (0.25 + 0.75 * progress) * twinkle;
      const [r, g, b] = star.rgb;

      // streak
      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
      ctx.lineWidth = star.r * (0.5 + progress * 1.5);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(x, y);
      ctx.stroke();

      // bright core
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
      ctx.beginPath();
      ctx.arc(x, y, star.r * (0.4 + progress), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - lastTime) / 1000 || 0);
    lastTime = now;
    render(dt, (now - startedAt) / 1000);
    rafId = requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', resize);
  startedAt = performance.now();
  lastTime = startedAt;
  rafId = requestAnimationFrame(frame);

  return {
    destroy() {
      running = false;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
      window.removeEventListener('resize', resize);
      canvas.remove();
    },
  };
}

// --------------------------------------------------------------------------
// public API
// --------------------------------------------------------------------------

/**
 * Run the galaxy-like transition. Fades a full-screen overlay in, animates a
 * starfield warp, then fades out and cleans up. Concurrent calls share the
 * same in-flight transition. Resolves (never rejects) when finished.
 *
 * @param {Object} [options]
 * @param {number} [options.duration] total on-screen ms incl. fades (default 2400)
 * @param {number} [options.fadeMs] fade in/out ms (default 900)
 * @param {boolean} [options.reducedMotion] force reduced-motion path
 * @returns {Promise<void>}
 */
export function triggerGalaxyTransition(options = {}) {
  if (activeTransition) return activeTransition;

  activeTransition = runGalaxyTransition(options)
    .catch((err) => { console.warn('Galaxy transition error:', err); })
    .finally(() => { activeTransition = null; });

  return activeTransition;
}

async function runGalaxyTransition(options) {
  const {
    duration = DEFAULT_GALAXY_DURATION_MS,
    fadeMs = DEFAULT_GALAXY_FADE_MS,
    reducedMotion = prefersReducedMotion(),
  } = options;

  // Safe no-op when there is no DOM (e.g. tests / SSR).
  if (typeof document === 'undefined' || typeof window === 'undefined' || !document.body) {
    return;
  }

  const effectiveFade = reducedMotion ? 0 : Math.max(0, fadeMs);
  const totalDuration = reducedMotion
    ? Math.min(duration, REDUCED_MOTION_DURATION_MS)
    : Math.max(0, duration);
  const holdMs = Math.max(0, totalDuration - effectiveFade * 2);

  const overlay = document.createElement('div');
  overlay.id = GALAXY_TRANSITION_OVERLAY_ID;
  overlay.className = GALAXY_TRANSITION_OVERLAY_CLASS;
  overlay.setAttribute('aria-hidden', 'true');
  overlay.setAttribute('role', 'presentation');
  overlay.style.transitionDuration = `${effectiveFade}ms`;
  document.body.appendChild(overlay);

  let starfield = null;
  try {
    if (!reducedMotion) starfield = createStarfield(overlay);

    // fade in (CSS opacity transition on `.is-active`)
    await nextFrame();
    void overlay.offsetWidth; // force reflow so the transition runs
    overlay.classList.add('is-active');

    // hold on the galaxy
    await sleep(holdMs);

    // fade out
    overlay.classList.remove('is-active');
    await sleep(effectiveFade);
  } finally {
    if (starfield) starfield.destroy();
    overlay.remove();
  }
}

// expose for console / cross-module integration without a bundler
if (typeof window !== 'undefined') {
  window.ExperienceTransition = {
    triggerGalaxyTransition,
    GALAXY_TRANSITION_OVERLAY_ID,
    GALAXY_TRANSITION_OVERLAY_CLASS,
    DEFAULT_GALAXY_DURATION_MS,
    DEFAULT_GALAXY_FADE_MS,
  };
}
