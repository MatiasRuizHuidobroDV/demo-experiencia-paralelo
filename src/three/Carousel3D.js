import * as THREE from 'three';
import { isExperienciaComplete, isExperienciaLocked } from '../transmediaStorage.js';

// Cards, display order and artwork come from the registry (src/experiences.js): one card
// per experience, in registry order (top to bottom when scrolling down). Each card's
// `userData.index` is its storage slot, which clicks, completion and routing use.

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

// Painting darkening so the white title pill reads on top (T6: "painting darkened").
const CARD_DIM = 0.78;

// Completed cards: fully greyscale (T6: "completed paintings stay greyscale").
const COMPLETED_DESATURATE = 1.0;

// Locked cards (finale, before the others are done): greyscale and much darker.
const LOCKED_DIM = 0.3;

// --- Layout, measured from figma/CarouselScreen.png at 1920x1080 -----------------
// The camera is a perspective camera at z = 12 with a 55° vertical FOV. Cards sit at
// z = 0, so the visible height on the card plane is VISIBLE_HEIGHT world units and
// everything scales with the window height (the same proportions at 1366x768).
const CAMERA_FOV = 55;
const CAMERA_Z = 12;
const VISIBLE_HEIGHT = 2 * CAMERA_Z * Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV / 2));
const PX_TO_WORLD = VISIBLE_HEIGHT / 1080;

// Immersive curve: the reel is the inside of a drum with a horizontal axis, seen from within.
// The focused card's middle is the farthest point; everything above and below curves toward the
// viewer, so it widens continuously across all cards. World units; smaller = stronger curve.
const DRUM_RADIUS = 15;
const CARD_SEGMENTS = 48;   // vertical subdivisions so the curve is smooth

// Flat (unrolled) sizes: on the drum the front card projects to Figma's 717 px height, 967 px
// wide at its waist and ~1010 px at its top and bottom edges.
const CARD_WIDTH = 968 * PX_TO_WORLD;
const CARD_HEIGHT = 686 * PX_TO_WORLD;
const FRONT_CENTER_Y = 60.5 * PX_TO_WORLD; // front card centre sits 60.5 px above screen middle (y ≈ 479.5)
const CARD_SPACING = 756 * PX_TO_WORLD;    // card height 686 + gap 70; neighbour top at y ≈ 909

// Only the front card and its neighbours are shown (the opposite card is hidden).
const VISIBLE_DISTANCE = 1.6;   // in card steps

const MAX_TEXTURE_PX = 1600;    // cap raster for perf

