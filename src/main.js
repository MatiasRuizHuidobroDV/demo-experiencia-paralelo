// App orchestration: kiosk flow, intro video, capture, art pipeline, persistence.
import { createIntroKeyer } from './introKeyer.js';
import {
  dom,
  showIntroPanel,
  showCapturePanel,
  showProcessingPanel,
  showResultPanel,
  setCaptureStatus,
  setCaptureTime,
  setCaptureProgress,
  clearCanvas,
  getLogicalSize,
  showPrepareSensesScreen,
  showNoRightPathScreen,
  hidePrepareSensesScreen,
  hideNoRightPathScreen
} from './ui.js';
import { CaptureService } from './captureService.js';
import { analyzeBehavior, computeBehaviorProfile, computeSeed, mulberry32 } from './behaviorAnalysis.js';
import { generatePalette, generateComposition } from './compositionService.js';
import { renderComposition, animateBuildComposition } from './renderService.js';
import { downloadPNG, downloadSVG } from './downloadService.js';
import { MenuCarousel } from './menuCarousel.js';
import { clearAudioState } from './audioControl.js';
import { clearPasswordScreenUnlocked, showPasswordScreen } from './passwordScreen.js';
import { triggerGalaxyTransition } from './experienceTransition.js';
import { CAPTURE_DURATION_MS } from './constants.js';
import {
  EXPERIENCIA_COUNT,
  areAllExperienciasComplete,
  clearAllTransmediaData,
  experienciaCompleteKey,
  experienciaDataKey,
  safeStorageSet
} from './transmediaStorage.js';

const CAPTURE_DURATION_SECONDS = CAPTURE_DURATION_MS / 1000;
const OUTPUT_WIDTH = 1920;
const OUTPUT_HEIGHT = 1080;
const FILE_NAME_PREFIX = 'kandinsky-behavior';
const OBRA_COMPLETA_PAGE = 'obra-completa.html';
const AUTO_COMPLETE_EXPERIENCIAS = [0, 1]; // stations not yet developed

const introVideoUrl = new URL('./video/PARALELO LOGO FINAL 2.mp4', import.meta.url).href;
const introOverlay = document.getElementById('fullscreen-intro');
const introVideo = document.getElementById('introVideo');
const introKeyCanvas = document.getElementById('introKeyCanvas');
const fullscreenPrompt = document.querySelector('.fullscreen-prompt');
let introKeyer = null; // WebGL white-remover for the logo video (null → static logo fallback)

let currentComposition = null;
let currentMetadata = null;
let buildAnimationCancel = null;
let captureService = null;
let menuCarousel = null;

const artworks = [
  {
    url: new URL('./img/CISNES REFLEJADOS COMO ELEFANTES EXPERIENCIA 4.jpg.jpeg', import.meta.url).href,
    title: 'Cisnes reflejando elefantes',
    author: 'Salvador Dalí',
    year: '1937'
  },
  {
    url: new URL('./img/EL ENIGMA DE LA HORA EXPERIENCIA.jpg.jpeg', import.meta.url).href,
    title: 'El enigma de la hora',
    author: 'Giorgio de Chirico',
    year: '1911'
  },
  {
    url: new URL('./img/PAPILLA ESTELAR EXPERIENCIA 3.jpg.jpeg', import.meta.url).href,
    title: 'Papilla Estelar',
    author: 'Remedios Varo',
    year: '1958'
  },
  {
    url: new URL('./img/LA CALLE ENTRA EN LA CASA EXPERIENCIA2.jpg.jpeg', import.meta.url).href,
    title: 'La calle entra en la casa',
    author: 'Umberto Boccioni',
    year: '1911'
  },
];

const artworkUrls = artworks.map((artwork) => artwork.url);

const isImmersiveExperience = !!document.getElementById('menu-carousel-section');
const isCarouselMode = new URLSearchParams(window.location.search).has('carousel');

// ---- persistence ---------------------------------------------------------
function saveExperienciaData(data) {
  const artworkParam = new URLSearchParams(window.location.search).get('artwork');
  if (artworkParam === null) return;

  const index = Number.parseInt(artworkParam, 10);
  const experienceData = {
    mouseEvents: data.mouseEvents,
    keyEvents: data.keyEvents,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    completedAt: new Date().toISOString()
  };

  try {
    safeStorageSet(experienciaDataKey(index), JSON.stringify(experienceData));
    safeStorageSet(experienciaCompleteKey(index), 'true');

    if (areAllExperienciasComplete(EXPERIENCIA_COUNT)) {
      setTimeout(() => { window.location.href = OBRA_COMPLETA_PAGE; }, 1000);
    }
  } catch (error) {
    console.warn('Error saving experience data:', error);
  }
}

