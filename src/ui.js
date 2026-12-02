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
const canvas = document.getElementById('artCanvas');
const ctx = canvas.getContext('2d');

// Ensure canvas fills the full viewport and accounts for devicePixelRatio
let logicalSize = { w: 0, h: 0, dpr: 1 };

function fitCanvasToViewport() {
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const w = Math.max(320, Math.floor(window.innerWidth));
  const h = Math.max(240, Math.floor(window.innerHeight));
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  // set transform so drawing uses CSS pixels coordinates
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // remember LOGICAL (CSS px) size; composition/art must use this, not backing-store px
  logicalSize = { w, h, dpr };
}

// initialize and keep in sync with window size
fitCanvasToViewport();
window.addEventListener('resize', () => {
  fitCanvasToViewport();
});

export const dom = {
  startButton,
  restartButton,
  downloadPngButton,
  downloadSvgButton,
  canvas,
  ctx
};

// also expose utility to let other modules refit when needed
export function fitCanvasToViewportExport() { fitCanvasToViewport(); }

// logical canvas size in CSS px (backing store is w*dpr x h*dpr); use for composition size
export function getLogicalSize() { return { ...logicalSize }; }

export function showIntroPanel() {
  introPanel.classList.remove('hidden');
  capturePanel.classList.add('hidden');
  processingPanel.classList.add('hidden');
  resultPanel.classList.add('hidden');
}

export function showCapturePanel() {
  introPanel.classList.add('hidden');
  capturePanel.classList.remove('hidden');
  processingPanel.classList.add('hidden');
  resultPanel.classList.add('hidden');
}

export function showProcessingPanel() {
  introPanel.classList.add('hidden');
  capturePanel.classList.add('hidden');
  processingPanel.classList.remove('hidden');
  resultPanel.classList.add('hidden');
}

export function showResultPanel() {
  introPanel.classList.add('hidden');
  capturePanel.classList.add('hidden');
  processingPanel.classList.add('hidden');
  resultPanel.classList.remove('hidden');
}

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
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}
