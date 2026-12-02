import { dom, showIntroPanel, showCapturePanel, showProcessingPanel, showResultPanel, setCaptureStatus, setCaptureTime, setCaptureProgress, clearCanvas, getLogicalSize } from './ui.js';
import { CaptureService } from './captureService.js';
import { analyzeBehavior, computeBehaviorProfile, computeSeed, mulberry32 } from './behaviorAnalysis.js';
import { generatePalette, generateComposition } from './compositionService.js';
import { renderComposition, animateBuildComposition } from './renderService.js';
import { downloadPNG, downloadSVG } from './downloadService.js';
import { MenuCarousel } from './menuCarousel.js';
import { clearAudioState } from './audioControl.js';
import { clearPasswordScreenUnlocked, showPasswordScreen } from './passwordScreen.js';

const introVideoUrl = new URL('./video/PARALELO LOGO FINAL 2.mp4', import.meta.url).href;
const introOverlay = document.getElementById('fullscreen-intro');
const introVideo = document.getElementById('introVideo');
const fullscreenPrompt = document.querySelector('.fullscreen-prompt');

let currentComposition = null;
let currentMetadata = null;
let buildAnimationCancel = null;
let captureService = null;
let menuCarousel = null;

const artworks = [
  {
    url: new URL('./img/cisnes-que-se-reflejan-como-elefantes-dali.webp', import.meta.url).href,
    title: 'Swans Reflecting Elephants',
    author: 'Salvador Dalí',
    year: '1937'
  },
  {
    url: new URL('./img/de-chirico-l-enigme-de-l-heure.webp', import.meta.url).href,
    title: 'The Enigma of an Hour',
    author: 'Giorgio de Chirico',
    year: '1911'
  },
  {
    url: new URL('./img/remedios-varo_papillaestellar.webp', import.meta.url).href,
    title: 'Papilla Estelar',
    author: 'Remedios Varo',
    year: '1958'
  },
  {
    url: new URL('./img/Umberto_Boccioni_The_Street_Enters_the_House.jpg', import.meta.url).href,
    title: 'The Street Enters the House',
    author: 'Umberto Boccioni',
    year: '1911'
  },
];

const artworkUrls = artworks.map(a => a.url);

const isImmersiveExperience = !!document.getElementById('menu-carousel-section');
const isCarouselMode = new URLSearchParams(window.location.search).has('carousel');

if (isImmersiveExperience && !isCarouselMode) {
  for (let i = 0; i < 4; i++) {
    localStorage.removeItem('experiencia_' + i + '_data');
    localStorage.removeItem('experiencia_' + i + '_complete');
  }
  localStorage.removeItem('experiencias_all_complete');
  clearAudioState();
  clearPasswordScreenUnlocked();
}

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

  captureService = new CaptureService({
    onComplete: handleCaptureComplete,
    onStatus: setCaptureStatus,
    onProgress: (percent, remainingSeconds) => {
      setCaptureProgress(percent);
      setCaptureTime(remainingSeconds);
    }
  });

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
  localStorage.setItem('experiencia_0_complete', 'true');
  localStorage.setItem('experiencia_1_complete', 'true');

  dom.startButton.addEventListener('click', startCaptureFromCarousel);
  dom.restartButton.addEventListener('click', resetImmersiveApp);
  dom.downloadPngButton.addEventListener('click', downloadPng);
  dom.downloadSvgButton.addEventListener('click', downloadSvg);

  captureService = new CaptureService({
    onComplete: handleCaptureComplete,
    onStatus: setCaptureStatus,
    onProgress: (percent, remainingSeconds) => {
      setCaptureProgress(percent);
      setCaptureTime(remainingSeconds);
    }
  });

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

  // Adjuntar listener para cuando termine
  introVideo.addEventListener('ended', handleIntroVideoEnded);

  // Adjuntar SOLO el listener de click - NO reproducir automáticamente
  if (introOverlay) {
    const playHandler = async () => {
      try {
        await introVideo.play();
        if (fullscreenPrompt) {
          fullscreenPrompt.classList.add('hidden');
        }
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

async function handleIntroVideoEnded() {
  if (introOverlay) {
    introOverlay.classList.add('ended');
  }

  if (!isImmersiveExperience) {
    return;
  }

  const mainApp = document.getElementById('main-app');

  if (mainApp) {
    mainApp.classList.add('hidden');
  }

  if (menuCarousel) {
    menuCarousel.show();
  }
}

function startCapture() {
  if (buildAnimationCancel) {
    buildAnimationCancel();
    buildAnimationCancel = null;
  }

  showCapturePanel();
  setCaptureStatus('Preparando captura…');
  setCaptureTime(30);
  setCaptureProgress(0);
  captureService.start();
}

function startCaptureFromCarousel() {
  if (buildAnimationCancel) {
    buildAnimationCancel();
    buildAnimationCancel = null;
  }

  if (menuCarousel) {
    menuCarousel.hide();
  }

  showCapturePanel();
  setCaptureStatus('Preparando captura…');
  setCaptureTime(30);
  setCaptureProgress(0);
  captureService.start();
}

function saveExperienciaData(data) {
  const artworkParam = new URLSearchParams(window.location.search).get('artwork');
  if (artworkParam === null) return;
  const idx = parseInt(artworkParam);
  const expData = {
    mouseEvents: data.mouseEvents,
    keyEvents: data.keyEvents,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    completedAt: new Date().toISOString()
  };
  try {
    localStorage.setItem('experiencia_' + idx + '_data', JSON.stringify(expData));
    localStorage.setItem('experiencia_' + idx + '_complete', 'true');
    const allDone = [0, 1, 2, 3].every(i =>
      localStorage.getItem('experiencia_' + i + '_complete') === 'true'
    );
    if (allDone) {
      setTimeout(function () {
        window.location.href = 'obra-completa.html';
      }, 1000);
    }
  } catch (e) {
    console.warn('Error saving experience data:', e);
  }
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

  if (buildAnimationCancel) {
    buildAnimationCancel();
  }
  buildAnimationCancel = animateBuildComposition(dom.ctx, composition, palette);
}

function resetDemoApp() {
  showIntroPanel();
  setCaptureProgress(0);
  setCaptureTime(30);
  clearCanvas();
}

function resetImmersiveApp() {
  showIntroPanel();
  setCaptureProgress(0);
  setCaptureTime(30);
  clearCanvas();

  const mainApp = document.getElementById('main-app');
  if (mainApp) {
    mainApp.classList.remove('hidden');
  }

  if (menuCarousel) {
    menuCarousel.show();
  }
}

function downloadPng() {
  if (!dom.canvas) return;
  const fileNameBase = `kandinsky-behavior-${Date.now()}`;
  downloadPNG(dom.canvas, fileNameBase, 1920, 1080);
}

function downloadSvg() {
  if (!currentComposition || !currentMetadata) return;
  const fileNameBase = `kandinsky-behavior-${Date.now()}`;
  downloadSVG(currentComposition, currentMetadata, fileNameBase, 1920, 1080);
}

initializeApp();
