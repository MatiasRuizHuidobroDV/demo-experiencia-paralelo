// Whole-app fullscreen: the first click or key press enters full screen (browsers only allow
// it from a user gesture). The app is a single page (src/router.js), so it stays fullscreen
// until the visitor leaves with Esc; the next click or key press enters it again.
const ENTER_EVENTS = ['click', 'keydown'];

function enterFullscreen(event) {
  if (document.fullscreenElement) return;
  // Esc is the browser's own "leave fullscreen" key and does not count as a gesture.
  if (event.type === 'keydown' && event.key === 'Escape') return;
  document.documentElement.requestFullscreen().catch((error) => console.warn('Fullscreen unavailable:', error));
}

if (document.fullscreenEnabled) {
  ENTER_EVENTS.forEach((type) => document.addEventListener(type, enterFullscreen, true));
}
