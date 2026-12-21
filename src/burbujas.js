// Experiencia 1 — Burbujas: four multiple-choice questions answered by popping bubbles.
// Wrong and blank bubbles pop; the correct one advances. Pointer movement is recorded
// across all questions and saved to the "calle" experience's slot only after the last correct answer.
import { getExperienceById } from './experiences.js';
import { experienciaDataKey, experienciaCompleteKey } from './transmediaStorage.js';
import { startBubbleParticles } from './bubbleParticles.js';
import { goTo } from './router.js';

const EXPERIENCIA_SLOT = getExperienceById('calle').slot;
const DATA_KEY = experienciaDataKey(EXPERIENCIA_SLOT);
const COMPLETE_KEY = experienciaCompleteKey(EXPERIENCIA_SLOT);
const NEXT_VIEW = 'menu';
// The fanzine is one image of two stacked halves; the top half is printed upside down,
// so each half is shown from the same image and the top one is turned 180° (see bubbles.css).
const FANZINE_URL = new URL('./img/FANZINE NEGRO OSCURO.jpg.jpeg', import.meta.url).href;

const MAX_RECORDED_EVENTS = 5000;
const RECORD_THROTTLE_MS = 33;

// Sizes are designed for 1920×1080 and scaled to the viewport.
const DESIGN_WIDTH = 1920;
const BUBBLE_DIAMETER = 126; // was 154
const BASE_SPEED = 70; // px per second at design size: gentle drift
const BLANK_COUNT = 40; // empty decoy bubbles per question (was 32)
const POP_MS = 250;
const GAP = 12; // minimum clear space between bubbles and walls
const SIZE_MIN = 0.7; // each bubble is a random size between these multiples of BUBBLE_DIAMETER
const SIZE_MAX = 1.35;
const MAX_DT = 0.05; // seconds; avoids jumps after a background tab
const AVOID_DISTANCE = 300; // design px: wrong bubbles steer away from the cursor inside this radius
const AVOID_ACCEL = 900; // design px/s² pushing a wrong bubble away from the cursor
const AVOID_MAX_SPEED_FACTOR = 2.5; // cap on avoidance speed, as a multiple of the drift speed

const BRAND = {
  teal: '#00adc8',
  red: '#e7503b',
  blue: '#4773fc',
  yellow: '#f4c153',
  pink: '#f49dd3',
  green: '#185d1a',
};
const BLANK_COLOR_ORDER = ['yellow', 'blue', 'pink', 'green', 'teal', 'red'];

// Questions, bubble colours, starting positions (fractions of width and height) and the
// correct letter, in one place.
//
// Each question's `correct` field holds the letter of its right answer.
const QUESTIONS = [
  {
    text: '¿Dónde nace la criptografía?',
    correct: 'A',
    answers: [
      { label: 'A', color: 'green', x: 0.18, y: 0.71 },
      { label: 'B', color: 'blue', x: 0.71, y: 0.45 },
      { label: 'C', color: 'pink', x: 0.31, y: 0.34 },
    ],
  },
  {
    text: '¿Cuál fue una de las primeras formas de cifrado por transposición?',
    correct: 'C',
    answers: [
      { label: 'A', color: 'teal', x: 0.46, y: 0.82 },
      { label: 'B', color: 'green', x: 0.83, y: 0.68 },
      { label: 'C', color: 'pink', x: 0.54, y: 0.48 },
      { label: 'D', color: 'red', x: 0.23, y: 0.51 },
    ],
  },
  {
    text: '¿Qué buscan los criptoanalistas?',
    correct: 'B',
    answers: [
      { label: 'A', color: 'blue', x: 0.51, y: 0.62 },
      { label: 'B', color: 'yellow', x: 0.28, y: 0.39 },
      { label: 'C', color: 'teal', x: 0.73, y: 0.39 },
    ],
  },
  {
    text: '¿Cuándo escribió su manuscrito Al-Kindi?',
    correct: 'C',
    answers: [
      { label: 'A', color: 'red', x: 0.47, y: 0.57 },
      { label: 'B', color: 'green', x: 0.19, y: 0.76 },
      { label: 'C', color: 'teal', x: 0.78, y: 0.34 },
      { label: 'D', color: 'pink', x: 0.81, y: 0.81 },
    ],
  },
];

