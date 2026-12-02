// Persistent <audio> + controls for the noir stations.
// State is persisted in sessionStorage under `experiencia_audio`.
const AUDIO_KEY = 'experiencia_audio';
const CONTROLS_ID = 'audio-controls';
const PLAY_BUTTON_ID = 'audioPlayBtn';
const VOLUME_SLIDER_ID = 'audioVolumeSlider';
const TIME_DISPLAY_ID = 'audioTimeDisplay';
const PLAY_ICON_ID = 'audioPlayIcon';

const ICON_PLAY = '▶';
const ICON_PAUSE = '❚❚';

let audioEl = null;
let controlsEl = null;
let isPlaying = false;
let volume = 0.5;

function buildControls() {
  const controls = document.createElement('div');
  controls.id = CONTROLS_ID;
  controls.className = 'audio-controls';

  const playButton = document.createElement('button');
  playButton.id = PLAY_BUTTON_ID;
  playButton.type = 'button';
  playButton.className = 'audio-btn';
  playButton.title = 'Play / Pause';

  const playIcon = document.createElement('span');
  playIcon.id = PLAY_ICON_ID;
  playIcon.textContent = ICON_PLAY;
  playButton.appendChild(playIcon);

  const volumeSlider = document.createElement('input');
  volumeSlider.id = VOLUME_SLIDER_ID;
  volumeSlider.className = 'audio-slider';
  volumeSlider.type = 'range';
  volumeSlider.min = '0';
  volumeSlider.max = '1';
  volumeSlider.step = '0.05';
  volumeSlider.value = String(volume);

  const timeDisplay = document.createElement('span');
  timeDisplay.id = TIME_DISPLAY_ID;
  timeDisplay.className = 'audio-time';
  timeDisplay.textContent = '0:00';

  controls.append(playButton, volumeSlider, timeDisplay);
  return controls;
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function setPlayIcon(playing) {
  const icon = document.getElementById(PLAY_ICON_ID);
  if (icon) icon.textContent = playing ? ICON_PAUSE : ICON_PLAY;
}

export function initAudio(audioUrl, container) {
  if (audioEl) return audioEl;

  audioEl = document.createElement('audio');
  audioEl.src = audioUrl;
  audioEl.volume = volume;
  audioEl.preload = 'auto';
  document.body.appendChild(audioEl);

  controlsEl = buildControls();
  (container || document.body).appendChild(controlsEl);

  document.getElementById(PLAY_BUTTON_ID).addEventListener('click', (event) => {
    event.stopPropagation();
    togglePlay();
  });

  document.getElementById(VOLUME_SLIDER_ID).addEventListener('input', (event) => {
    volume = Number.parseFloat(event.target.value);
    audioEl.volume = volume;
  });

  audioEl.addEventListener('timeupdate', () => {
    const display = document.getElementById(TIME_DISPLAY_ID);
    if (display) display.textContent = formatTime(audioEl.currentTime);
  });

  audioEl.addEventListener('play', () => { isPlaying = true; setPlayIcon(true); });
  audioEl.addEventListener('pause', () => { isPlaying = false; setPlayIcon(false); });
  audioEl.addEventListener('ended', () => { isPlaying = false; setPlayIcon(false); });

  return audioEl;
}

export function showAudio() {
  if (controlsEl) controlsEl.classList.add('is-shown');
}

export function hideAudio() {
  if (controlsEl) controlsEl.classList.remove('is-shown');
}

export function playAudio() {
  if (!audioEl) return;
  audioEl.play().catch(() => {});
}

export function pauseAudio() {
  if (!audioEl) return;
  audioEl.pause();
}

function togglePlay() {
  if (isPlaying) {
    pauseAudio();
  } else {
    playAudio();
  }
}

export function seekAudio(time) {
  if (audioEl && typeof time === 'number' && Number.isFinite(time)) {
    audioEl.currentTime = time;
  }
}

export function saveAudioState() {
  if (!audioEl) return;
  try {
    sessionStorage.setItem(AUDIO_KEY, JSON.stringify({
      time: audioEl.currentTime,
      wasPlaying: isPlaying,
      volume,
    }));
  } catch {
    /* noop */
  }
}

export function loadAudioState() {
  try {
    const raw = sessionStorage.getItem(AUDIO_KEY);
    if (raw) {
      const state = JSON.parse(raw);
      sessionStorage.removeItem(AUDIO_KEY);
      return state;
    }
  } catch {
    /* noop */
  }
  return null;
}

export function clearAudioState() {
  try {
    sessionStorage.removeItem(AUDIO_KEY);
  } catch {
    /* noop */
  }
}
