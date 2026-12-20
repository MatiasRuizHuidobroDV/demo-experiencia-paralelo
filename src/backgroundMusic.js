// ---------------------------------------------------------------------------
// Background music — "lanterns_after_dark.mp3", looped across every page of
// the experience once the password screen has been passed.
//
// Each page is its own document, so the track's playback state is kept in
// sessionStorage (per browser tab) and every page calls
// resumeBackgroundMusic() on load to continue from the saved position.
//
// Browsers may block autoplay until the visitor interacts with the page; in
// that case playback is retried on the first pointer/key/touch.
// ---------------------------------------------------------------------------

const MUSIC_URL = new URL('./sound/lanterns_after_dark.mp3', import.meta.url).href;
const MUSIC_VOLUME = 0.5;
const STATE_KEY = 'backgroundMusicState';

let music = null;
let wantPlay = false;
let metadataLoaded = false;
let gestureArmed = false;

// --------------------------------------------------------------------------
// persisted state: { playing: boolean, time: number }
// --------------------------------------------------------------------------
function readState() {
  try {
    const raw = sessionStorage.getItem(STATE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function writeState(state) {
  try { sessionStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch { /* storage disabled */ }
}

function saveProgress() {
  if (!music || !metadataLoaded || music.seeking) return;
  writeState({ playing: wantPlay, time: music.currentTime || 0 });
}

// --------------------------------------------------------------------------
// playback
// --------------------------------------------------------------------------
function getMusic() {
  if (!music && typeof Audio === 'function') {
    music = new Audio(MUSIC_URL);
    music.loop = true;
    music.preload = 'auto';
    music.volume = MUSIC_VOLUME;

    music.addEventListener('loadedmetadata', () => {
      metadataLoaded = true;
      const state = readState();
      if (state && state.time > 0 && state.time < music.duration) {
        music.currentTime = state.time;
      }
      if (wantPlay) doPlay();
    });
    music.addEventListener('timeupdate', saveProgress);
    music.addEventListener('play', saveProgress);
    music.addEventListener('pause', saveProgress);
    window.addEventListener('pagehide', saveProgress);
  }
  return music;
}

function disarmGesture() {
  if (!gestureArmed) return;
  gestureArmed = false;
  document.removeEventListener('pointerdown', onGesture, true);
  document.removeEventListener('keydown', onGesture, true);
  document.removeEventListener('touchstart', onGesture, true);
}

function onGesture() {
  disarmGesture();
  doPlay();
}

function armGesture() {
  if (gestureArmed) return;
  gestureArmed = true;
  document.addEventListener('pointerdown', onGesture, true);
  document.addEventListener('keydown', onGesture, true);
  document.addEventListener('touchstart', onGesture, true);
}

function doPlay() {
  const audio = getMusic();
  if (!audio || !audio.paused) return;
  let playing;
  try { playing = audio.play(); } catch { playing = null; }
  if (playing && typeof playing.then === 'function') {
    playing.then(disarmGesture, armGesture);
  }
}

function playNow() {
  wantPlay = true;
  writeState({ playing: true, time: readState()?.time || 0 });
  getMusic();
  // if metadata is not loaded yet, the loadedmetadata handler starts playback
  if (metadataLoaded) doPlay();
}

/**
 * Start the track from the beginning, or from the saved position if it is
 * already playing in this tab. No-op if it is already playing.
 */
export function startBackgroundMusic() {
  playNow();
}

/**
 * Called on every page: if the track was playing in this tab, continue it
 * from the saved position.
 */
export function resumeBackgroundMusic() {
  const state = readState();
  if (!state || !state.playing) return;
  playNow();
}

/** Stop the track and forget its position. */
export function stopBackgroundMusic() {
  wantPlay = false;
  disarmGesture();
  writeState({ playing: false, time: 0 });
  if (!music) return;
  music.pause();
  music.currentTime = 0;
}
