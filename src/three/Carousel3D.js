import * as THREE from 'three';
import { isExperienciaComplete } from '../transmediaStorage.js';

// Noir-Immersive palette (brand), but NO color-cycling border on artworks.
// Card border removed; only rounded corners remain.
// (brand colors Teal #00adc8 / Red #e7503b / Pink #f49dd3 used elsewhere.)

// Card count
const CARD_COUNT = 4;

// ROLODEX (vertical reel) — NOT a spiral.
// Cards in a vertical ring around a HORIZONTAL (X) axis; reel spins vertically.
const ROLODEX_RADIUS = 2.5;
const ROTATION_AXIS = new THREE.Vector3(1, 0, 0);
const ROTATION_ORDER = 'XYZ';

// Damped rotation. Smoothing: frame-rate-independent exponential damping +
// clamped `delta` (no first-frame / hitch jumps). Lower k = even smoother,
// slower easing; lower k = clearer, smoother visible transition between cards.
const ROTATION_DAMPING = 6;
const MAX_DELTA = 1 / 30; // clamp dt; prevents snap on slow frames / tab refocus

// Snap-to-card: rest exactly on a card. Snap when essentially settled so
// there's no endless micro-motion. Card step = 360 / count (90° for 4 cards).
const SETTLE_EPSILON = 0.05; // deg

// Hover polish: hovered card eases up slightly; everything stays calm.
const HOVER_SCALE = 0.03;   // grow ~3% on hover
const HOVER_EASING = 12;    // hover ease rate (1/s)
const HOVER_EPSILON = 0.001;

// Peek: render front + previous + next so users see there are more works to spin.
// Adjacent cards render artwork-face (not edge-on), scaled down + faded.
const PEEK_SCALE = 0.5;     // adjacent card size vs front
const PEEK_OPACITY = 0.45;  // adjacent card fade vs front
const PEEK_NUDGE = 0.5;     // push adjacent slightly outward (scene units)

// Completed cards
const COMPLETED_DESATURATE = 0.85;

// --- Card size: artwork takes MOST OF THE SCREEN -----------------------------
// Artwork aspect (all carousel images 1030x718). Card aspect MATCHES image
// aspect + no letterbox + no shrink. Card is large; scene scales with viewport.
const CARD_ASPECT = 1030 / 718;
const CARD_WIDTH = 9.0;                         // large: artwork dominates screen
const CARD_HEIGHT = CARD_WIDTH / CARD_ASPECT;   // ~6.27
const MAX_TEXTURE_PX = 1600;                    // cap raster for perf

// --- Liquid-glass metadata overlay (title / author / date) -------------------
const GLASS_FONT = 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif';
const GLASS_PANEL = {
  pad: 0.035,        // fraction of card width
  heightFrac: 0.16,  // panel height fraction of card height (smaller footprint)
  radiusFrac: 0.16,  // corner radius fraction of panel height
  tintTop: 'rgba(255,255,255,0.10)',
  tintBottom: 'rgba(15,18,24,0.22)',
  glossTop: 'rgba(255,255,255,0.22)',
  glossMid: 'rgba(255,255,255,0.05)',
  border: 'rgba(255,255,255,0.45)',
  blurFrac: 0.012,
};

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function wrapLines(ctx, text, maxWidth, maxLines) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  let line = '';
  let lines = [];
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  if (maxLines && lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + '…';
  }
  return lines;
}

/**
 * Composite full-size artwork + liquid-glass panel + title/author/date into a
 * CanvasTexture. Apple-style "liquid glass": translucent, backdrop-blurred,
 * glossy, highlighted rounded border.
 */
