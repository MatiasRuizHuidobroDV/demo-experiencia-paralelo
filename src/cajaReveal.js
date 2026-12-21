// Full-screen 3D intro shown before a station: the Paralelo box turns, the lid comes
// off, then one side panel slides up its rails and uncovers a drawer. The lid has to
// go first: it covers the top of the dovetail slots.
//   right end: blue drawer, stays closed ("La calle entra en la casa")
//   left end:  red drawer, slides open  ("Cisnes reflejando elefantes")
//   top:       lid only, the small boxes rise out and open ("Papilla Estelar", cajaPapilla.js)
//
// The GLB files are not exported in assembled position, so the placement constants
// below were measured from the meshes (units = the models' own units):
//   body (box.001): x -106..91.4, y 0..102.8, z -98.1..25.2
//   side rails fit the end slots; drawer cavity floor y = 8.2
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { progress, plastic, paint } from './cajaParts.js';
import { animatePapilla } from './cajaPapilla.js';
import './styles/caja.css';

const MODELS = {
  body: new URL('./caja paralelo/CajaParaleloMorseXL.glb', import.meta.url).href,
  lid: new URL('./caja paralelo/TapaCajaParaleloXL.glb', import.meta.url).href,
  side: new URL('./caja paralelo/SideCajaParaleloXL.glb', import.meta.url).href,
  drawer: new URL('./caja paralelo/Cajon.glb', import.meta.url).href,
  miniBox: new URL('./caja paralelo/MiniBox.glb', import.meta.url).href,
  miniLid: new URL('./caja paralelo/MiniBoxLid.glb', import.meta.url).href
};

const CENTER = { x: -7.3, z: -36.45 };
const BODY_MESHES = /^(box001|Cylinder\d*)$/; // the rest are leftovers, not part of the box
const LOGO_COLORS = { Curve010: 0xd8202a, Curve011: 0x1e88e5, Curve012: 0xd8202a, Curve013: 0x1e88e5 };
const STRAY_LID_MESHES = /^Curve(00\d)?$/; // microscopic SVG leftovers
const LIFT = 135;
// The lid goes straight up, then towards the opposite end, clear of the rising rails.
const LID_LIFT = 80;
const LID_SHIFT = 55;

// `dir` is the end being opened along x; `slide` is how far its drawer comes out.
const VARIANTS = {
  right: { dir: 1, slide: 0, duration: 0, label: 'muestra un cajón azul' },
  left: { dir: -1, slide: 65, duration: 1.4, label: 'muestra un cajón rojo' },
  top: { dir: 1, label: 'muestra dos cajas pequeñas: una para oler y otra para saborear' }
};

// seconds
const TURN = [0.6, 2.4];
const LID_UP = [2.6, 3.8];
const LID_AWAY = [3.5, 4.5];
const RISE = [4.6, 6.6];

const OPEN_LABEL = 'Abre este compartimiento';

