// "Experiencia Sensorial" version of the box screen: the lid comes off, the two small boxes
// rise out, then the mint one opens to be smelled (cotton and scent) and the blue one
// to be eaten (two red trays, small copies of the blue box).
//
// Positions are in the big box's model units (rim at y = 102.8, end panels to 115.4).
// Parts only move sideways once they are well above that, so nothing crosses a wall.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mulberry32 } from './behaviorAnalysis.js';
import { progress, plastic, paint, makeFader } from './cajaParts.js';

const OPEN_LABEL = 'Abre este compartimiento';
const FLOOR = 45.2; // top compartment floor
const MINI_RISE = 100;
const MINT_OPEN = new THREE.Vector3(-77, 190, 11);
const BLUE_OPEN = new THREE.Vector3(55, 150, -79);

// seconds
const LID_UP = [0.6, 2.0];
const LID_GONE = [1.8, 3.0];
const LOOK_IN = [1.8, 3.4];
const MINIS_UP = [3.6, 5.4];
const MINIS_APART = [5.4, 6.6]; // must not start before MINIS_UP ends
const SEE_MINT = [5.8, 7.0];
const MINT_LID = [6.9, 7.9];
const SCENT_FROM = 7.5;
const SEE_BLUE = [9.6, 10.8];
const BLUE_LID = [10.8, 11.7];
const TRAYS_UP = [11.7, 12.8];
const TRAYS_APART = [12.8, 13.4];
const TRAY_LIDS = [13.4, 14.4];
const SEE_BOTH = [15.2, 16.6];

/**
 * One small box, resting on y = 0 and centred on x/z, long side along x.
 * Closed size is 80 x 46.6 x 50 units before scaling.
 */
function makeMiniBox(base, cap, color) {
  const material = plastic(color);
  const body = paint(base.clone(), () => material);
  body.position.set(-128, 0, 169);

  const lidMesh = paint(cap.clone(), () => material);
  lidMesh.position.set(-128, 0, 102);
  const lid = new THREE.Group(); // flipped rim-down and turned to match the box
  lid.add(lidMesh);
  lid.rotation.set(Math.PI, Math.PI / 2, 0);
  lid.position.y = 46.6;

  const group = new THREE.Group();
  group.add(body, lid);

  const fade = makeFader(lid);
  const open = (amount, lift) => {
    lid.position.y = 46.6 + lift * progress(amount, [0, 0.75]);
    fade(progress(amount, [0.45, 1]));
  };
  return { group, open };
}

function addCotton(mini) {
  const rng = mulberry32(7);
  const material = plastic(0xffffff, { roughness: 1, emissive: 0x333333, flatShading: true });
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 26; i += 1) {
    const tuft = new THREE.Mesh(geometry, material);
    const radius = 7 + rng() * 6;
    tuft.scale.set(radius, radius * 1.2, radius);
    tuft.position.set((rng() - 0.5) * 50, 14 + rng() * 9, (rng() - 0.5) * 22);
    tuft.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    tuft.castShadow = true;
    mini.group.add(tuft);
  }
}

/** A red tray holding one kind of food. */
function makeTray(base, cap, food) {
  const tray = makeMiniBox(base, cap, 0xd8202a);
  tray.group.scale.set(0.75, 0.51, 0.96);
  tray.group.rotation.y = Math.PI / 2;
  const { size, color, roughness } = food;
  const block = new THREE.Mesh(new RoundedBoxGeometry(...size, 3, 5), plastic(color, { roughness }));
  block.position.y = 2 + size[1] / 2;
  block.receiveShadow = true;
  tray.group.add(block);
  return tray;
}

/** Soft puffs of scent that keep rising from `origin` while the screen is open. */
function makeScent(origin) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255,255,255,0.9)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  const map = new THREE.CanvasTexture(canvas);

  const group = new THREE.Group();
  group.position.copy(origin);
  const puffs = Array.from({ length: 18 }, () => {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xbdf5e8, transparent: true, depthWrite: false }));
    group.add(puff);
    return puff;
  });

  const update = (time) => {
    const strength = progress(time, [SCENT_FROM, SCENT_FROM + 1.2]);
    group.visible = strength > 0;
    puffs.forEach((puff, i) => {
      const age = (time * 0.28 + i / puffs.length) % 1;
      puff.position.set(
        Math.sin(age * 7 + i * 1.7) * 16 * (0.3 + age),
        6 + age * 85,
        Math.cos(age * 5 + i) * 9
      );
      puff.scale.setScalar(9 + age * 24);
      puff.material.opacity = Math.sin(age * Math.PI) * 0.4 * strength;
    });
  };
  return { group, update };
}

