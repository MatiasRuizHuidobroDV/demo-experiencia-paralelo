// First screen of every visit: a click (or key press) anywhere starts the experience.
// That click is also the user gesture browsers need before fullscreen and audio.
import './styles/begin.css';

const FADE_MS = 600;

export function showBeginScreen() {
  return new Promise((resolve) => {
    const screen = document.createElement('div');
    screen.className = 'begin-screen';
    screen.tabIndex = 0;
    screen.setAttribute('role', 'button');
    screen.setAttribute('aria-label', 'Haz clic en cualquier lugar para comenzar');

    const text = document.createElement('p');
    text.className = 'begin-screen__text';
    text.textContent = 'Haz clic en cualquier lugar para comenzar';
    screen.appendChild(text);
    document.body.appendChild(screen);

    let done = false;
    function finish() {
      if (done) return;
      done = true;
      document.removeEventListener('keydown', onKey);
      screen.classList.add('is-leaving');
      setTimeout(() => {
        screen.remove();
        resolve();
      }, FADE_MS);
    }

    function onKey(event) {
      if (event.repeat) return;
      finish();
    }

    screen.addEventListener('click', finish);
    document.addEventListener('keydown', onKey);
    screen.focus({ preventScroll: true });
  });
}