// Everything below runs per visit: the view is mounted again for the next visitor.
export function mount() {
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

  // ---- pointer recording (all questions) -----------------------------------
  const recordedEvents = [];
  const sessionStart = performance.now();
  let lastRecordTime = 0;

  let pointer = null; // cursor position in window px, or null when it has left the window

  function onMouseOut(event) {
    if (!event.relatedTarget) pointer = null;
  }

  function onMouseMove(event) {
    pointer = { x: event.clientX, y: event.clientY };
    const now = performance.now();
    if (now - lastRecordTime >= RECORD_THROTTLE_MS && recordedEvents.length < MAX_RECORDED_EVENTS) {
      lastRecordTime = now;
      recordedEvents.push({
        x: event.clientX,
        y: event.clientY,
        timestamp: now - sessionStart,
      });
    }
  }

  // ---- geometry ------------------------------------------------------------
  const quizEl = document.getElementById('quiz');
  const questionEl = document.getElementById('quizQuestion');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let W = 0;
  let H = 0;
  let radius = 0; // radius of a bubble at size 1
  let unit = 1; // viewport scale of the 1920×1080 design
  let speed = 0;

  function measure() {
    W = window.innerWidth;
    H = window.innerHeight;
    // Scale from the 1920×1080 design; the smaller side of a 16:9 frame decides.
    unit = Math.min(W, (H * 16) / 9) / DESIGN_WIDTH;
    const diameter = BUBBLE_DIAMETER * unit;
    radius = diameter / 2;
    speed = reducedMotion ? 0 : BASE_SPEED * unit;
    quizEl.style.setProperty('--bubble-d', `${diameter}px`);
  }

  // Each bubble gets its own size: --bubble-d is set on the element, and the CSS
  // derives its width, height and text size from it.
  function setBubbleSize(bubble, scale) {
    bubble.scale = scale;
    bubble.r = radius * scale;
    bubble.el.style.setProperty('--bubble-d', `${bubble.r * 2}px`);
  }

  // Rectangles the bubbles bounce off: the question block.
  function getWalls() {
    const walls = [];
    const rect = questionEl.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) walls.push(rect);
    return walls;
  }

  // ---- bubbles -------------------------------------------------------------
  let bubbles = [];
  let currentIndex = 0;
  let finished = false;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function makeBubble(label, colorName, isBlank) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = `bubble${isBlank ? ' bubble--blank' : ''}`;
    el.style.setProperty('--bubble-color', BRAND[colorName]);
    if (isBlank) {
      el.setAttribute('aria-label', 'Burbuja vacía');
    } else {
      el.textContent = label;
      el.setAttribute('aria-label', label);
    }

    const bubble = { el, label, isBlank, x: 0, y: 0, vx: 0, vy: 0, r: 0, scale: 1, popping: false };
    setBubbleSize(bubble, SIZE_MIN + Math.random() * (SIZE_MAX - SIZE_MIN));
    el.addEventListener('click', () => onBubbleClick(bubble));
    return bubble;
  }

  function circleHitsRect(x, y, r, rect) {
    return x > rect.left - r && x < rect.right + r && y > rect.top - r && y < rect.bottom + r;
  }

  // Places a blank bubble where it overlaps neither another bubble nor a wall.
  function findFreeSpot(existing, walls, r) {
    let best = null;
    for (let attempt = 0; attempt < 300; attempt += 1) {
      const x = r + Math.random() * (W - r * 2);
      const y = r + Math.random() * (H - r * 2);
      const clearOfBubbles = existing.every((b) => Math.hypot(b.x - x, b.y - y) >= r + b.r + GAP);
      const clearOfWalls = walls.every((rect) => !circleHitsRect(x, y, r + GAP, rect));
      if (clearOfBubbles && clearOfWalls) return { x, y };
      best = best || { x, y };
    }
    return best;
  }

  function randomVelocity() {
    const angle = Math.random() * Math.PI * 2;
    return { vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
  }

  function renderQuestion(index) {
    bubbles.forEach((b) => b.el.remove());
    bubbles = [];

    const question = QUESTIONS[index];
    questionEl.textContent = question.text;
    // Restart the entrance animation for each question.
    questionEl.classList.remove('is-entering');
    void questionEl.offsetWidth;
    questionEl.classList.add('is-entering');

    measure();

    question.answers.forEach((answer) => {
      const bubble = makeBubble(answer.label, answer.color, false);
      bubble.x = clamp(answer.x * W, bubble.r, W - bubble.r);
      bubble.y = clamp(answer.y * H, bubble.r, H - bubble.r);
      Object.assign(bubble, randomVelocity());
      bubbles.push(bubble);
    });

    const walls = getWalls();
    for (let k = 0; k < BLANK_COUNT; k += 1) {
      const colorName = BLANK_COLOR_ORDER[(index + k) % BLANK_COLOR_ORDER.length];
      const bubble = makeBubble('', colorName, true);
      const spot = findFreeSpot(bubbles, walls, bubble.r);
      bubble.x = spot.x;
      bubble.y = spot.y;
      Object.assign(bubble, randomVelocity());
      bubbles.push(bubble);
    }

    bubbles.forEach((b) => quizEl.appendChild(b.el));
  }

  function popBubble(bubble) {
    bubble.popping = true;
    bubble.el.disabled = true;
    bubbles = bubbles.filter((b) => b !== bubble);

    const keyframes = reducedMotion
      ? [{ opacity: 1 }, { opacity: 0 }]
      : [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.3 }];
    const remove = () => bubble.el.remove();
    if (typeof bubble.el.animate === 'function') {
      const animation = bubble.el.animate(keyframes, { duration: POP_MS, easing: 'ease', fill: 'forwards' });
      animation.onfinish = remove;
    } else {
      setTimeout(remove, POP_MS);
    }
  }

  function finishStation() {
    if (finished) return;
    finished = true;
    saveExperienciaData();
    goTo(NEXT_VIEW);
  }

  function onBubbleClick(bubble) {
    if (bubble.popping || finished) return;

    const correct = !bubble.isBlank && bubble.label === QUESTIONS[currentIndex].correct;
    if (!correct) {
      popBubble(bubble);
      return;
    }

    currentIndex += 1;
    if (currentIndex >= QUESTIONS.length) {
      finishStation();
    } else {
      renderQuestion(currentIndex);
    }
  }

  // ---- physics -------------------------------------------------------------
  // The screen edges wrap: a bubble that fully leaves one side re-enters from the opposite side.
  function wrapAroundScreen(b) {
    if (b.x < -b.r) b.x += W + 2 * b.r;
    else if (b.x > W + b.r) b.x -= W + 2 * b.r;
    if (b.y < -b.r) b.y += H + 2 * b.r;
    else if (b.y > H + b.r) b.y -= H + 2 * b.r;
  }

  function bounceOffRect(b, rect) {
    const nearestX = clamp(b.x, rect.left, rect.right);
    const nearestY = clamp(b.y, rect.top, rect.bottom);
    let dx = b.x - nearestX;
    let dy = b.y - nearestY;
    const dist2 = dx * dx + dy * dy;
    if (dist2 >= b.r * b.r) return;

    let nx;
    let ny;
    let push;
    if (dist2 > 0) {
      const dist = Math.sqrt(dist2);
      nx = dx / dist;
      ny = dy / dist;
      push = b.r - dist;
    } else {
      // Centre inside the rectangle: exit through the nearest edge.
      const left = b.x - rect.left;
      const right = rect.right - b.x;
      const top = b.y - rect.top;
      const bottom = rect.bottom - b.y;
      const min = Math.min(left, right, top, bottom);
      nx = 0;
      ny = 0;
      if (min === left) nx = -1;
      else if (min === right) nx = 1;
      else if (min === top) ny = -1;
      else ny = 1;
      push = min + b.r;
    }

    b.x += nx * push;
    b.y += ny * push;
    const vn = b.vx * nx + b.vy * ny;
    if (vn < 0) {
      b.vx -= 2 * vn * nx;
      b.vy -= 2 * vn * ny;
    }
  }

  // Equal-mass elastic collision: velocities exchange along the contact normal.
  function collideBubbles(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const minDist = a.r + b.r;
    if (dist >= minDist || dist === 0) return;

    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = (minDist - dist) / 2;
    a.x -= nx * overlap;
    a.y -= ny * overlap;
    b.x += nx * overlap;
    b.y += ny * overlap;

    const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rel < 0) {
      a.vx += rel * nx;
      a.vy += rel * ny;
      b.vx -= rel * nx;
      b.vy -= rel * ny;
    }
  }

  // Wrong-answer and blank bubbles are pushed away from the cursor, so they are harder to pop.
  function applyCursorAvoidance(dt) {
    const unit = speed / BASE_SPEED;
    const avoidDist = AVOID_DISTANCE * unit;
    const maxSpeed = speed * AVOID_MAX_SPEED_FACTOR;
    const correctLabel = QUESTIONS[currentIndex].correct;
    bubbles.forEach((b) => {
      if (b.popping || (!b.isBlank && b.label === correctLabel)) return;
      const dx = b.x - pointer.x;
      const dy = b.y - pointer.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= avoidDist || dist === 0) return;
      const push = AVOID_ACCEL * unit * (1 - dist / avoidDist) * dt;
      b.vx += (dx / dist) * push;
      b.vy += (dy / dist) * push;
      const mag = Math.hypot(b.vx, b.vy);
      if (mag > maxSpeed) {
        b.vx = (b.vx / mag) * maxSpeed;
        b.vy = (b.vy / mag) * maxSpeed;
      }
    });
  }

  function step(dt) {
    if (!reducedMotion && pointer) applyCursorAvoidance(dt);
    if (!reducedMotion) {
      bubbles.forEach((b) => {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      });
    }

    const walls = getWalls();
    for (let pass = 0; pass < 2; pass += 1) {
      for (let i = 0; i < bubbles.length; i += 1) {
        for (let j = i + 1; j < bubbles.length; j += 1) {
          collideBubbles(bubbles[i], bubbles[j]);
        }
      }
      bubbles.forEach((b) => {
        walls.forEach((rect) => bounceOffRect(b, rect));
        wrapAroundScreen(b);
      });
    }

    bubbles.forEach((b) => {
      b.el.style.transform = `translate3d(${b.x - b.r}px, ${b.y - b.r}px, 0)`;
    });
  }

  let lastFrame = performance.now();
  let rafId = 0;
  function frame(now) {
    const dt = Math.min((now - lastFrame) / 1000, MAX_DT);
    lastFrame = now;
    step(dt);
    rafId = requestAnimationFrame(frame);
  }

  // ---- fanzine overlay -----------------------------------------------------
  const fanzineBtn = document.getElementById('fanzineBtn');
  const fanzineOverlay = document.getElementById('fanzineOverlay');
  const fanzineClose = document.getElementById('fanzineClose');
  const fanzineTop = fanzineOverlay.querySelector('.fanzine-half--top');
  const fanzineBottom = fanzineOverlay.querySelector('.fanzine-half--bottom');
  fanzineTop.style.backgroundImage = `url("${FANZINE_URL}")`;
  fanzineBottom.style.backgroundImage = `url("${FANZINE_URL}")`;

  function setFanzineOpen(open) {
    fanzineOverlay.classList.toggle('hidden', !open);
    fanzineBtn.setAttribute('aria-expanded', String(open));
  }
  function openFanzine() { setFanzineOpen(true); }
  function closeFanzine() { setFanzineOpen(false); }
  function onFanzineKey(event) {
    if (event.key === 'Escape' && !fanzineOverlay.classList.contains('hidden')) closeFanzine();
  }

  fanzineBtn.addEventListener('click', openFanzine);
  fanzineClose.addEventListener('click', closeFanzine);
  document.addEventListener('keydown', onFanzineKey);

  // ---- start ---------------------------------------------------------------
  function onResize() {
    measure();
    bubbles.forEach((b) => setBubbleSize(b, b.scale));
  }

  document.addEventListener('mouseout', onMouseOut);
  document.addEventListener('mousemove', onMouseMove);
  window.addEventListener('resize', onResize);

  const stopParticles = startBubbleParticles();
  measure();
  renderQuestion(currentIndex);
  rafId = requestAnimationFrame((now) => {
    lastFrame = now;
    frame(now);
  });

  return () => {
    finished = true;
    cancelAnimationFrame(rafId);
    document.removeEventListener('mouseout', onMouseOut);
    document.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('resize', onResize);
    document.removeEventListener('keydown', onFanzineKey);
    stopParticles();
  };
}