const mixView = (from, to, amount) =>
  Object.fromEntries(Object.keys(from).map((key) => [key, THREE.MathUtils.lerp(from[key], to[key], amount)]));

/**
 * @param {{ box: THREE.Group, lid: THREE.Object3D }} parts the assembled big box
 * @param {THREE.Object3D} base MiniBox model
 * @param {THREE.Object3D} cap  MiniBoxLid model
 */
export function animatePapilla({ box, lid }, base, cap) {
  const blue = makeMiniBox(base, cap, 0x1e88e5);
  blue.group.scale.set(1.4, 1.23, 1.4);

  // The mint box stands on its side in the compartment; `mint` turns about its centre
  // so it can lie flat before opening.
  const inner = makeMiniBox(base, cap, 0x6fdcc6);
  inner.group.scale.set(0.97, 0.47, 1.04);
  inner.group.rotation.x = Math.PI / 2;
  inner.group.position.z = -11;
  addCotton(inner);
  const mint = new THREE.Group();
  mint.add(inner.group);

  const caramel = makeTray(base, cap, { size: [72, 18, 42], color: 0x8a3b06, roughness: 0.08 });
  const dessert = makeTray(base, cap, { size: [68, 28, 40], color: 0xf4dc8e, roughness: 0.6 });
  const trays = [caramel, dessert];

  const scent = makeScent(MINT_OPEN);
  box.add(blue.group, mint, caramel.group, dessert.group, scent.group);

  const blueRest = new THREE.Vector3(-2, FLOOR, -48.3);
  const mintRest = new THREE.Vector3(-2, FLOOR + 26, -0.6);
  const blueUp = blueRest.clone().setY(FLOOR + MINI_RISE);
  const mintUp = mintRest.clone().setY(mintRest.y + MINI_RISE);

  const lidRest = lid.position.clone();
  const fadeLid = makeFader(lid);

  return {
    end: SEE_BOTH[1],
    ambient: true, // the scent keeps moving after the sequence is over
    labels: [
      { text: OPEN_LABEL, fixed: true, at: LID_UP[0], until: LID_GONE[1] },
      { text: 'Para oler', at: MINT_LID[1], anchor: new THREE.Vector3(MINT_OPEN.x, 150, MINT_OPEN.z) },
      { text: 'Para saborear', at: BLUE_LID[1], anchor: new THREE.Vector3(BLUE_OPEN.x, 128, BLUE_OPEN.z) }
    ],
    update(time) {
      const gone = progress(time, LID_GONE);
      lid.position.set(lidRest.x - 90 * gone, lidRest.y + 80 * progress(time, LID_UP), lidRest.z - 110 * gone);
      fadeLid(gone);

      const up = progress(time, MINIS_UP);
      const apart = progress(time, MINIS_APART);
      blue.group.position.lerpVectors(blueRest, blueUp, up).lerp(BLUE_OPEN, apart);
      mint.position.lerpVectors(mintRest, mintUp, up).lerp(MINT_OPEN, apart);
      mint.rotation.x = -(Math.PI / 2) * apart;

      inner.open(progress(time, MINT_LID), 110);
      scent.update(time);

      blue.open(progress(time, BLUE_LID), 90);
      const trayRise = progress(time, TRAYS_UP);
      const traySide = 25 + 12 * progress(time, TRAYS_APART);
      trays.forEach((tray, i) => {
        tray.group.position.copy(blue.group.position);
        tray.group.position.x += i === 0 ? -traySide : traySide;
        tray.group.position.y += 3 + 77 * trayRise;
        tray.open(progress(time, TRAY_LIDS), 80);
      });

      // camera: look into the box, then the mint box, the blue one, and both
      const look = progress(time, LOOK_IN);
      let view = {
        azimuth: THREE.MathUtils.lerp(20, 34, look),
        elevation: THREE.MathUtils.lerp(22, 40, look),
        radius: THREE.MathUtils.lerp(135, 182, up),
        targetX: 0,
        targetY: THREE.MathUtils.lerp(58, 96, up),
        targetZ: 0
      };
      view = mixView(view, { azimuth: 20, elevation: 40, radius: 84, targetX: -70, targetY: 196, targetZ: 47 }, progress(time, SEE_MINT));
      view = mixView(view, { azimuth: 30, elevation: 40, radius: 108, targetX: 62, targetY: 205, targetZ: -43 }, progress(time, SEE_BLUE));
      return mixView(view, { azimuth: 30, elevation: 32, radius: 180, targetX: -2, targetY: 142, targetZ: 0 }, progress(time, SEE_BOTH));
    }
  };
}
