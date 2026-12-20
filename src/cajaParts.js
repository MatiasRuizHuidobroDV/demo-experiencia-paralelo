// Small helpers shared by the 3D box screens.
import * as THREE from 'three';

const ease = (t) => t * t * (3 - 2 * t);

/** Eased 0..1 position of `time` inside the [from, to] window (seconds). */
export const progress = (time, [from, to]) => ease(THREE.MathUtils.clamp((time - from) / (to - from), 0, 1));

export function plastic(color, extra) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, side: THREE.DoubleSide, ...extra });
}

/** Applies materials by node name; a `null` material hides the mesh. */
export function paint(object, pickMaterial) {
  object.traverse((node) => {
    if (!node.isMesh) return;
    const material = pickMaterial(node.name);
    node.visible = material !== null;
    if (!material) return;
    node.material = material;
    node.castShadow = true;
    node.receiveShadow = true;
  });
  return object;
}

/**
 * Prepares an object to fade out. Its materials are cloned, so shared ones are not
 * affected. Returns `setFade(amount)`: 0 = solid, 1 = gone.
 */
export function makeFader(object) {
  const materials = [];
  object.traverse((node) => {
    if (!node.isMesh || !node.visible) return;
    node.material = node.material.clone();
    node.material.transparent = true;
    materials.push(node.material);
  });
  return (amount) => {
    materials.forEach((material) => { material.opacity = 1 - amount; });
    object.visible = amount < 1;
  };
}
