// Experiencia 1 — "La calle entra en la casa": the 3D box reveal, then burbujas.html.
import { showCajaReveal } from './cajaReveal.js';
import { resumeBackgroundMusic } from './backgroundMusic.js';

resumeBackgroundMusic();

const NEXT_PAGE = 'burbujas.html';

async function init() {
  await showCajaReveal();
  // replace(): "back" from the bubbles returns to the menu, not to an empty page
  window.location.replace(NEXT_PAGE);
}

init();
