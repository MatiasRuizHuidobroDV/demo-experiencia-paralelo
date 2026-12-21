// Experiencia 2 — "Experiencia Culinaria": review textarea + keystroke capture.
// Saves the "papilla" experience's data and returns to the carousel.
import { getExperienceById } from './experiences.js';
import { experienciaDataKey, experienciaCompleteKey } from './transmediaStorage.js';
import { startBubbleParticles } from './bubbleParticles.js';
import { showCajaReveal } from './cajaReveal.js';
import { goTo } from './router.js';

const EXPERIENCIA_SLOT = getExperienceById('papilla').slot;
const DATA_KEY = experienciaDataKey(EXPERIENCIA_SLOT);
const COMPLETE_KEY = experienciaCompleteKey(EXPERIENCIA_SLOT);
const NEXT_VIEW = 'menu';
const MIN_REVIEW_LENGTH = 75;
const GUIDING_QUESTIONS = [
  '¿Qué te pareció el aroma?',
  '¿Probaste cada sabor por separado o todos juntos?',
  '¿Te trajo algún recuerdo?',
];

export function mount() {
  const reviewInput = document.getElementById('reviewInput');
  const submitBtn = document.getElementById('submitBtn');
  const charCount = document.getElementById('charCount');
  const statusMsg = document.getElementById('statusMsg');

  const keyEvents = [];
  const SESSION_START = performance.now();
  let active = true;
  let leaveTimer = 0;

  // ---- particles (same ambient layer as the other screens) -----------------
  const stopParticles = startBubbleParticles({ zIndex: 1 });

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
    if (!active) return;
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
    const reviewLength = reviewInput.value.trim().length;
    if (reviewLength < MIN_REVIEW_LENGTH) {
      statusMsg.style.whiteSpace = 'pre-line';
      setStatus(
        `Tu reseña necesita al menos ${MIN_REVIEW_LENGTH} caracteres (llevas ${reviewLength}). ` +
          `Cuéntanos un poco más:\n` +
          GUIDING_QUESTIONS.map((q) => `• ${q}`).join('\n'),
        'rgba(231, 80, 59, 0.8)',
      );
      return;
    }
    statusMsg.style.whiteSpace = '';

    document.removeEventListener('keydown', handleKeyDown);
    submitBtn.disabled = true;
    saveExperienciaData();

    leaveTimer = setTimeout(() => goTo(NEXT_VIEW), 800);
  });

  return () => {
    active = false;
    clearTimeout(leaveTimer);
    document.removeEventListener('keydown', handleKeyDown);
    stopParticles();
  };
}
