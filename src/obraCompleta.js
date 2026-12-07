// Obra Completa — merge all station data into one combined artwork.
// Reuses the same deterministic engine as the main kiosk app.
import { fitCanvasToViewportExport, getLogicalSize } from './ui.js';
import { analyzeBehavior, computeBehaviorProfile, computeSeed, mulberry32 } from './behaviorAnalysis.js';
import { generatePalette, generateComposition } from './compositionService.js';
import { renderComposition, animateBuildComposition } from './renderService.js';
import { downloadPNG, downloadSVG } from './downloadService.js';
import { EXPERIENCE_SLOTS } from './experiences.js';
import {
  clearExperienciaData,
  clearAllTransmediaData,
  experienciaDataKey,
  safeStorageGet
} from './transmediaStorage.js';

const OUTPUT_WIDTH = 1920;
const OUTPUT_HEIGHT = 1080;
const FILE_NAME_BASE = 'obra-completa-paralelo';
const HOME_PAGE = 'index.html';
const CAROUSEL_PAGE = 'index.html?carousel=true';
const KEY_TYPE_DEFAULT = 'character';

const canvas = document.getElementById('artCanvas');
const ctx = canvas.getContext('2d');
const processingPanel = document.getElementById('processing-panel');
const resultPanel = document.getElementById('result-panel');
const downloadPngBtn = document.getElementById('downloadPng');
const downloadSvgBtn = document.getElementById('downloadSvg');
const restartBtn = document.getElementById('restartButton');
const resetFullBtn = document.getElementById('resetFullBtn');

fitCanvasToViewportExport();

let currentComposition = null;
let currentMetadata = null;
let buildAnimationCancel = null;

// ---- UI ------------------------------------------------------------------
function showProcessing() {
  processingPanel.classList.remove('hidden');
  resultPanel.classList.add('hidden');
}

function showResult() {
  processingPanel.classList.add('hidden');
  resultPanel.classList.remove('hidden');
}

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

function loadAndMergeExperienceData() {
  const mouseEvents = [];
  const keyEvents = [];
  let loadedAny = false;

  // Ascending slot order (0..3) on purpose: the merged stream, and so the artwork, depends on it.
  for (const i of EXPERIENCE_SLOTS) {
    try {
      const raw = safeStorageGet(experienciaDataKey(i));
      if (!raw) continue;

      const data = JSON.parse(raw);
      loadedAny = true;

      appendRebased(mouseEvents, data.mouseEvents, (event, timestamp) => ({
        x: event.x,
        y: event.y,
        timestamp
      }));

      appendRebased(keyEvents, data.keyEvents, (event, timestamp) => ({
        key: event.key,
        keyType: event.keyType || KEY_TYPE_DEFAULT,
        timestamp
      }));
    } catch (error) {
      console.warn(`Error loading experience ${i} data:`, error);
    }
  }

  return { mouseEvents, keyEvents, loadedAny };
}

// ---- art generation ------------------------------------------------------
function renderArt(data, features, profile, seed, rng) {
  const palette = generatePalette(profile);
  const { w, h } = getLogicalSize(); // logical CSS px, not backing-store px
  const composition = generateComposition(data, features, profile, rng, palette, w, h);

  currentComposition = composition;
  currentMetadata = { seed, profile };

  renderComposition(ctx, composition);
  showResult();

  if (buildAnimationCancel) buildAnimationCancel();
  buildAnimationCancel = animateBuildComposition(ctx, composition, palette);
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

  const dummyData = { mouseEvents: [], keyEvents: [] };
  const emptyFeatures = analyzeBehavior({ mouseEvents: [], keyEvents: [] });
  const features = { mouse: emptyFeatures.mouse, keyboard: emptyFeatures.keyboard };

  renderArt(dummyData, features, profile, seed, rng);
}

async function generateCombinedArt() {
  showProcessing();

  const { mouseEvents, keyEvents, loadedAny } = loadAndMergeExperienceData();

  if (!loadedAny) {
    await generateRandomArt();
    clearExperienciaData();
    return;
  }

  const data = { mouseEvents, keyEvents };
  const features = analyzeBehavior(data);
  const profile = computeBehaviorProfile(features);
  const seed = await computeSeed(profile);
  const rng = mulberry32(seed);

  renderArt(data, features, profile, seed, rng);
  clearExperienciaData();
}

// ---- export --------------------------------------------------------------
function downloadPng() {
  downloadPNG(canvas, `${FILE_NAME_BASE}-${Date.now()}`, OUTPUT_WIDTH, OUTPUT_HEIGHT);
}

function downloadSvg() {
  if (!currentComposition || !currentMetadata) return;
  downloadSVG(currentComposition, currentMetadata, `${FILE_NAME_BASE}-${Date.now()}`, OUTPUT_WIDTH, OUTPUT_HEIGHT);
}

// ---- wiring --------------------------------------------------------------
downloadPngBtn.addEventListener('click', downloadPng);
downloadSvgBtn.addEventListener('click', downloadSvg);
restartBtn.addEventListener('click', () => { window.location.href = CAROUSEL_PAGE; });

if (resetFullBtn) {
  resetFullBtn.addEventListener('click', () => {
    clearAllTransmediaData();
    window.location.href = HOME_PAGE;
  });
}

generateCombinedArt();
