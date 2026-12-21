// "Cisnes reflejando elefantes": show the monitor layer at physical A5 size, then ask
// which figures the visitor saw and save the resulting profile.
import { getExperienceById } from './experiences.js';
import {
  experienciaDataKey,
  experienciaCompleteKey,
  safeStorageGet,
  safeStorageSet,
  safeStorageRemove
} from './transmediaStorage.js';
import { CISNES_OPTIONS, computeCisnesProfile } from './cisnesProfile.js';
import { startBubbleParticles } from './bubbleParticles.js';
import { showCajaReveal } from './cajaReveal.js';
import { showInstructionScreen } from './instructionScreen.js';
import { goTo } from './router.js';

const SHEET_URL = new URL('./img/PARALELO_BETA06_A5_CAPA_A_MONITOR.png', import.meta.url).href;
const SLOT = getExperienceById('cisnes').slot;
const NEXT_VIEW = 'menu';
const SHEET_INSTRUCTIONS = [
  'Toma la hoja que está dentro de la caja y apóyala sobre la imagen, haciendo coincidir los bordes.',
  'Muévela suavemente y observa qué aparece.'
];

// A5 portrait. The PNG is 1748×2480 px (A5 at 300 dpi), so both sides scale together.
const A5_WIDTH_MM = 148;
const A5_HEIGHT_MM = 210;

// Browsers cannot know a monitor's physical pixel density: CSS assumes 96 px per inch.
// The operator calibrates once per kiosk; the value is stored in DEVICE px per mm so it
// survives browser zoom, and is not cleared by the experience resets.
const CALIBRATION_KEY = 'cisnesDevicePxPerMm';
const CSS_PX_PER_MM = 96 / 25.4;

const $ = (id) => document.getElementById(id);

// ---- physical size (shared helpers, no DOM) -----------------------------
const dpr = () => window.devicePixelRatio || 1;
const defaultDevicePxPerMm = () => CSS_PX_PER_MM * dpr();

