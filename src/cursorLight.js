// Soft light that follows the mouse on every page (.cursor-light in style.css).
const light = document.createElement('div');
light.className = 'cursor-light';
light.setAttribute('aria-hidden', 'true');
document.body.append(light);

window.addEventListener(
  'pointermove',
  (event) => {
    if (event.pointerType === 'touch') return;
    light.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`;
    light.classList.add('is-on');
  },
  { passive: true },
);

document.documentElement.addEventListener('pointerleave', () => light.classList.remove('is-on'));
