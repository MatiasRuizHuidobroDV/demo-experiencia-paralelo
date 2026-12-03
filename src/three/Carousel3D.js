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

// Damped rotation (`8 * delta`)
const ROTATION_DAMPING = 8;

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
  heightFrac: 0.30,  // panel height fraction of card height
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

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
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
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineHeight));
  return lines.length;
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

  // Title / author / date (overlaid inside glass)
  const tx = px + pad;
  const innerW = panelW - pad * 2;
  const titleSize = Math.round(H * 0.052);
  const authorSize = Math.round(H * 0.034);
  const dateSize = Math.round(H * 0.030);

  ctx.textBaseline = 'top';

  ctx.fillStyle = 'rgba(255,255,255,0.98)';
  ctx.font = '700 ' + titleSize + 'px ' + GLASS_FONT;
  const titleLines = wrapText(ctx, meta.title || '', tx, py + Math.round(H * 0.045), innerW, Math.round(titleSize * 1.18), 2);

  // bottom row: author (left) + date (right)
  const bottomY = py + panelH - Math.round(H * 0.052);
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '500 ' + authorSize + 'px ' + GLASS_FONT;
  ctx.textAlign = 'left';
  ctx.fillText(String(meta.author || ''), tx, bottomY, innerW * 0.66);

  ctx.fillStyle = 'rgba(255,255,255,0.66)';
  ctx.font = '500 ' + dateSize + 'px ' + GLASS_FONT;
  ctx.textAlign = 'right';
  ctx.fillText(String(meta.year || meta.date || ''), tx + innerW, bottomY, innerW * 0.3);
  ctx.textAlign = 'left';

  void titleLines;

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
        gl_FragColor = col;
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
      };

      const material = new THREE.ShaderMaterial({
        uniforms,
        vertexShader,
        fragmentShader,
        side: THREE.DoubleSide,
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
        completed: false,
      };

      this.group.add(card);
      this.cards.push(card);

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

  update(delta, elapsed) {
    const diff = this.targetRotation - this.currentRotation;
    this.currentRotation += diff * Math.min(1, ROTATION_DAMPING * delta);

    const rotRad = THREE.MathUtils.degToRad(this.currentRotation);

    // --- no overlap: render only the FRONT-MOST card at a time --------------
    // (large artwork + rolodex reel would otherwise pile cards on top of each
    // other). Rolodex vertical spin is unchanged; scroll reveals the next card.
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

      card.position.x = 0;
      card.position.y = data.baseRadius * Math.sin(a);
      card.position.z = data.baseRadius * Math.cos(a);

      // only the front-most card is visible -> no images overlapping
      card.visible = (i === frontIdx);

      card.rotation.order = ROTATION_ORDER;
      card.rotation.x = -a;
      card.rotation.y = 0;
      card.rotation.z = 0;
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

    const meshes = this.cards.filter(c => c.visible);
    const intersects = this._raycaster.intersectObjects(meshes);

    if (intersects.length > 0) {
      const hit = intersects[0].object;
      const index = hit.userData.index;
      for (const cb of this._clickCallbacks) {
        cb(index);
      }
    }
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
  }
}
