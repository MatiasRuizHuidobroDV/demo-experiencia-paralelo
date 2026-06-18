import { dom, showIntroPanel, showCapturePanel, showProcessingPanel, showResultPanel, setCaptureStatus, setCaptureTime, setCaptureProgress, clearCanvas } from './ui.js';
import { CaptureService } from './captureService.js';
import { analyzeBehavior, computeBehaviorProfile, computeSeed, mulberry32 } from './behaviorAnalysis.js';
import { generatePalette, generateComposition } from './compositionService.js';
import { renderComposition, animateBuildComposition } from './renderService.js';
import { downloadPNG, downloadSVG } from './downloadService.js';

let currentComposition = null;
let currentMetadata = null;
let buildAnimationCancel = null;
let captureService = null;

function initializeApp() {
  dom.startButton.addEventListener('click', startCapture);
  dom.restartButton.addEventListener('click', resetApp);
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

  showIntroPanel();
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

async function handleCaptureComplete(data) {
  showProcessingPanel();

  console.log('🎨 [INICIO] Procesando captura... eventos mouse:', data.mouseEvents.length, 'eventos teclado:', data.keyEvents.length);

  const features = analyzeBehavior(data);
  console.log('✅ Análisis completado', features);

  const profile = computeBehaviorProfile(features);
  console.log('✅ Perfil generado:', profile);

  const seed = await computeSeed(profile);
  const rng = mulberry32(seed);
  const palette = generatePalette(profile);
  console.log('✅ Paleta generada:', palette);

  const composition = generateComposition(data, features, profile, rng, palette, dom.canvas.width, dom.canvas.height);
  currentComposition = composition;
  currentMetadata = { seed, profile };

  renderComposition(dom.ctx, composition);
  showResultPanel();

  if (buildAnimationCancel) {
    buildAnimationCancel();
  }
  buildAnimationCancel = animateBuildComposition(dom.ctx, composition, palette);
}

function resetApp() {
  showIntroPanel();
  setCaptureProgress(0);
  setCaptureTime(30);
  clearCanvas();
}

function downloadPng() {
  if (!dom.canvas) return;
  const fileNameBase = `kandinsky-behavior-${Date.now()}`;
  // export PNG at 1920x1080
  downloadPNG(dom.canvas, fileNameBase, 1920, 1080);
}

function downloadSvg() {
  if (!currentComposition || !currentMetadata) return;
  const fileNameBase = `kandinsky-behavior-${Date.now()}`;
  // export SVG sized to 1920x1080 (viewBox preserved)
  downloadSVG(currentComposition, currentMetadata, fileNameBase, 1920, 1080);
}

initializeApp();