async function buildBox(withMiniBoxes) {
  const loader = new GLTFLoader();
  const urls = [MODELS.body, MODELS.lid, MODELS.side, MODELS.drawer];
  if (withMiniBoxes) urls.push(MODELS.miniBox, MODELS.miniLid);
  const [body, lid, side, drawer, miniBase, miniCap] = await Promise.all(
    urls.map(async (url) => (await loader.loadAsync(url)).scene)
  );

  const white = plastic(0xe9e9ec);
  const metal = plastic(0xb9bcc2, { metalness: 0.7, roughness: 0.35 });

  paint(body, (name) => {
    if (!BODY_MESHES.test(name)) return null;
    return name.startsWith('Cylinder') ? metal : white;
  });

  paint(lid, (name) => {
    if (STRAY_LID_MESHES.test(name)) return null;
    return LOGO_COLORS[name] ? plastic(LOGO_COLORS[name]) : white;
  });
  lid.rotation.x = Math.PI; // the logo faces down in the file
  lid.position.set(-5.6, 112.1, -34.2);

  paint(side, () => white);
  side.rotation.z = Math.PI / 2;
  side.position.set(103.7, -66.6, 73.4);

  paint(drawer, () => null);
  const makeDrawer = (color) => {
    const copy = paint(drawer.clone(), () => plastic(color));
    copy.rotation.y = Math.PI; // finger hole faces outwards
    copy.position.set(-52.9, 8.2, 107.8);
    return copy;
  };

  // Right end as authored; the left end is the same pair turned half a circle, so
  // inside that group +x also points outwards and y up.
  const right = { side, drawer: makeDrawer(0x1e88e5) };
  const left = { side: side.clone(), drawer: makeDrawer(0xd8202a) };
  const leftEnd = new THREE.Group();
  leftEnd.add(left.side, left.drawer);
  leftEnd.rotation.y = Math.PI;
  leftEnd.position.set(2 * CENTER.x, 0, 2 * CENTER.z);

  const box = new THREE.Group();
  box.add(body, lid, right.side, right.drawer, leftEnd);
  box.position.set(-CENTER.x, 0, -CENTER.z);

  return { box, lid, ends: { right, left }, miniBase, miniCap };
}

