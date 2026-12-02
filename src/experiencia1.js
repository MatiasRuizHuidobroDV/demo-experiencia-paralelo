// Experiencia 1 — "La calle entra en la casa": noir video + persistent audio.
// Preserves audio state across the transition to burbujas.html.
import {
  initAudio,
  showAudio,
  playAudio,
  saveAudioState,
  loadAudioState,
  seekAudio
} from './audioControl.js';

const AUDIO_URL = new URL('./audio/PROPUESTA DE AUDIO 1.mp3', import.meta.url).href;
const VIDEO_URL = new URL('./video/Experiencia1.mp4', import.meta.url).href;
const NEXT_PAGE = 'burbujas.html';

function restoreAudioState() {
  const restoredState = loadAudioState();
  if (!restoredState) return;

  initAudio(AUDIO_URL);

  const volumeSlider = document.getElementById('audioVolumeSlider');
  if (volumeSlider && restoredState.volume !== undefined) {
    volumeSlider.value = restoredState.volume;
  }

  seekAudio(restoredState.time || 0);
  showAudio();

  if (restoredState.wasPlaying) {
    playAudio();
  }
}

function setupBackgroundVideo() {
  const video = document.getElementById('bgVideo');
  if (!video) return;

  video.src = VIDEO_URL;
  // try with sound first, fall back to muted autoplay
  video.play().catch(() => {
    video.muted = true;
    video.play().catch(() => {});
  });
}

function setupStartButton() {
  const startButton = document.getElementById('startExperienciaBtn');
  if (!startButton) return;

  startButton.addEventListener('click', async () => {
    const audio = initAudio(AUDIO_URL);
    showAudio();
    try {
      await audio.play();
    } catch {
      // autoplay blocked; audio controls remain available
    }
    saveAudioState();
    window.location.href = NEXT_PAGE;
  });
}

function setupCursorGlow() {
  const cursorGlow = document.getElementById('cursorGlow');
  if (!cursorGlow) return;

  document.addEventListener('mousemove', (event) => {
    cursorGlow.style.left = `${event.clientX}px`;
    cursorGlow.style.top = `${event.clientY}px`;
  });
  document.addEventListener('mouseleave', () => { cursorGlow.style.opacity = '0'; });
  document.addEventListener('mouseenter', () => { cursorGlow.style.opacity = '1'; });
}

function init() {
  restoreAudioState();
  setupBackgroundVideo();
  setupStartButton();
  setupCursorGlow();
}

init();