// ---- capture pipeline ----------------------------------------------------
function createCaptureService(onComplete) {
  return new CaptureService({
    onComplete,
    onStatus: setCaptureStatus,
    onProgress: (percent, remainingSeconds) => {
      setCaptureProgress(percent);
      setCaptureTime(remainingSeconds);
    }
  });
}

function cancelBuildAnimation() {
  if (buildAnimationCancel) {
    buildAnimationCancel();
    buildAnimationCancel = null;
  }
}

function beginCapture() {
  cancelBuildAnimation();
  showCapturePanel();
  setCaptureStatus('Preparando captura…');
  setCaptureTime(CAPTURE_DURATION_SECONDS);
  setCaptureProgress(0);
  captureService.start();
}

function startCapture() {
  beginCapture();
}

function startCaptureFromCarousel() {
  if (menuCarousel) menuCarousel.hide();
  beginCapture();
}

async function handleCaptureComplete(data) {
  showProcessingPanel();

  saveExperienciaData(data);

  console.log('🎨 [INICIO] Procesando captura... eventos mouse:', data.mouseEvents.length, 'eventos teclado:', data.keyEvents.length);

  const features = analyzeBehavior(data);
  console.log('✅ Análisis completado', features);

  const profile = computeBehaviorProfile(features);
  console.log('✅ Perfil generado:', profile);

  const seed = await computeSeed(profile);
  const rng = mulberry32(seed);
  const palette = generatePalette(profile);
  console.log('✅ Paleta generada:', palette);

  // use LOGICAL canvas size (CSS px) — backing store is w*dpr; ctx transform is dpr
  const { w, h } = getLogicalSize();
  const composition = generateComposition(data, features, profile, rng, palette, w, h);
  currentComposition = composition;
  currentMetadata = { seed, profile };

  renderComposition(dom.ctx, composition);
  showResultPanel();

  cancelBuildAnimation();
  buildAnimationCancel = animateBuildComposition(dom.ctx, composition, palette);
}

// ---- app setup -----------------------------------------------------------
function initializeApp() {
  if (isImmersiveExperience) {
    setupImmersiveApp();
  } else {
    setupDemoApp();
  }
}

function setupDemoApp() {
  dom.startButton.addEventListener('click', startCapture);
  dom.restartButton.addEventListener('click', resetDemoApp);
  dom.downloadPngButton.addEventListener('click', downloadPng);
  dom.downloadSvgButton.addEventListener('click', downloadSvg);

  captureService = createCaptureService(handleCaptureComplete);

  const hasArtworkParam = new URLSearchParams(window.location.search).has('artwork');

  showIntroPanel();

  // Password screen greets the user BEFORE the intro video; proceed after success.
  greetWithPassword(() => {
    if (hasArtworkParam) {
      if (introOverlay) introOverlay.classList.add('ended');
    } else {
      setupIntroVideo();
    }
  });
}

function setupImmersiveApp() {
  const mainApp = document.getElementById('main-app');

  // Experiencias 0 y 1 aún no desarrolladas — se marcan como completadas automáticamente
  for (const index of AUTO_COMPLETE_EXPERIENCIAS) {
    safeStorageSet(experienciaCompleteKey(index), 'true');
  }

  dom.startButton.addEventListener('click', startCaptureFromCarousel);
  dom.restartButton.addEventListener('click', resetImmersiveApp);
  dom.downloadPngButton.addEventListener('click', downloadPng);
  dom.downloadSvgButton.addEventListener('click', downloadSvg);

  captureService = createCaptureService(handleCaptureComplete);

  menuCarousel = new MenuCarousel(artworkUrls, artworks);

  if (isCarouselMode) {
    if (introOverlay) introOverlay.classList.add('ended');
    if (mainApp) mainApp.classList.add('hidden');
    menuCarousel.show();
    return;
  }

  document.addEventListener('carousel-start', startCaptureFromCarousel);

  // Password screen greets the user BEFORE the intro video; proceed after success.
  greetWithPassword(() => {
    setupIntroVideo();
  });
}

function greetWithPassword(then) {
  showPasswordScreen({
    trigger: 'app-start',
    onSuccess: () => {
      if (then) then();
    }
  });
}

