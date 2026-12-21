// Experiencia 1 — "La calle entra en la casa": the 3D box reveal, then the bubbles view.
import { showCajaReveal } from './cajaReveal.js';
import { goTo } from './router.js';

export function mount() {
  let active = true;
  showCajaReveal().then(() => {
    if (active) goTo('burbujas');
  });
  return () => { active = false; };
}
