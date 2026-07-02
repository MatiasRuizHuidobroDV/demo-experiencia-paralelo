var AUDIO_KEY = 'experiencia_audio';
var audioEl = null;
var controlsEl = null;
var isPlaying = false;
var volume = 0.5;

export function initAudio(audioUrl, container) {
  if (audioEl) return audioEl;

  audioEl = document.createElement('audio');
  audioEl.src = audioUrl;
  audioEl.volume = volume;
  audioEl.preload = 'auto';
  document.body.appendChild(audioEl);

  controlsEl = document.createElement('div');
  controlsEl.id = 'audio-controls';
  controlsEl.innerHTML =
    '<button id="audioPlayBtn" class="audio-btn" title="Play / Pause">' +
      '<span id="audioPlayIcon">▶</span>' +
    '</button>' +
    '<input type="range" id="audioVolumeSlider" class="audio-slider" min="0" max="1" step="0.05" value="' + volume + '">' +
    '<span id="audioTimeDisplay" class="audio-time">0:00</span>';
  controlsEl.style.cssText = [
    'position: fixed',
    'bottom: 20px',
    'right: 20px',
    'z-index: 100',
    'display: flex',
    'align-items: center',
    'gap: 10px',
    'padding: 8px 14px',
    'background: rgba(10,10,13,0.75)',
    'border: 1px solid rgba(180,165,145,0.15)',
    'border-radius: 6px',
    'backdrop-filter: blur(6px)',
    'opacity: 0',
    'transition: opacity 0.4s ease',
    'pointer-events: none',
    'font-family: "Courier New", Courier, monospace',
  ].join(';');
  (container || document.body).appendChild(controlsEl);

  document.getElementById('audioPlayBtn').addEventListener('click', function (e) {
    e.stopPropagation();
    togglePlay();
  });
  document.getElementById('audioVolumeSlider').addEventListener('input', function () {
    volume = parseFloat(this.value);
    audioEl.volume = volume;
  });

  audioEl.addEventListener('timeupdate', function () {
    var t = audioEl.currentTime;
    var m = Math.floor(t / 60);
    var s = Math.floor(t % 60);
    document.getElementById('audioTimeDisplay').textContent = m + ':' + (s < 10 ? '0' : '') + s;
  });
  audioEl.addEventListener('play', function () {
    isPlaying = true;
    document.getElementById('audioPlayIcon').textContent = '❚❚';
  });
  audioEl.addEventListener('pause', function () {
    isPlaying = false;
    document.getElementById('audioPlayIcon').textContent = '▶';
  });
  audioEl.addEventListener('ended', function () {
    isPlaying = false;
    document.getElementById('audioPlayIcon').textContent = '▶';
  });

  return audioEl;
}

export function showAudio() {
  if (controlsEl) {
    controlsEl.style.opacity = '1';
    controlsEl.style.pointerEvents = 'auto';
  }
}

export function hideAudio() {
  if (controlsEl) {
    controlsEl.style.opacity = '0';
    controlsEl.style.pointerEvents = 'none';
  }
}

export function playAudio() {
  if (!audioEl) return;
  audioEl.play().catch(function () {});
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
  if (audioEl && typeof time === 'number' && isFinite(time)) {
    audioEl.currentTime = time;
  }
}

export function saveAudioState() {
  if (!audioEl) return;
  try {
    sessionStorage.setItem(AUDIO_KEY, JSON.stringify({
      time: audioEl.currentTime,
      wasPlaying: isPlaying,
      volume: volume,
    }));
  } catch (e) {}
}

export function loadAudioState() {
  try {
    var raw = sessionStorage.getItem(AUDIO_KEY);
    if (raw) {
      var state = JSON.parse(raw);
      sessionStorage.removeItem(AUDIO_KEY);
      return state;
    }
  } catch (e) {}
  return null;
}

export function clearAudioState() {
  try {
    sessionStorage.removeItem(AUDIO_KEY);
  } catch (e) {}
}
