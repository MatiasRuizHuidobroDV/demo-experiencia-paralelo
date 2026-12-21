// Obra Completa — merge all station data into one combined artwork, preceded by a
// "flashback" that replays how the visitor's input became the painting.
// Reuses the same deterministic engine as the main kiosk app.
import { bindArtCanvas, getLogicalSize, onCanvasResize } from './ui.js';
import { analyzeBehavior, computeBehaviorProfile, computeSeed, mulberry32 } from './behaviorAnalysis.js';
import { generatePalette, generateComposition } from './compositionService.js';
import { renderComposition, animateBuildComposition } from './renderService.js';
import { downloadPNG, downloadSVG } from './downloadService.js';
import { classifyKey } from './captureService.js';
import { blendProfiles, cisnesSteer, NEUTRAL_STEER } from './cisnesProfile.js';
import { playFlashback, hideFlashback } from './flashback.js';
import { EXPERIENCE_SLOTS, getExperienceBySlot } from './experiences.js';
import { startBubbleParticles } from './bubbleParticles.js';
import narrationUrl from './sound/Podcast.wav?url';
import { goTo, requestRestart } from './router.js';
import {
  clearExperienciaData,
  clearAllTransmediaData,
  experienciaDataKey,
  safeStorageGet
} from './transmediaStorage.js';

const OUTPUT_WIDTH = 1920;
const OUTPUT_HEIGHT = 1080;
const FILE_NAME_BASE = 'obra-completa-paralelo';
const MENU_VIEW = 'menu';

// ---- data merging --------------------------------------------------------
/**
 * Re-base per-experience timestamps so the merged stream is monotonic:
 * each chunk continues from (last + 1), subtracting its own first timestamp.
 */
function appendRebased(target, events, mapEvent) {
  if (!events || events.length === 0) return;

  const offset = target.length ? target[target.length - 1].timestamp + 1 : 0;
  const firstTimestamp = events[0].timestamp;

  for (const event of events) {
    target.push(mapEvent(event, offset + (event.timestamp - firstTimestamp)));
  }
}

/**
 * Mouse coordinates are saved in each station's own window px; map them through the saved
 * viewport into this page's composition space so every station lands on the same canvas.
 */
function normalizeMouse(events, viewport, width, height) {
  const vw = (viewport && viewport.width) || window.innerWidth;
  const vh = (viewport && viewport.height) || window.innerHeight;
  return (events || []).map((event) => ({
    x: (event.x / vw) * width,
    y: (event.y / vh) * height,
    timestamp: event.timestamp
  }));
}

/** Papilla saves raw `event.key` without `keyType`; the kiosk saves lowercased + typed keys. */
function normalizeKeys(events) {
  return (events || [])
    .filter((event) => typeof event.key === 'string')
    .map((event) => ({
      key: event.key.toLowerCase(),
      keyType: event.keyType || classifyKey(event.key),
      timestamp: event.timestamp
    }));
}

function loadAndMergeExperienceData(width, height) {
  const mouseEvents = [];
  const keyEvents = [];
  const sources = [];

  // Ascending slot order (0..3) on purpose: the merged stream, and so the artwork, depends on it.
  for (const slot of EXPERIENCE_SLOTS) {
    try {
      const raw = safeStorageGet(experienciaDataKey(slot));
      if (!raw) continue;

      const data = JSON.parse(raw);
      const source = {
        slot,
        experience: getExperienceBySlot(slot),
        mouseEvents: normalizeMouse(data.mouseEvents, data.viewport, width, height),
        keyEvents: normalizeKeys(data.keyEvents),
        profile: data.profile || null, // stations that answer instead of recording (cisnes)
        selections: data.selections || null // the answers themselves, which also steer the composition
      };
      sources.push(source);

      appendRebased(mouseEvents, source.mouseEvents, (event, timestamp) => ({ x: event.x, y: event.y, timestamp }));
      appendRebased(keyEvents, source.keyEvents, (event, timestamp) => ({ ...event, timestamp }));
    } catch (error) {
      console.warn(`Error loading experience ${slot} data:`, error);
    }
  }

  return { data: { mouseEvents, keyEvents }, sources, loadedAny: sources.length > 0 };
}

// ---- art generation ------------------------------------------------------
function buildComposition(data, features, profile, rng, steer = NEUTRAL_STEER) {
  const palette = generatePalette(profile);
  const { w, h } = getLogicalSize(); // logical CSS px, not backing-store px
  return generateComposition(data, features, profile, rng, palette, w, h, steer);
}