function makeCardTexture(image, meta = {}) {
  const imgW = image.naturalWidth || image.width || 1030;
  const imgH = image.naturalHeight || image.height || 718;
  const scale = Math.min(1, MAX_TEXTURE_PX / Math.max(imgW, imgH));
  const W = Math.max(1, Math.round(imgW * scale));
  const H = Math.max(1, Math.round(imgH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Full-size artwork
  ctx.drawImage(image, 0, 0, W, H);

  // Liquid-glass panel (bottom)
  const pad = Math.round(W * GLASS_PANEL.pad);
  const panelW = W - pad * 2;
  const panelH = Math.round(H * GLASS_PANEL.heightFrac);
  const px = pad;
  const py = H - panelH - pad;
  const radius = Math.round(panelH * GLASS_PANEL.radiusFrac);

  // Backdrop blur: blur the artwork region under the panel, then tint
  ctx.save();
  roundRect(ctx, px, py, panelW, panelH, radius);
  ctx.clip();
  ctx.filter = 'blur(' + Math.max(2, Math.round(W * GLASS_PANEL.blurFrac)) + 'px)';
  ctx.drawImage(canvas, px, py, panelW, panelH, px, py, panelW, panelH);
  ctx.filter = 'none';
  ctx.fillStyle = GLASS_PANEL.tintTop; ctx.fillRect(px, py, panelW, panelH);
  ctx.fillStyle = GLASS_PANEL.tintBottom; ctx.fillRect(px, py, panelW, panelH);
  const gloss = ctx.createLinearGradient(0, py, 0, py + panelH);
  gloss.addColorStop(0, GLASS_PANEL.glossTop);
  gloss.addColorStop(0.5, GLASS_PANEL.glossMid);
  gloss.addColorStop(1, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = gloss; ctx.fillRect(px, py, panelW, panelH);
  ctx.restore();

  // Highlighted rounded border
  roundRect(ctx, px + 1, py + 1, panelW - 2, panelH - 2, radius);
  ctx.lineWidth = Math.max(1.5, W * 0.0018);
  ctx.strokeStyle = GLASS_PANEL.border;
  ctx.stroke();

  // Title / author / date — CENTERED inside glass, compact (small footprint)
  const innerW = panelW - pad * 2;
  const cx = px + panelW / 2;                 // horizontal center
  const titleSize = Math.round(H * 0.042);    // smaller title
  const metaSize = Math.round(H * 0.030);     // smaller author/year
  const lineH = Math.round(titleSize * 1.15);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // title (wrapped, max 2 lines)
  ctx.fillStyle = 'rgba(255,255,255,0.98)';
  ctx.font = '700 ' + titleSize + 'px ' + GLASS_FONT;
  const titleLines = wrapLines(ctx, meta.title || '', innerW, 2);
  const titleH = titleLines.length * lineH;

  // secondary line: "author · year" centered
  const metaLine = [meta.author, meta.year || meta.date].filter(Boolean).join(' · ');
  const metaH = metaLine ? Math.round(metaSize * 1.4) : 0;

  // vertical centering of the whole text block within the smaller panel
  let y = py + Math.max(0, (panelH - (titleH + metaH)) / 2);

  for (let i = 0; i < titleLines.length; i++) {
    ctx.fillText(titleLines[i], cx, y + i * lineH + lineH / 2);
  }
  y += titleH;

  if (metaLine) {
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.font = '500 ' + metaSize + 'px ' + GLASS_FONT;
    ctx.fillText(metaLine, cx, y + metaSize * 0.7);
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export class Carousel3D {
  constructor(artworkUrls = [], artworks = []) {
    this.artworkUrls = artworkUrls;
    this.artworks = artworks;
    this.group = new THREE.Group();
    this.group.rotation.order = ROTATION_ORDER;
    this.cards = [];
    this.currentRotation = 0;
    this.targetRotation = 0;
    this._velocity = 0;
    this.radius = ROLODEX_RADIUS;
    this.cardWidth = CARD_WIDTH;
    this.cardHeight = CARD_HEIGHT;
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._rotationAxis = ROTATION_AXIS.clone();
    this.sceneLights = [];
    this._scene = null;
    this._clickCallbacks = [];
    // hover polish
    this._hoveredIndex = -1;
    this._hoverAmounts = [];
    // reduced motion (accessibility): instant settle, no hover ease
    this._mql = (typeof window !== 'undefined' && typeof window.matchMedia === 'function')
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
    this._reducedMotion = !!(this._mql && this._mql.matches);
    this._onReducedMotionChange = (event) => { this._reducedMotion = !!event.matches; };
    if (this._mql && typeof this._mql.addEventListener === 'function') {
      this._mql.addEventListener('change', this._onReducedMotionChange);
    } else if (this._mql && typeof this._mql.addListener === 'function') {
      this._mql.addListener(this._onReducedMotionChange); // legacy Safari
    }
  }

  addToScene(scene) {
    this._scene = scene;
    this._createCards();
    this._addLights();
    scene.add(this.group);
    for (const light of this.sceneLights) {
      scene.add(light);
    }
  }

  removeFromScene(scene) {
    scene.remove(this.group);
    for (const light of this.sceneLights) {
      scene.remove(light);
    }
    this._scene = null;
  }

  _addLights() {
    const ambient = new THREE.AmbientLight(0x6688cc, 0.6);
    this.sceneLights.push(ambient);

    const key = new THREE.DirectionalLight(0xffeeee, 1.2);
    key.position.set(3, 5, 5);
    this.sceneLights.push(key);

    const fill = new THREE.DirectionalLight(0x4488ff, 0.5);
    fill.position.set(-4, 2, -2);
    this.sceneLights.push(fill);

    const rim = new THREE.DirectionalLight(0x00adc8, 0.4);
    rim.position.set(0, -3, -4);
    this.sceneLights.push(rim);

    const top = new THREE.DirectionalLight(0x88ccff, 0.3);
    top.position.set(0, 6, 0);
    this.sceneLights.push(top);
  }

  _createCards() {
    const count = CARD_COUNT;
    const imageLoader = new THREE.ImageLoader();
    const angleStep = (2 * Math.PI) / count;

    const cw = this.cardWidth;
    const ch = this.cardHeight;

    const vertexShader = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;

    const fragmentShader = `
      uniform sampler2D uTexture;
      uniform vec2 uRepeat;
      uniform vec2 uOffset;
      uniform float uBorderRadius;   // rounded corners only; NO color-cycling border
      uniform float uDesaturate;
      uniform float uOpacity;        // front=1, peek adjacent=PEEK_OPACITY

      varying vec2 vUv;

      void main() {
        vec2 mappedUv = vUv * uRepeat + uOffset;

        vec2 halfSize = vec2(0.5);
        vec2 d = abs(vUv - halfSize) - (halfSize - uBorderRadius);
        float dist = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - uBorderRadius;

        if (dist > 0.0) discard;     // rounded corners; no border stroke

        vec4 col = texture2D(uTexture, clamp(mappedUv, 0.0, 1.0));
        float gray = dot(col.rgb, vec3(0.299, 0.587, 0.114));
        col.rgb = mix(col.rgb, vec3(gray), uDesaturate);
        gl_FragColor = vec4(col.rgb, col.a * uOpacity);
      }
    `;

    const r = this.radius;

    for (let i = 0; i < count; i++) {
      const angle = i * angleStep;

      const x = 0;
      const y = r * Math.sin(angle);
      const z = r * Math.cos(angle);

      const uniforms = {
        uTexture: { value: null },
        uRepeat: { value: new THREE.Vector2(1, 1) },
        uOffset: { value: new THREE.Vector2(0, 0) },
        uBorderRadius: { value: 0.06 },
        uDesaturate: { value: 0.0 },
        uOpacity: { value: 1.0 },
      };

      const material = new THREE.ShaderMaterial({
        uniforms,
        vertexShader,
        fragmentShader,
        side: THREE.DoubleSide,
        transparent: true,
      });

      const card = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), material);
      card.position.set(x, y, z);
      card.rotation.order = ROTATION_ORDER;
      card.rotation.x = -angle;
      card.userData = {
        index: i,
        baseAngle: angle,
        baseRadius: r,
        desaturateUniform: uniforms.uDesaturate,
        opacityUniform: uniforms.uOpacity,
        isFront: false,
        completed: false,
      };

      this.group.add(card);
      this.cards.push(card);
      this._hoverAmounts[i] = 0;

      // Artwork images from src/img (NOT src/img/OldImages).
      if (this.artworkUrls[i]) {
        const meta = this.artworks[i] || {};
        imageLoader.load(this.artworkUrls[i], (image) => {
          uniforms.uTexture.value = makeCardTexture(image, meta);
          uniforms.uRepeat.value.set(1, 1);
          uniforms.uOffset.value.set(0, 0);
        });
      }
    }
  }

  setRotation(degrees) {
    this.targetRotation = degrees;
  }

  resetRotation() {
    this.currentRotation = 0;
    this.targetRotation = 0;
    this._velocity = 0;
  }

  /** Degrees between adjacent cards (90° for 4 cards). */
  getCardStep() {
    const count = this.cards.length || CARD_COUNT;
    return 360 / count;
  }

  /**
   * Snap `targetRotation` to the nearest card so the reel always rests with a
   * card perfectly centered. Returns the snapped target (degrees).
   */
  snapToNearestCard() {
    const step = this.getCardStep();
    const snapped = Math.round(this.targetRotation / step) * step;
    this.targetRotation = snapped;
    return snapped;
  }

  /** True when current ≈ target (essentially settled). */
  isSettled(epsilon = SETTLE_EPSILON) {
    return Math.abs(this.targetRotation - this.currentRotation) < epsilon;
  }

  /** Index of the card currently closest to front-center. */
  getFrontCardIndex() {
    const count = this.cards.length;
    if (count === 0) return -1;
    const rotRad = THREE.MathUtils.degToRad(this.currentRotation);
    let frontIdx = 0;
    let bestFront = -Infinity;
    for (let i = 0; i < count; i++) {
      const frontness = Math.cos(this.cards[i].userData.baseAngle + rotRad);
      if (frontness > bestFront) { bestFront = frontness; frontIdx = i; }
    }
    return frontIdx;
  }

  update(delta, elapsed) {
    // Smooth damped rotation toward target. `delta` clamped; exponential
    // smoothing `1 - e^(-k·dt)` (≈ `k·delta` for small dt, frame-rate independent).
    const dt = Math.max(0, Math.min(Number.isFinite(delta) ? delta : 0, MAX_DELTA));

    if (this._reducedMotion) {
      // accessibility: no easing, settle instantly
      this.currentRotation = this.targetRotation;
    } else {
      const diff = this.targetRotation - this.currentRotation;
      const alpha = 1 - Math.exp(-ROTATION_DAMPING * dt);
      this.currentRotation += diff * alpha;
      // micro-settle: no endless asymptotic drift once essentially equal
      if (Math.abs(this.targetRotation - this.currentRotation) < SETTLE_EPSILON) {
        this.currentRotation = this.targetRotation;
      }
    }

    const rotRad = THREE.MathUtils.degToRad(this.currentRotation);

    // --- render front + peek adjacents; no full pile-up ---------------------
    // (large artwork + rolodex reel would otherwise pile cards on top; adjacent
    // are smaller/faded slivers). Rolodex vertical spin unchanged; scroll reveals next.
    const count = this.cards.length;
    let frontIdx = 0;
    let bestFront = -Infinity;
    for (let i = 0; i < count; i++) {
      const frontness = Math.cos(this.cards[i].userData.baseAngle + rotRad); // z toward viewer
      if (frontness > bestFront) { bestFront = frontness; frontIdx = i; }
    }

    for (let i = 0; i < count; i++) {
      const card = this.cards[i];
      const data = card.userData;

      const a = data.baseAngle + rotRad;

      // canonical angle mod 2π so nothing accumulates (no tiny drift over time)
      const aMod = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);

      card.position.x = 0;
      card.position.y = data.baseRadius * Math.sin(aMod);
      card.position.z = data.baseRadius * Math.cos(aMod);

      // --- peek: render front + previous + next -------------------------------
      // front-most card full-size; adjacent rendered smaller + faded + flat
      // (artwork face, not edge-on) so users see there's more to spin. No overlap.
      const isFront = (i === frontIdx);
      const isPeekPrev = (((frontIdx + count - 1) % count) === i);
      const isPeekNext = (((frontIdx + 1) % count) === i);
      const isPeek = isPeekPrev || isPeekNext;
      card.userData.isFront = isFront;
      card.visible = isFront || isPeek;

      // hover polish: ease hovered card up slightly (front-most only)
      const hoverTarget = (i === this._hoveredIndex && isFront) ? 1 : 0;
      let hoverAmount = this._hoverAmounts[i] || 0;
      if (this._reducedMotion) {
        hoverAmount = hoverTarget;
      } else {
        hoverAmount += (hoverTarget - hoverAmount) * (1 - Math.exp(-HOVER_EASING * dt));
        if (Math.abs(hoverTarget - hoverAmount) < HOVER_EPSILON) hoverAmount = hoverTarget;
      }
      this._hoverAmounts[i] = hoverAmount;

      card.rotation.order = ROTATION_ORDER;
      card.rotation.y = 0;
      card.rotation.z = 0;

      if (isFront) {
        card.scale.setScalar(1 + HOVER_SCALE * hoverAmount);
        // canonical orientation mod 2π (visually identical, no accumulation)
        card.rotation.x = -aMod;
        if (card.userData.opacityUniform) card.userData.opacityUniform.value = 1.0;
      } else if (isPeek) {
        card.scale.setScalar(PEEK_SCALE);
        // artwork face toward viewer (not edge-on); nudged outward; faded
        card.rotation.x = 0;
        card.position.y += (isPeekNext ? +1 : -1) * PEEK_NUDGE;
        if (card.userData.opacityUniform) card.userData.opacityUniform.value = PEEK_OPACITY;
      } else {
        card.scale.setScalar(1);
        card.rotation.x = -aMod;
        if (card.userData.opacityUniform) card.userData.opacityUniform.value = 1.0;
      }
    }
  }

  /** Read localStorage completion markers; apply uDesaturate to completed cards. */
  applyCompletionState() {
    for (const card of this.cards) {
      const idx = card.userData.index;
      const completed = isExperienciaComplete(idx);
      card.userData.completed = completed;
      if (card.userData.desaturateUniform) {
        card.userData.desaturateUniform.value = completed ? COMPLETED_DESATURATE : 0.0;
      }
    }
  }

  /** Raycast click detection for card selection. */
  onPointerDown(event, rect, camera) {
    this._pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this._raycaster.setFromCamera(this._pointer, camera);

    // raycast front card only (peek adjacents are visual cue, not click targets)
    const meshes = this.cards.filter(c => c.userData.isFront);
    const intersects = this._raycaster.intersectObjects(meshes);

    if (intersects.length > 0) {
      const hit = intersects[0].object;
      const index = hit.userData.index;
      for (const cb of this._clickCallbacks) {
        cb(index);
      }
    }
  }

  /** Hover raycast; returns hovered card index or -1. */
  onPointerMove(event, rect, camera) {
    this._pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._pointer, camera);
    // hover raycast front card only; peek adjacents don't trigger hover
    const meshes = this.cards.filter(c => c.userData.isFront);
    const intersects = this._raycaster.intersectObjects(meshes);
    const index = intersects.length > 0 ? intersects[0].object.userData.index : -1;
    this.setHovered(index);
    return index;
  }

  setHovered(index) {
    this._hoveredIndex = (index === null || index === undefined) ? -1 : index;
  }

  clearHover() {
    this._hoveredIndex = -1;
  }

  onClick(callback) {
    this._clickCallbacks.push(callback);
  }

  destroy() {
    for (const card of this.cards) {
      card.geometry.dispose();
      if (card.material.uniforms && card.material.uniforms.uTexture.value) {
        card.material.uniforms.uTexture.value.dispose();
      }
      card.material.dispose();
    }
    this.cards = [];
    this.sceneLights = [];
    this._clickCallbacks = [];
    this._scene = null;
    // release hover + reduced-motion listener
    if (this._mql && typeof this._mql.removeEventListener === 'function') {
      this._mql.removeEventListener('change', this._onReducedMotionChange);
    } else if (this._mql && typeof this._mql.removeListener === 'function') {
      this._mql.removeListener(this._onReducedMotionChange);
    }
    this._hoveredIndex = -1;
    this._hoverAmounts = [];
  }
}
