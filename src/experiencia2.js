// Experiencia 2 — "Experiencia Culinaria": review textarea + keystroke capture.
// Saves the "papilla" experience's data and returns to the carousel.
import { getExperienceById } from './experiences.js';
import { experienciaDataKey, experienciaCompleteKey } from './transmediaStorage.js';
import { startBubbleParticles } from './bubbleParticles.js';
import { showCajaReveal } from './cajaReveal.js';

const VIDEO_URL = new URL('./video/experiencia2.mp4', import.meta.url).href;
const EXPERIENCIA_SLOT = getExperienceById('papilla').slot;
const DATA_KEY = experienciaDataKey(EXPERIENCIA_SLOT);
const COMPLETE_KEY = experienciaCompleteKey(EXPERIENCIA_SLOT);
const NEXT_PAGE = 'index.html?carousel=true';

const bgVideo = document.getElementById('exp2BgVideo');
const reviewInput = document.getElementById('reviewInput');
const submitBtn = document.getElementById('submitBtn');
const charCount = document.getElementById('charCount');
const statusMsg = document.getElementById('statusMsg');

const keyEvents = [];
const SESSION_START = performance.now();

// ---- background video ----------------------------------------------------
if (bgVideo) {
  bgVideo.src = VIDEO_URL;
  bgVideo.play().catch(() => {
    bgVideo.muted = true;
    bgVideo.play().catch(() => {});
  });
}

// ---- particles (above the background video, below the review card) -------
startBubbleParticles({ zIndex: 1 });

// ---- keystroke capture ---------------------------------------------------
function handleKeyDown(event) {
  keyEvents.push({
    key: event.key,
    timestamp: performance.now() - SESSION_START,
  });
}

// The 3D box comes first. Keys pressed on it are not part of the visitor's review,
// so capture starts only once it is closed.
const card = reviewInput.closest('.relative');
card.inert = true;
showCajaReveal({ side: 'top' }).then(() => {
  card.inert = false;
  document.addEventListener('keydown', handleKeyDown);
});

// ---- char count ----------------------------------------------------------
reviewInput.addEventListener('input', () => {
  charCount.textContent = reviewInput.value.length;
});

// ---- persistence ---------------------------------------------------------
function saveExperienciaData() {
  const data = {
    review: reviewInput.value,
    keyEvents,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    completedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(data));
    localStorage.setItem(COMPLETE_KEY, 'true');
  } catch (error) {
    console.warn('Error saving experience data:', error);
  }
}

function setStatus(message, color) {
  statusMsg.textContent = message;
  statusMsg.style.color = color;
}

submitBtn.addEventListener('click', () => {
  if (!reviewInput.value.trim()) {
    setStatus('Por favor escribe tu reseña antes de enviar.', 'rgba(231, 80, 59, 0.8)');
    return;
  }

  setStatus('¡Gracias por tu reseña!', 'rgba(0, 173, 200, 0.8)');
  document.removeEventListener('keydown', handleKeyDown);
  saveExperienciaData();

  setTimeout(() => {
    window.location.href = NEXT_PAGE;
  }, 800);
});
