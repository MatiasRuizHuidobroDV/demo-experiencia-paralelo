// App orchestration.
//   index.html (immersive kiosk, single page): password -> intro -> transitional screens ->
//     carousel menu -> station views -> final artwork, all switched by src/router.js so the
//     page never reloads and fullscreen is never lost.
//   demo.html (standalone): password -> intro -> 30 s capture -> artwork.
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
import { clearPasswordScreenUnlocked, isPasswordScreenUnlocked, showPasswordScreen } from './passwordScreen.js';
import { showBeginScreen } from './beginScreen.js';
import { startBackgroundMusic, resumeBackgroundMusic, stopBackgroundMusic } from './backgroundMusic.js';
import { defineView, goTo, onRestart } from './router.js';
import { triggerGalaxyTransition } from './experienceTransition.js';
import { CAPTURE_DURATION_MS } from './constants.js';
import {
  clearAllTransmediaData,
  experienciaCompleteKey,
  experienciaDataKey,
  safeStorageSet
} from './transmediaStorage.js';
import { EXPERIENCES } from './experiences.js';

const CAPTURE_DURATION_SECONDS = CAPTURE_DURATION_MS / 1000;
const OUTPUT_WIDTH = 1920;
const OUTPUT_HEIGHT = 1080;
const FILE_NAME_PREFIX = 'kandinsky-behavior';
const MENU_VIEW = 'menu';

const introOverlay = document.getElementById('fullscreen-intro');

let currentComposition = null;
let currentMetadata = null;
let buildAnimationCancel = null;
let captureService = null;
let menuCarousel = null;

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
  // the track starts only after the password screen is passed (startBackgroundMusic in greetWithPassword)
  if (isPasswordScreenUnlocked()) resumeBackgroundMusic();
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

  // Password screen greets the user BEFORE the intro; proceed after success.
  greetWithPassword(() => {
    if (hasArtworkParam) {
      if (introOverlay) introOverlay.classList.add('ended');
    } else {
      setupIntro();
    }
  });
}

function setupImmersiveApp() {
  menuCarousel = new MenuCarousel(EXPERIENCES);
  defineView(MENU_VIEW, {
    enter: () => menuCarousel.show(),
    leave: () => menuCarousel.hide()
  });
  onRestart(restartExperience);

  if (isCarouselMode) {
    if (introOverlay) introOverlay.classList.add('ended');
    goTo(MENU_VIEW);
    return;
  }

  // Password screen greets the user BEFORE the intro; proceed after success.
  greetWithPassword(() => {
    setupIntro();
  });
}

// Start over for the next visitor without reloading (a reload would end fullscreen):
// forget this visit, close whatever view is open and show the password screen again.
function restartExperience() {
  clearAllTransmediaData();
  clearPasswordScreenUnlocked();
  stopBackgroundMusic();
  goTo(null).then(() => {
    if (introOverlay) introOverlay.classList.remove('ended');
    greetWithPassword(setupIntro);
  });
}

// Click-to-begin first, then the password screen; `then` runs after the password is accepted.
function greetWithPassword(then) {
  showBeginScreen().then(() => {
    showPasswordScreen({
      trigger: 'app-start',
      onSuccess: () => {
        startBackgroundMusic();
        if (then) then();
      }
    });
  });
}

// Static logo screen: a click continues to the post-intro sequence.
function setupIntro() {
  if (!introOverlay) return;
  introOverlay.addEventListener('click', handleIntroClicked, { once: true });
}

let postIntroSequenceRunning = false;

function handleIntroClicked() {
  if (introOverlay) introOverlay.classList.add('ended');
  void runPostIntroSequence();
}

// Post-intro transitional flow:
//   intro click -> PrepareSensesScreen -> galaxy transition -> NoRightPathScreen -> startExperience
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

  // keep the demo app hidden underneath while transitional screens run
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
// Immersive (index): show the 3D menu carousel view.
// Standalone demo: reveal #main-app (intro panel); `startCapture` still fires on "Comenzar".
function startExperience() {
  if (introOverlay) introOverlay.classList.add('ended');

  if (!isImmersiveExperience) {
    const mainApp = document.getElementById('main-app');
    if (mainApp) mainApp.classList.remove('hidden');
    return;
  }

  goTo(MENU_VIEW);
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
// Every fresh load asks for the password again (both kiosk and standalone pages);
// ?carousel=true (a shortcut to the menu, for testing) keeps the unlock.
if (!isCarouselMode) {
  clearPasswordScreenUnlocked();
}
// Immersive load also resets progress unless returning to the carousel.
if (isImmersiveExperience && !isCarouselMode) {
  clearAllTransmediaData();
}

initializeApp();