function storedDevicePxPerMm() {
  const value = Number.parseFloat(safeStorageGet(CALIBRATION_KEY));
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Current size as a percentage of the uncalibrated (CSS millimetre) size. */
function currentScale() {
  const stored = storedDevicePxPerMm();
  return stored ? (stored / defaultDevicePxPerMm()) * 100 : 100;
}

// Everything below runs per visit: the view is mounted again for the next visitor.
export function mount() {
  // Particles sit behind the A5 layer: the sheet is opaque and must stay clean for the
  // physical overlay, so the particles show around it and across the rest of the page.
  const stopParticles = startBubbleParticles();
  let active = true;
  let leaveTimer = 0;

  const view = $('cisnesView');
  const sheet = $('cisnesSheet');
  const form = $('cisnesForm');
  const optionList = $('optionList');
  const submitBtn = $('submitBtn');
  const panel = $('calibrationPanel');
  const slider = $('sizeSlider');

  // ---- physical size -------------------------------------------------------
  function applySize() {
    const pxPerMm = (storedDevicePxPerMm() ?? defaultDevicePxPerMm()) / dpr();
    const width = A5_WIDTH_MM * pxPerMm;
    const height = A5_HEIGHT_MM * pxPerMm;

    view.style.setProperty('--sheet-w', `${width}px`);
    view.style.setProperty('--sheet-h', `${height}px`);
    slider.value = String(currentScale());
    $('sizeReadout').textContent = `${currentScale().toFixed(2)} %`;
    // never shrink to fit: a smaller image would not match the paper
    $('sizeWarning').classList.toggle('hidden', height <= window.innerHeight + 1);
  }

  function setScale(percent) {
    const clamped = Math.min(200, Math.max(50, percent));
    safeStorageSet(CALIBRATION_KEY, String(defaultDevicePxPerMm() * (clamped / 100)));
    applySize();
  }

  function toggleCalibration(open = panel.classList.contains('hidden')) {
    panel.classList.toggle('hidden', !open);
    view.classList.toggle('is-calibrating', open);
    if (open) slider.focus();
  }

  sheet.src = SHEET_URL;
  applySize();
  window.addEventListener('resize', applySize);

  $('calibrateBtn').addEventListener('click', () => toggleCalibration());
  $('closeCalibrationBtn').addEventListener('click', () => toggleCalibration(false));
  $('smallerBtn').addEventListener('click', () => setScale(currentScale() - 0.25));
  $('biggerBtn').addEventListener('click', () => setScale(currentScale() + 0.25));
  $('resetSizeBtn').addEventListener('click', () => {
    safeStorageRemove(CALIBRATION_KEY);
    applySize();
  });
  slider.addEventListener('input', () => setScale(Number(slider.value)));

  function onKeyDown(event) {
    if (view.inert || view.classList.contains('hidden') || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key.toLowerCase() === 'c') toggleCalibration();
    else if (event.key === 'Escape') toggleCalibration(false);
  }
  document.addEventListener('keydown', onKeyDown);


  // ---- box reveal, then instructions ---------------------------------------
  // The sheet the visitor needs is in the box's red drawer: show that first, then the
  // instructions for the sheet on their own screen before the layer is shown.
  view.inert = true;
  showCajaReveal({ side: 'left' })
    .then(() => (active ? showInstructionScreen(SHEET_INSTRUCTIONS) : null))
    .then(() => {
      if (active) view.inert = false;
    });

  // ---- steps ---------------------------------------------------------------
  function showQuestion(show) {
    toggleCalibration(false);
    view.classList.toggle('hidden', show);
    form.classList.toggle('hidden', !show);
    if (show) $('formTitle').focus();
    else applySize();
  }

  $('continueBtn').addEventListener('click', () => showQuestion(true));
  $('backBtn').addEventListener('click', () => showQuestion(false));

  // ---- multiple choice -----------------------------------------------------
  for (const option of CISNES_OPTIONS) {
    const label = document.createElement('label');
    label.className = 'cisnes-option';

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.name = 'seen';
    input.value = option.id;
    input.setAttribute('aria-label', option.label); // keeps the option named for screen readers

    const picture = document.createElement('img');
    picture.className = 'cisnes-option-image';
    picture.src = option.image;
    picture.alt = '';
    picture.draggable = false;

    label.append(input, picture);
    optionList.append(label);
  }

  const selectedIds = () => [...form.querySelectorAll('input[name="seen"]:checked')].map((input) => input.value);

  // The visitor names what they saw; every keystroke in that field is recorded (timing and
  // key only, like the other stations) and feeds the final artwork.
  const namingInput = $('namingInput');
  const SESSION_START = performance.now();
  const keyEvents = [];
  namingInput.addEventListener('keydown', (event) => {
    keyEvents.push({ key: event.key, timestamp: performance.now() - SESSION_START });
  });

  const canSubmit = () => selectedIds().length > 0 && namingInput.value.trim().length > 0;
  const updateSubmit = () => {
    submitBtn.disabled = !canSubmit();
  };

  optionList.addEventListener('change', updateSubmit);
  namingInput.addEventListener('input', updateSubmit);

  // ---- persistence ---------------------------------------------------------
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const selections = selectedIds();
    const profile = computeCisnesProfile(selections);
    if (!profile) return;

    const data = {
      mouseEvents: [],
      keyEvents,
      naming: namingInput.value.trim(),
      selections,
      profile,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      completedAt: new Date().toISOString()
    };

    const saved = safeStorageSet(experienciaDataKey(SLOT), JSON.stringify(data))
      && safeStorageSet(experienciaCompleteKey(SLOT), 'true');
    if (!saved) {
      $('statusMsg').textContent = 'No se pudo guardar tu respuesta. Intenta de nuevo.';
      return;
    }

    submitBtn.disabled = true;
    $('statusMsg').textContent = '¡Gracias! Tu mirada ya es parte de la obra.';
    leaveTimer = setTimeout(() => goTo(NEXT_VIEW), 900);
  });

  return () => {
    active = false;
    clearTimeout(leaveTimer);
    window.removeEventListener('resize', applySize);
    document.removeEventListener('keydown', onKeyDown);
    stopParticles();
  };
}
