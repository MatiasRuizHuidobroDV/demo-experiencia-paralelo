// Full-screen instruction step: shows the paragraphs and resolves when the visitor
// presses "Continuar". Used between the box reveal and the sheet it introduces.
import './styles/instructionScreen.css';
import { startBubbleParticles } from './bubbleParticles.js';

// Same decorative layers as the other screens: brand blobs and the particle dots.
const BLOBS = [
  'blob--teal instruction-blob-1',
  'blob--pink instruction-blob-2',
  'blob--blue instruction-blob-3',
  'blob--yellow instruction-blob-4',
];

/**
 * @param {string[]} paragraphs text shown on the screen, one paragraph each
 * @returns {Promise<void>}
 */
export function showInstructionScreen(paragraphs) {
  return new Promise((resolve) => {
    const screen = document.createElement('div');
    screen.className = 'instruction-screen';
    screen.setAttribute('role', 'dialog');
    screen.setAttribute('aria-modal', 'true');

    const blobs = BLOBS.map((cls) => {
      const blob = document.createElement('div');
      blob.className = `blob ${cls}`;
      blob.setAttribute('aria-hidden', 'true');
      return blob;
    });
    screen.append(...blobs);
    const stopParticles = startBubbleParticles({ parent: screen });

    const text = document.createElement('div');
    text.className = 'instruction-screen-text';
    for (const line of paragraphs) {
      const paragraph = document.createElement('p');
      paragraph.textContent = line;
      text.append(paragraph);
    }

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'caja-reveal-btn';
    button.textContent = 'Continuar';

    screen.append(text, button);
    document.body.append(screen);
    button.focus();

    button.addEventListener('click', () => {
      stopParticles();
      screen.remove();
      resolve();
    }, { once: true });
  });
}