function setupIntroVideo() {
  if (!introVideo) return;

  introVideo.src = introVideoUrl;
  introVideo.addEventListener('ended', handleIntroVideoEnded);
  introKeyer = createIntroKeyer(introVideo, introKeyCanvas);

  // Adjuntar SOLO el listener de click - NO reproducir automáticamente
  if (introOverlay) {
    const playHandler = async () => {
      // No WebGL: keep the static logo and advance on click (T2 fallback).
      if (!introKeyer) {
        introOverlay.removeEventListener('click', playHandler);
        handleIntroVideoEnded();
        return;
      }
      try {
        await introVideo.play();
        if (fullscreenPrompt) fullscreenPrompt.classList.add('hidden');
        introOverlay.classList.add('is-playing');
        introKeyer.start();
        introOverlay.removeEventListener('click', playHandler);
      } catch (error) {
        console.warn('Error playing video:', error);
      }
    };
    introOverlay.addEventListener('click', playHandler);
  }

  // Cargar video pero NO reproducir
  introVideo.load();
}

let postIntroSequenceRunning = false;

function handleIntroVideoEnded() {
  if (introKeyer) introKeyer.stop();
  if (introOverlay) introOverlay.classList.add('ended');
  void runPostIntroSequence();
}

// Post-intro transitional flow:
//   intro video -> PrepareSensesScreen -> galaxy transition -> NoRightPathScreen -> startExperience
// `?carousel=true` (and any path that skips the intro) skips these screens.
async function runPostIntroSequence() {
  if (postIntroSequenceRunning) return;
  postIntroSequenceRunning = true;

  // ?carousel=true / carousel-return mode skips the new transitional screens
  if (isCarouselMode) {
    startExperience();
    postIntroSequenceRunning = false;
    return;
  }

  // keep the main experience hidden underneath while transitional screens run
  const mainApp = document.getElementById('main-app');
  if (mainApp) mainApp.classList.add('hidden');

  try {
    await showPrepareSensesScreen();   // PrepareSensesScreen (pulsating peripherals)
    await triggerGalaxyTransition();   // galaxy-like immersive transition
    await showNoRightPathScreen();     // NoRightPathScreen
  } catch (error) {
    console.warn('Post-intro sequence error:', error);
  } finally {
    hidePrepareSensesScreen();
    hideNoRightPathScreen();
    postIntroSequenceRunning = false;
  }

  startExperience();
}

// "startExperience" — reveal the main experience (spec flow terminal step).
// Immersive (index): hide #main-app + show the 3D menu carousel.
// Standalone demo: reveal #main-app (intro panel); `startCapture` still fires on "Comenzar".
function startExperience() {
  if (introOverlay) introOverlay.classList.add('ended');
  const mainApp = document.getElementById('main-app');

  if (!isImmersiveExperience) {
    if (mainApp) mainApp.classList.remove('hidden');
    return;
  }

  if (mainApp) mainApp.classList.add('hidden');
  if (menuCarousel) menuCarousel.show();
}

// ---- reset ---------------------------------------------------------------
function resetDemoApp() {
  showIntroPanel();
  setCaptureProgress(0);
  setCaptureTime(CAPTURE_DURATION_SECONDS);
  clearCanvas();
  hidePrepareSensesScreen();
  hideNoRightPathScreen();
  const mainApp = document.getElementById('main-app');
  if (mainApp) mainApp.classList.remove('hidden');
}

function resetImmersiveApp() {
  resetDemoApp();

  const mainApp = document.getElementById('main-app');
  if (mainApp) mainApp.classList.remove('hidden');
  if (menuCarousel) menuCarousel.show();
}

// ---- export --------------------------------------------------------------
function downloadPng() {
  if (!dom.canvas) return;
  downloadPNG(dom.canvas, `${FILE_NAME_PREFIX}-${Date.now()}`, OUTPUT_WIDTH, OUTPUT_HEIGHT);
}

function downloadSvg() {
  if (!currentComposition || !currentMetadata) return;
  downloadSVG(currentComposition, currentMetadata, `${FILE_NAME_PREFIX}-${Date.now()}`, OUTPUT_WIDTH, OUTPUT_HEIGHT);
}

// ---- startup -------------------------------------------------------------
// Immersive load resets progress unless returning to the carousel (?carousel=true).
if (isImmersiveExperience && !isCarouselMode) {
  clearAllTransmediaData();
  clearAudioState();
  clearPasswordScreenUnlocked();
}

initializeApp();