/** The steer from the visitor's answers (cisnes); neutral when there are none. */
function resolveSteer(sources) {
  const answered = sources.find((source) => source.selections);
  return answered ? cisnesSteer(answered.selections) : NEUTRAL_STEER;
}

  // Everything below runs per visit: the view is mounted again for the next visitor.
  export function mount() {
  // Particles sit behind the page: the artwork panel and the card are opaque and stay clean.
  const stopParticles = startBubbleParticles();

  const canvas = document.getElementById('artCanvas');
  const ctx = bindArtCanvas(canvas);
  const processingPanel = document.getElementById('processing-panel');
  const resultPanel = document.getElementById('result-panel');
  const flashbackOverlay = document.getElementById('flashback-overlay');
  const downloadPngBtn = document.getElementById('downloadPng');
  const downloadSvgBtn = document.getElementById('downloadSvg');
  const replayBtn = document.getElementById('replayFlashback');
  const restartBtn = document.getElementById('restartButton');
  const resetFullBtn = document.getElementById('resetFullBtn');

  let current = null; // { data, sources, features, profile, composition, seed }
  let buildAnimationCancel = null;
  let flashbackRunning = false;
  let active = true;

  // ---- UI ------------------------------------------------------------------
  function showProcessing() {
    processingPanel.classList.remove('hidden');
    resultPanel.classList.add('hidden');
  }

  function showResult() {
    processingPanel.classList.add('hidden');
    resultPanel.classList.remove('hidden');
  }

  function revealArt({ animate }) {
    showResult();
    if (buildAnimationCancel) buildAnimationCancel();
    buildAnimationCancel = null;
    if (animate) {
      buildAnimationCancel = animateBuildComposition(ctx, current.composition, current.composition.palette);
    } else {
      renderComposition(ctx, current.composition);
    }
  }

  async function runFlashback() {
    if (flashbackRunning || !current || !current.hasData) return;
    flashbackRunning = true;
    if (buildAnimationCancel) buildAnimationCancel();
    const narration = new Audio(narrationUrl);
    const { skipped } = await playFlashback({
      overlay: flashbackOverlay,
      data: current.data,
      sources: current.sources,
      features: current.features,
      profile: current.profile,
      composition: current.composition,
      narration
    });
    // the flashback ends on the full painting; a skip gets the quick build animation instead
    if (!active) return;
    revealArt({ animate: skipped });
    await hideFlashback(flashbackOverlay);
    flashbackRunning = false;
  }

  async function generateRandomArt() {
    // nothing recorded: random seed + random profile, empty input
    const encoder = new TextEncoder();
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoder.encode(Math.random().toString()));
    const seed = Array.from(new Uint8Array(hashBuffer))
      .reduce((acc, byte) => (acc * 256 + byte) % 2147483647, 0);

    const rng = mulberry32(seed);
    const profile = {
      energy: rng(),
      stability: rng(),
      impulsiveness: rng(),
      exploration: rng()
    };

    const data = { mouseEvents: [], keyEvents: [] };
    const features = analyzeBehavior(data);
    current = { data, sources: [], features, profile, seed, hasData: false, composition: buildComposition(data, features, profile, rng) };
    replayBtn.classList.add('hidden');
    revealArt({ animate: true });
  }

  /**
   * Recorded behaviour, mixed with the profile a station computed from the visitor's answers.
   * With nothing recorded, the answered profile stands alone.
   */
  function resolveProfile(features, data, sources) {
    const recorded = computeBehaviorProfile(features);
    const answered = sources.find((source) => source.profile)?.profile;
    if (!answered) return recorded;
    const hasEvents = data.mouseEvents.length > 0 || data.keyEvents.length > 0;
    return hasEvents ? blendProfiles(recorded, answered) : answered;
  }

  async function generateCombinedArt() {
    showProcessing();

    const { w, h } = getLogicalSize();
    const { data, sources, loadedAny } = loadAndMergeExperienceData(w, h);

    if (!loadedAny) {
      await generateRandomArt();
      clearExperienciaData();
      return;
    }

    const features = analyzeBehavior(data);
    const profile = resolveProfile(features, data, sources);
    const seed = await computeSeed(profile);
    const rng = mulberry32(seed);
    const composition = buildComposition(data, features, profile, rng, resolveSteer(sources));

    // kept in memory, so "Ver de nuevo" still works after storage is cleared
    current = { data, sources, features, profile, seed, composition, hasData: true };
    clearExperienciaData();

    await runFlashback();
  }

  // ---- export --------------------------------------------------------------
  function downloadPng() {
    downloadPNG(canvas, `${FILE_NAME_BASE}-${Date.now()}`, OUTPUT_WIDTH, OUTPUT_HEIGHT);
  }

  function downloadSvg() {
    if (!current) return;
    downloadSVG(current.composition, { seed: current.seed, profile: current.profile }, `${FILE_NAME_BASE}-${Date.now()}`, OUTPUT_WIDTH, OUTPUT_HEIGHT);
  }

  // ---- wiring --------------------------------------------------------------
  // A resize (e.g. the browser's download bubble changing the layout) clears the canvas bitmap.
  // Redraw the finished painting so it never disappears; mid-flashback the flashback redraws it itself.
  const unsubscribeResize = onCanvasResize(() => {
    if (!current || !current.composition || flashbackRunning) return;
    if (resultPanel.classList.contains('hidden')) return;
    revealArt({ animate: false });
  });

  downloadPngBtn.addEventListener('click', downloadPng);
  downloadSvgBtn.addEventListener('click', downloadSvg);
  replayBtn.addEventListener('click', runFlashback);
  restartBtn.addEventListener('click', () => goTo(MENU_VIEW));

  if (resetFullBtn) {
    resetFullBtn.addEventListener('click', () => {
      clearAllTransmediaData();
      requestRestart();
    });
  }

  generateCombinedArt();

  return () => {
    active = false;
    if (buildAnimationCancel) buildAnimationCancel();
    buildAnimationCancel = null;
    unsubscribeResize();
    bindArtCanvas(null);
    stopParticles();
  };
}
