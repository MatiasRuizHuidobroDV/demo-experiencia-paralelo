// 2D canvas version of the carousel particles (src/three/ParticleSystem.js), so the
// burbujas page shows the same look without loading three.js. Same count, colours,
// lifetimes, fade in/out, wobble and opacity pulse; the 3D world is mapped to the
// full screen the way the carousel camera sees it.

const COUNT = 400;
const COLORS = ['#00adc8', '#f49dd3', '#e7503b'];
const MIN_LIFE = 6;
const MAX_LIFE = 14;
const SPEED = 0.35; // world units per second in the carousel
const MIN_SIZE = 0.12; // world units, as in ParticleSystem
const MAX_SIZE_EXTRA = 0.22;
const CAMERA_DISTANCE = 13; // camera at z=12, particles at z≈-1
const HALF_FOV_TAN = Math.tan((55 * Math.PI) / 360); // PerspectiveCamera(55)
const MAX_DT = 1 / 30;

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// zIndex 0 (default) puts the layer behind page content; pass a higher value to draw it
// above a background video or overlay that comes earlier in the page.
// parent: mount the canvas inside this element instead of <body> (e.g. a full-screen overlay).
// Returns stop(): removes the layer and its listeners (views call it when they unmount).
export function startBubbleParticles({ zIndex = 0, parent = null } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'bubble-particles';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.zIndex = String(zIndex);
  if (parent) {
    parent.append(canvas);
  } else if (zIndex > 0) {
    document.body.append(canvas);
  } else {
    document.body.prepend(canvas);
  }
  const ctx = canvas.getContext('2d');

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const colors = COLORS.map(hexToRgb);

  let W = 0;
  let H = 0;
  // World-to-pixel scale at the particle depth, from the camera's field of view.
  let pxPerUnit = 0;
  let halfWidthUnits = 0;
  let halfHeightUnits = 0;
  let dpr = 1;

  const particles = [];

  function spawn(p, randomAge) {
    p.x = (Math.random() * 2 - 1) * halfWidthUnits;
    p.y = (Math.random() * 2 - 1) * halfHeightUnits;
    const angle = Math.random() * Math.PI * 2;
    const v = SPEED * (0.5 + Math.random() * 0.8);
    p.vx = Math.cos(angle) * v;
    p.vy = Math.sin(angle) * v;
    p.life = MIN_LIFE + Math.random() * (MAX_LIFE - MIN_LIFE);
    p.age = randomAge ? Math.random() * p.life : 0;
    p.phase = Math.random() * Math.PI * 2;
  }

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    halfHeightUnits = HALF_FOV_TAN * CAMERA_DISTANCE;
    halfWidthUnits = halfHeightUnits * (W / H);
    // Same formula as three.js point sizing: size * (height / 2) / distance.
    pxPerUnit = H / 2 / CAMERA_DISTANCE;
  }

  for (let i = 0; i < COUNT; i += 1) {
    const color = colors[i % colors.length];
    particles.push({
      size: MIN_SIZE + Math.random() * MAX_SIZE_EXTRA,
      color,
      x: 0, y: 0, vx: 0, vy: 0, life: 1, age: 0, phase: 0,
    });
  }

  resize();
  particles.forEach((p) => spawn(p, true));

  let time = 0;
  let last = performance.now();
  let rafId = 0;

  function draw(elapsed) {
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    const opacity = 0.75 + Math.sin(elapsed * 0.05) * 0.2;

    for (const p of particles) {
      const t = Math.min(Math.max(p.age / p.life, 0), 1);
      const alpha = Math.sin(Math.PI * t) * opacity;
      if (alpha <= 0.001) continue;

      const sx = (p.x / halfWidthUnits) * (W / 2) + W / 2;
      const sy = -(p.y / halfHeightUnits) * (H / 2) + H / 2;
      const radius = (p.size * pxPerUnit) / 2; // point diameter is size * pxPerUnit
      const [r, g, b] = p.color;

      const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, radius);
      grad.addColorStop(0, `rgba(${r},${g},${b},${alpha})`);
      grad.addColorStop(0.5, `rgba(${r},${g},${b},${alpha * 0.5})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function step(dt) {
    time += dt;
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) spawn(p, false);

      const wobble = Math.sin(time * 0.6 + p.phase) * 0.12;
      p.x += (p.vx + wobble * 0.5) * dt;
      p.y += (p.vy + wobble) * dt;

      if (p.x > halfWidthUnits) p.x = -halfWidthUnits;
      else if (p.x < -halfWidthUnits) p.x = halfWidthUnits;
      if (p.y > halfHeightUnits) p.y = -halfHeightUnits;
      else if (p.y < -halfHeightUnits) p.y = halfHeightUnits;
    }
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, MAX_DT);
    last = now;
    step(dt);
    draw(time);
    rafId = requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);

  if (reducedMotion) {
    draw(0);
  } else {
    rafId = requestAnimationFrame(frame);
  }

  return function stop() {
    cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
    canvas.remove();
  };
}