function addLights(scene, dir) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x1b2030, 1.1));

  const key = new THREE.DirectionalLight(0xffffff, 1.7);
  key.position.set(160 * dir, 320, 220);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -260, right: 260, top: 320, bottom: -200, near: 1, far: 900 });
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.6;

  const rim = new THREE.DirectionalLight(0x9fd8ff, 0.7);
  rim.position.set(-220 * dir, 120, -200);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.ShadowMaterial({ opacity: 0.35 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;

  scene.add(key, rim, floor);
}

/** Lid off, then one side panel up (and its drawer out, when the variant slides it). */
function animateEnd({ lid, ends }, side) {
  const { dir, slide, duration } = VARIANTS[side];
  const { side: panel, drawer } = ends[side];
  const slideOut = [RISE[1], RISE[1] + duration];
  const lidRest = lid.position.clone();
  const panelRestY = panel.position.y;
  const drawerRestX = drawer.position.x;

  return {
    end: slideOut[1],
    // Follows the panel as it rises, and goes once it has stopped.
    labels: [{ text: OPEN_LABEL, anchor: panel, offset: new THREE.Vector3(0, 60, 0), at: RISE[0], until: RISE[1] }],
    update(time) {
      const lidUp = progress(time, LID_UP);
      const rise = progress(time, RISE);
      const out = duration ? progress(time, slideOut) : 0;
      lid.position.y = lidRest.y + LID_LIFT * lidUp;
      lid.position.x = lidRest.x - dir * LID_SHIFT * progress(time, LID_AWAY);
      panel.position.y = panelRestY + LIFT * rise;
      drawer.position.x = drawerRestX + slide * out;

      // Turn towards the opening end, then back off as the parts move.
      const open = Math.max(0.75 * lidUp, rise);
      return {
        azimuth: dir * THREE.MathUtils.lerp(20, 58, progress(time, TURN)),
        elevation: 22,
        radius: THREE.MathUtils.lerp(135, 195, open) + 0.25 * slide * out,
        targetX: dir * 0.4 * slide * out,
        targetY: THREE.MathUtils.lerp(58, 98, open)
      };
    }
  };
}

function createOverlay(label, notice) {
  const overlay = document.createElement('div');
  overlay.className = 'caja-reveal';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', `La caja Paralelo se abre y ${label}`);
  overlay.innerHTML = `
    <p class="caja-reveal-status">Cargando…</p>
    <button type="button" class="caja-reveal-btn">Continuar</button>
  `;
  if (notice?.length) {
    const panel = document.createElement('div');
    panel.className = 'caja-reveal-notice';
    for (const text of notice) {
      const paragraph = document.createElement('p');
      paragraph.textContent = text;
      panel.append(paragraph);
    }
    overlay.append(panel);
  }
  return overlay;
}

/**
 * Shows the reveal screen. Resolves when the visitor leaves it, or right away if
 * WebGL or the models are unavailable so the experience is never blocked.
 * @param {{ side?: 'right' | 'left' | 'top', notice?: string[] }} [options] which part of the
 *   box opens, and optional instruction paragraphs shown on the reveal screen
 * @returns {Promise<void>}
 */
export function showCajaReveal({ side = 'right', notice } = {}) {
  const { dir, label } = VARIANTS[side];
  const overlay = createOverlay(label, notice);
  const button = overlay.querySelector('button');
  const status = overlay.querySelector('.caja-reveal-status');
  document.body.append(overlay);
  button.focus();

  let renderer;
  let frame = 0;
  let closed = false;
  let onResize = null;

  return new Promise((resolve) => {
    const close = () => {
      if (closed) return;
      closed = true;
      cancelAnimationFrame(frame);
      if (onResize) window.removeEventListener('resize', onResize);
      renderer?.dispose();
      renderer?.forceContextLoss();
      overlay.remove();
      resolve();
    };
    button.addEventListener('click', close);

    const start = async () => {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      const parts = await buildBox(side === 'top');
      if (closed) return;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(30, 1, 1, 3000);
      addLights(scene, dir);
      scene.add(parts.box);
      overlay.prepend(renderer.domElement);
      status.remove();

      const sequence = side === 'top'
        ? animatePapilla(parts, parts.miniBase, parts.miniCap)
        : animateEnd(parts, side);
      const { end, ambient = false, labels = [] } = sequence;
      const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let elapsed = reducedMotion ? end : 0;

      // An anchor is a box-local point, or a 3D object that moves (its world position is used).
      const tags = labels.map(({ text, anchor, offset, at, until = Infinity }) => {
        const element = document.createElement('p');
        element.className = 'caja-reveal-label';
        element.textContent = text;
        overlay.append(element);
        return { element, anchor, offset, at, until };
      });
      const point = new THREE.Vector3();

      const draw = () => {
        const view = sequence.update(elapsed);
        const azimuth = THREE.MathUtils.degToRad(view.azimuth);
        const elevation = THREE.MathUtils.degToRad(view.elevation);
        const halfV = THREE.MathUtils.degToRad(camera.fov / 2);
        const halfH = Math.atan(Math.tan(halfV) * camera.aspect);
        const distance = view.radius / Math.sin(Math.min(halfV, halfH));
        const { targetX, targetY, targetZ = 0 } = view;

        camera.position.set(
          targetX + Math.sin(azimuth) * Math.cos(elevation) * distance,
          targetY + Math.sin(elevation) * distance,
          targetZ + Math.cos(azimuth) * Math.cos(elevation) * distance
        );
        camera.lookAt(targetX, targetY, targetZ);
        renderer.render(scene, camera);
        tags.forEach(({ element, anchor, offset, at, until }) => {
          if (anchor.isObject3D) anchor.getWorldPosition(point);
          else point.copy(anchor).add(parts.box.position);
          if (offset) point.add(offset);
          point.project(camera);
          element.style.left = `${(point.x + 1) * 50}%`;
          element.style.top = `${(1 - point.y) * 50}%`;
          element.classList.toggle('is-shown', elapsed >= at && elapsed < until);
        });
      };

      onResize = () => {
        renderer.setSize(window.innerWidth, window.innerHeight);
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        draw();
      };
      window.addEventListener('resize', onResize);
      onResize();

      let previous = null;
      const tick = (now) => {
        if (previous !== null) elapsed += Math.min((now - previous) / 1000, 0.05);
        previous = now;
        draw();
        if (elapsed < end || (ambient && !reducedMotion)) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };

    start().catch((error) => {
      console.error('No se pudo mostrar la caja 3D:', error);
      close();
    });
  });
}
