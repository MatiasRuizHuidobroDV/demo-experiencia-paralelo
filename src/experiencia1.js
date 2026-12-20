// Experiencia 1 — "La calle entra en la casa": the 3D box reveal, then burbujas.html
// with the station's audio already playing.
import { initAudio, saveAudioState, loadAudioState, seekAudio } from './audioControl.js';
import { showCajaReveal } from './cajaReveal.js';

const AUDIO_URL = new URL('./audio/PROPUESTA DE AUDIO 1.mp3', import.meta.url).href;
const NEXT_PAGE = 'burbujas.html';

async function init() {
  const restored = loadAudioState();

  // Leaving the reveal is a click, which is what lets the audio start.
  await showCajaReveal();

  const audio = initAudio(AUDIO_URL);
  if (restored?.time) seekAudio(restored.time);
  try {
    await audio.play();
  } catch {
    // autoplay blocked; audio controls remain available on the next page
  }
  saveAudioState();
  // replace(): "back" from the bubbles returns to the menu, not to an empty page
  window.location.replace(NEXT_PAGE);
}

init();