function makeCardTexture(image) {
  const imgW = image.naturalWidth || image.width || 1030;
  const imgH = image.naturalHeight || image.height || 718;
  const scale = Math.min(1, MAX_TEXTURE_PX / Math.max(imgW, imgH));
  const W = Math.max(1, Math.round(imgW * scale));
  const H = Math.max(1, Math.round(imgH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0, W, H);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Positive modulo: result is always in [0, n). */
function mod(x, n) {
  return ((x % n) + n) % n;
}

export class Carousel3D {
  /** @param {ReadonlyArray<import('../experiences.js').Experience>} experiences in display order */
  constructor(experiences = []) {
    this.experiences = experiences;
    this.group = new THREE.Group();
    this.cards = [];
    this.currentRotation = 0;
    this.targetRotation = 0;
    this._velocity = 0;
    this.cardWidth = CARD_WIDTH;
    this.cardHeight = CARD_HEIGHT;
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this.sceneLights = [];
    this._scene = null;
    this._clickCallbacks = [];
    this._overlayListeners = [];
    this._overlayState = null;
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
    const count = this.experiences.length;
    const imageLoader = new THREE.ImageLoader();

    const cw = this.cardWidth;
    const ch = this.cardHeight;

    const vertexShader = `
      uniform float uRadius;         // drum radius (DRUM_RADIUS)
      uniform float uCenterY;        // height of the drum axis (the focused card's middle)
      varying vec2 vUv;
      void main() {
        vUv = uv;
        // One drum shared by every card: each vertex is rolled onto it in world space. Height
        // along the flat reel becomes arc length, so the curve runs on from card to card.
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float angle = (wp.y - uCenterY) / uRadius;
        float r = uRadius - wp.z;
        vec3 p = vec3(wp.x, uCenterY + r * sin(angle), uRadius - r * cos(angle));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
    `;

    const fragmentShader = `
      uniform sampler2D uTexture;
      uniform vec2 uRepeat;
      uniform vec2 uOffset;
      uniform float uBorderRadius;   // small rounded corners; no border stroke
      uniform float uDesaturate;
      uniform float uDim;            // painting darkening (CARD_DIM)
      uniform float uOpacity;

      varying vec2 vUv;

      void main() {
        vec2 mappedUv = vUv * uRepeat + uOffset;

        vec2 halfSize = vec2(0.5);
        vec2 d = abs(vUv - halfSize) - (halfSize - uBorderRadius);
        float dist = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - uBorderRadius;

        if (dist > 0.0) discard;     // rounded corners; no border stroke

        vec4 col = texture2D(uTexture, clamp(mappedUv, 0.0, 1.0));
        float gray = dot(col.rgb, vec3(0.299, 0.587, 0.114));
        col.rgb = mix(col.rgb, vec3(gray), uDesaturate) * uDim;
        gl_FragColor = vec4(col.rgb, col.a * uOpacity);
      }
    `;

    for (let i = 0; i < count; i++) {
      const experience = this.experiences[i];
      const uniforms = {
        uTexture: { value: null },
        uRepeat: { value: new THREE.Vector2(1, 1) },
        uOffset: { value: new THREE.Vector2(0, 0) },
        uBorderRadius: { value: 0.02 },
        uDesaturate: { value: 0.0 },
        uDim: { value: CARD_DIM },
        uOpacity: { value: 1.0 },
        uRadius: { value: DRUM_RADIUS },
        uCenterY: { value: FRONT_CENTER_Y },
      };

      const material = new THREE.ShaderMaterial({
        uniforms,
        vertexShader,
        fragmentShader,
        side: THREE.DoubleSide,
        transparent: true,
      });

      const card = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch, 1, CARD_SEGMENTS), material);
      card.frustumCulled = false; // culling uses the flat bounds, not the curved ones
      card.position.set(0, 0, 0);
      card.userData = {
        index: experience.slot,         // storage slot (clicks, completion and storage use this)
        displayPos: i,                  // position in the reel (registry order)
        desaturateUniform: uniforms.uDesaturate,
        dimUniform: uniforms.uDim,
        opacityUniform: uniforms.uOpacity,
        isFront: false,
        completed: false,
        locked: false,
      };

      this.group.add(card);
      this.cards.push(card);
      this._hoverAmounts[i] = 0;

      // Artwork images from src/img (NOT src/img/OldImages).
      if (experience.image) {
        imageLoader.load(experience.image, (image) => {
          uniforms.uTexture.value = makeCardTexture(image);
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
    const count = this.cards.length || this.experiences.length;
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

  /** Artwork slot (original index) of the card currently in front. */
  getFrontCardIndex() {
    const count = this.cards.length;
    if (count === 0) return -1;
    const t = this.currentRotation / this.getCardStep();
    return this.experiences[mod(Math.round(t), count)].slot;
  }

  /**
   * Listen for front-card changes and motion. `fn({ slot, moving })` fires when either
   * changes. Used by MenuCarousel for the title pill and the open button (HTML overlay).
   */
  addOverlayListener(fn) {
    this._overlayListeners.push(fn);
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

    // Position of the reel in card steps. 0 = the first experience (registry order) is in front.
    const count = this.cards.length;
    const t = this.currentRotation / this.getCardStep();
    const frontPos = mod(Math.round(t), count);
    const frontSlot = this.experiences[frontPos].slot;

    for (let i = 0; i < count; i++) {
      const card = this.cards[i];
      const data = card.userData;

      // Signed distance from the front, in card steps, wrapped to [-count/2, count/2).
      // Positive = below the front card (scrolling down brings it up).
      const d = mod(data.displayPos - t + count / 2, count) - count / 2;

      const isFront = data.index === frontSlot;
      const visible = Math.abs(d) < VISIBLE_DISTANCE;
      card.visible = visible;
      data.isFront = isFront;

      // Vertical strip: neighbours sit one card-spacing above/below the front card, so
      // neighbours are full size and their top/bottom edges peek into the screen.
      card.position.set(0, FRONT_CENTER_Y - d * CARD_SPACING, isFront ? 0.05 : 0);
      card.rotation.set(0, 0, 0);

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

      card.scale.setScalar(isFront ? 1 + HOVER_SCALE * hoverAmount : 1);
      if (data.opacityUniform) data.opacityUniform.value = 1.0;
    }

    const moving = !this.isSettled();
    const state = this._overlayState;
    if (!state || state.slot !== frontSlot || state.moving !== moving) {
      this._overlayState = { slot: frontSlot, moving };
      for (const fn of this._overlayListeners) fn({ slot: frontSlot, moving });
    }
  }

  /** Read localStorage completion markers; style completed and locked cards. */
  applyCompletionState() {
    for (const card of this.cards) {
      const idx = card.userData.index;
      const completed = isExperienciaComplete(idx);
      const locked = isExperienciaLocked(idx);
      card.userData.completed = completed;
      card.userData.locked = locked;
      if (card.userData.desaturateUniform) {
        card.userData.desaturateUniform.value = completed || locked ? COMPLETED_DESATURATE : 0.0;
      }
      if (card.userData.dimUniform) {
        card.userData.dimUniform.value = locked ? LOCKED_DIM : CARD_DIM;
      }
    }
  }

  /** Raycast click detection for card selection. */
  onPointerDown(event, rect, camera) {
    this._pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this._raycaster.setFromCamera(this._pointer, camera);

    // raycast front card only (neighbours are visual cue, not click targets)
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
    // hover raycast front card only; neighbours and locked cards don't trigger hover
    const meshes = this.cards.filter(c => c.userData.isFront && !c.userData.locked);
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
    this._overlayListeners = [];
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
