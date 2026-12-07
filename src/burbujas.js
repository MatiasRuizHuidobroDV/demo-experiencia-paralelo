// Experiencia 1 — Burbujas: noir flashlight canvas with floating A/B/C/D buttons.
// Records pointer movement and saves experiencia_3 data on completion.
import { initAudio, showAudio, playAudio, saveAudioState, loadAudioState, seekAudio } from './audioControl.js';

const AUDIO_URL = new URL('./audio/PROPUESTA DE AUDIO 1.mp3', import.meta.url).href;

const EXPERIENCIA_INDEX = 3;
const EXPERIENCIA_COUNT = 4;
const DATA_KEY = `experiencia_${EXPERIENCIA_INDEX}_data`;
const COMPLETE_KEY = `experiencia_${EXPERIENCIA_INDEX}_complete`;
const NEXT_PAGE = 'index.html?carousel=true';
const OBRA_COMPLETA_PAGE = 'obra-completa.html';

const MAX_RECORDED_EVENTS = 5000;
const RECORD_THROTTLE_MS = 33;
const NUM_PARTICLES = 100;
const FLASHLIGHT_REVEAL_DIST = 260;
const FLOAT_BUTTON_IDS = ['btnA', 'btnB', 'btnC', 'btnD'];
const BUTTON_HALF_SIZE = 32;
const FLOAT_BUTTON_SIZE = 64;
const NO_MOUSE = -9999;

const NOIR_COLORS = [
  '#8a7a6a', '#6b5b4b', '#a09080', '#7a6a5a', '#5a4a3a', '#9a8a7a',
  '#b0a090', '#4a3a2a',
];

// ---- audio ---------------------------------------------------------------
function restoreAudioState() {
  const restoredState = loadAudioState();
  if (!restoredState) return;

  initAudio(AUDIO_URL);

  const volumeSlider = document.getElementById('audioVolumeSlider');
  if (volumeSlider && restoredState.volume !== undefined) {
    volumeSlider.value = restoredState.volume;
  }

  seekAudio(restoredState.time || 0);
  showAudio();

  if (restoredState.wasPlaying) {
    playAudio();
  }
}

