// Whole-page fullscreen: a click anywhere on a page enters full screen (immersive mode).
// There is no exit control; the visitor leaves with Esc, as in any browser.
if (document.fullscreenEnabled) {
  document.addEventListener('click', () => {
    if (document.fullscreenElement) return;
    document.documentElement.requestFullscreen().catch((error) => console.warn('Fullscreen unavailable:', error));
  });
}