// ---- persistence ---------------------------------------------------------
function saveExperienciaData() {
  const data = {
    mouseEvents: recordedEvents,
    keyEvents: [],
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

function areAllExperienciasComplete() {
  try {
    return Array.from({ length: EXPERIENCIA_COUNT }, (_, i) => i)
      .every((i) => localStorage.getItem(`experiencia_${i}_complete`) === 'true');
  } catch {
    return false;
  }
}

// The only way to complete the station: choosing a button.
function handleComplete() {
  saveAudioState();
  saveExperienciaData();
  window.location.href = areAllExperienciasComplete() ? OBRA_COMPLETA_PAGE : NEXT_PAGE;
}

// ---- canvas --------------------------------------------------------------
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let W = 0;
let H = 0;

function resize() {
  W = canvas.width = window.innerWidth;
  H = canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// ---- pointer -------------------------------------------------------------
let mouse = { x: NO_MOUSE, y: NO_MOUSE };
let prevMouse = { x: NO_MOUSE, y: NO_MOUSE };
const mouseVel = { x: 0, y: 0 };
let flashlightFlicker = 0;

const recordedEvents = [];
const sessionStart = performance.now();
let lastRecordTime = 0;

document.addEventListener('mousemove', (event) => {
  prevMouse = { ...mouse };
  mouse.x = event.clientX;
  mouse.y = event.clientY;
  mouseVel.x = mouse.x - prevMouse.x;
  mouseVel.y = mouse.y - prevMouse.y;
  flashlightFlicker = Math.random() * 0.04;

  const now = performance.now();
  if (now - lastRecordTime >= RECORD_THROTTLE_MS && recordedEvents.length < MAX_RECORDED_EVENTS) {
    lastRecordTime = now;
    recordedEvents.push({
      x: event.clientX,
      y: event.clientY,
      timestamp: now - sessionStart,
    });
  }
});

document.addEventListener('mouseleave', () => {
  mouse.x = NO_MOUSE;
  mouse.y = NO_MOUSE;
  mouseVel.x = 0;
  mouseVel.y = 0;
});

// Leaving or hiding the page keeps the soundtrack position only; it must not
// mark the station as complete.
window.addEventListener('beforeunload', saveAudioState);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveAudioState();
});

// ---- film grain ----------------------------------------------------------
function createGrainData(w, h) {
  const buffer = new Uint8Array(w * h);
  for (let i = 0; i < buffer.length; i += 1) {
    buffer[i] = Math.random() * 255;
  }
  return buffer;
}

const grainData = createGrainData(128, 128);

function drawFilmGrain() {
  const imageData = ctx.createImageData(128, 128);
  for (let i = 0; i < grainData.length; i += 1) {
    const v = grainData[i] * 0.3;
    imageData.data[i * 4] = v;
    imageData.data[i * 4 + 1] = v;
    imageData.data[i * 4 + 2] = v;
    imageData.data[i * 4 + 3] = 20;
  }
  ctx.putImageData(imageData, 0, 0);
}

function updateGrain() {
  for (let i = 0; i < grainData.length; i += 1) {
    grainData[i] = Math.random() * 255;
  }
}

// ---- particles -----------------------------------------------------------
class Particle {
  constructor() {
    this.radius = 4 + Math.random() * 16;
    this.x = Math.random() * (W + this.radius * 2) - this.radius;
    this.y = Math.random() * (H + this.radius * 2) - this.radius;
    this.vx = (Math.random() - 0.5) * 0.2;
    this.vy = (Math.random() - 0.5) * 0.2;
    this.color = NOIR_COLORS[Math.floor(Math.random() * NOIR_COLORS.length)];
    this.opacity = 0.08 + Math.random() * 0.2;
    this.pulse = Math.random() * Math.PI * 2;
    this.pulseSpeed = 0.1 + Math.random() * 0.2;
    this.driftX = (Math.random() - 0.5) * 0.08;
    this.driftY = (Math.random() - 0.5) * 0.08;
    this.glowIntensity = 0.3 + Math.random() * 0.7;
  }

  update() {
    this.pulse += this.pulseSpeed * 0.016;
    this.vx += this.driftX * 0.002;
    this.vy += this.driftY * 0.002;

    const speed = Math.hypot(mouseVel.x, mouseVel.y);
    if (speed > 0.5 && mouse.x > NO_MOUSE) {
      const dx = this.x - mouse.x;
      const dy = this.y - mouse.y;
      const dist = Math.hypot(dx, dy);
      const maxDist = 280;
      if (dist < maxDist && dist > 0) {
        const strength = (1 - dist / maxDist) * Math.min(speed * 0.06, 3);
        this.vx += mouseVel.x * 0.008 + (dx / dist) * strength * 0.3;
        this.vy += mouseVel.y * 0.008 + (dy / dist) * strength * 0.3;
      }
    }

    this.vx *= 0.99;
    this.vy *= 0.99;
    this.x += this.vx;
    this.y += this.vy;

    const margin = this.radius * 2;
    if (this.x < -margin) this.x = W + margin;
    if (this.x > W + margin) this.x = -margin;
    if (this.y < -margin) this.y = H + margin;
    if (this.y > H + margin) this.y = -margin;
  }

  draw() {
    const pulseRadius = this.radius + Math.sin(this.pulse) * this.radius * 0.08;
    const baseAlpha = this.opacity * (0.4 + 0.6 * Math.max(0, Math.sin(this.pulse + 1)));

    const grad = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, pulseRadius);
    grad.addColorStop(0, this.color + Math.floor(baseAlpha * 200).toString(16).padStart(2, '0'));
    grad.addColorStop(0.3, this.color + Math.floor(baseAlpha * 120).toString(16).padStart(2, '0'));
    grad.addColorStop(1, this.color + '00');

    ctx.beginPath();
    ctx.arc(this.x, this.y, pulseRadius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(this.x - pulseRadius * 0.12, this.y - pulseRadius * 0.12, pulseRadius * 0.25, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(220,210,190,${baseAlpha * 0.1})`;
    ctx.fill();
  }
}

const particles = Array.from({ length: NUM_PARTICLES }, () => new Particle());

// ---- floating buttons ----------------------------------------------------
const floatBtns = [];

FLOAT_BUTTON_IDS.forEach((id, index) => {
  const el = document.getElementById(id);
  el.addEventListener('click', handleComplete);

  const angle = (index / FLOAT_BUTTON_IDS.length) * Math.PI * 2 + Math.random() * 0.5;
  const dist = 80 + Math.random() * 120;

  floatBtns.push({
    el,
    x: W / 2 + Math.cos(angle) * dist,
    y: H / 2 + Math.sin(angle) * dist,
    vx: (Math.random() - 0.5) * 0.05,
    vy: (Math.random() - 0.5) * 0.05,
    driftX: (Math.random() - 0.5) * 0.02,
    driftY: (Math.random() - 0.5) * 0.02,
    visible: true,
  });
});

function updateFloatBtns() {
  floatBtns.forEach((b) => {
    b.vx += b.driftX * 0.001;
    b.vy += b.driftY * 0.001;

    if (mouse.x > NO_MOUSE) {
      const dx = b.x - mouse.x;
      const dy = b.y - mouse.y;
      const distM = Math.hypot(dx, dy);
      const maxDist = 200;
      if (distM < maxDist && distM > 0) {
        const strength = (1 - distM / maxDist) * 0.15;
        b.vx += (dx / distM) * strength * 0.02;
        b.vy += (dy / distM) * strength * 0.02;
      }
    }

    b.vx *= 0.98;
    b.vy *= 0.98;
    b.x += b.vx;
    b.y += b.vy;

    if (b.x < BUTTON_HALF_SIZE) { b.x = BUTTON_HALF_SIZE; b.vx *= -0.5; }
    if (b.x > W - BUTTON_HALF_SIZE) { b.x = W - BUTTON_HALF_SIZE; b.vx *= -0.5; }
    if (b.y < BUTTON_HALF_SIZE) { b.y = BUTTON_HALF_SIZE; b.vy *= -0.5; }
    if (b.y > H - BUTTON_HALF_SIZE) { b.y = H - BUTTON_HALF_SIZE; b.vy *= -0.5; }

    const distToMouse = Math.hypot(b.x - mouse.x, b.y - mouse.y);
    const revealed = mouse.x > NO_MOUSE && distToMouse < FLASHLIGHT_REVEAL_DIST;

    if (revealed !== b.visible) {
      b.visible = revealed;
      b.el.style.pointerEvents = revealed ? 'auto' : 'none';
    }

    const offset = `translate3d(${b.x - FLOAT_BUTTON_SIZE / 2}px, ${b.y - FLOAT_BUTTON_SIZE / 2}px, 0)`;

    if (revealed) {
      b.el.style.opacity = '1';
      b.el.style.transform = `${offset} scale(1.15)`;
      b.el.style.boxShadow = '0 0 40px rgba(200,180,160,0.35), 0 0 80px rgba(200,180,160,0.15), inset 0 0 30px rgba(200,180,160,0.12)';
      b.el.style.borderColor = 'rgba(220,200,180,0.6)';
    } else {
      b.el.style.opacity = '0.6';
      b.el.style.transform = `${offset} scale(1)`;
      b.el.style.boxShadow = '0 0 20px rgba(180,165,145,0.2), inset 0 0 12px rgba(180,165,145,0.08)';
      b.el.style.borderColor = 'rgba(180,165,145,0.15)';
    }
  });
}

// ---- animation loop ------------------------------------------------------
function animate() {
  updateGrain();
  ctx.clearRect(0, 0, W, H);

  const bgGrad = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.6);
  bgGrad.addColorStop(0, '#0a0a0d');
  bgGrad.addColorStop(0.5, '#070709');
  bgGrad.addColorStop(1, '#020203');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  particles.forEach((particle) => particle.update());
  particles.forEach((particle) => particle.draw());

  updateFloatBtns();
  drawFilmGrain();

  const isOnScreen = mouse.x > 0 && mouse.x < W && mouse.y > 0 && mouse.y < H;

  if (isOnScreen) {
    const flicker = 1 - flashlightFlicker + 0.02;
    const innerRadius = 40 * flicker;
    const midRadius = 180 * flicker;
    const outerRadius = 400 * flicker;

    const lightGrad = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, outerRadius);
    lightGrad.addColorStop(0, 'rgba(0,0,0,0)');
    lightGrad.addColorStop(innerRadius / outerRadius, 'rgba(0,0,0,0)');
    lightGrad.addColorStop(midRadius / outerRadius, `rgba(15,10,5,${0.3 * flicker})`);
    lightGrad.addColorStop(1, `rgba(0,0,0,${0.92 * flicker})`);
    ctx.fillStyle = lightGrad;
    ctx.fillRect(0, 0, W, H);

    const midRadiusHalf = midRadius * 0.5;
    const warmGrad = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, midRadiusHalf);
    warmGrad.addColorStop(0, 'rgba(180,150,100,0.02)');
    warmGrad.addColorStop(1, 'rgba(180,150,100,0)');
    ctx.fillStyle = warmGrad;
    ctx.fillRect(0, 0, W, H);

    const beamGrad = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, midRadius * 0.3);
    beamGrad.addColorStop(0, 'rgba(200,180,140,0.015)');
    beamGrad.addColorStop(1, 'rgba(200,180,140,0)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.95)';
    ctx.fillRect(0, 0, W, H);
  }

  const vignetteGrad = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.7);
  vignetteGrad.addColorStop(0, 'rgba(0,0,0,0)');
  vignetteGrad.addColorStop(1, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = vignetteGrad;
  ctx.fillRect(0, 0, W, H);

  requestAnimationFrame(animate);
}

restoreAudioState();
animate();
