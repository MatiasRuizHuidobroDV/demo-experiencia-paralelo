import { CAPTURE_DURATION_MS, MAX_MOUSE_RECORDS } from './constants.js';
import { throttle } from './utils.js';

const POINTER_THROTTLE_MS = 16;

export class CaptureService {
  constructor({ onComplete, onStatus, onProgress }) {
    this.onComplete = onComplete;
    this.onStatus = onStatus;
    this.onProgress = onProgress;
    this.mouseEvents = [];
    this.keyEvents = [];
    this.captureStart = 0;
    this.captureTimer = null;
    this.animationFrame = null;
    this.pointerMoveHandler = this.handlePointerMove.bind(this);
    this.keyDownHandler = this.handleKeyDown.bind(this);
    this.visibilityHandler = this.handleVisibilityChange.bind(this);
    this.throttledPointerMove = throttle(this.pointerMoveHandler, POINTER_THROTTLE_MS);
  }

  start() {
    this.mouseEvents = [];
    this.keyEvents = [];
    this.captureStart = performance.now();
    this.onStatus('Capturando comportamiento...');
    this.onProgress(0, CAPTURE_DURATION_MS / 1000);

    window.addEventListener('pointermove', this.throttledPointerMove);
    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('visibilitychange', this.visibilityHandler);

    this.captureTimer = setTimeout(async () => {
      this.stop();
      await this.onComplete(this.getData());
    }, CAPTURE_DURATION_MS);

    this.updateCaptureProgress();
  }

  stop() {
    clearTimeout(this.captureTimer);
    cancelAnimationFrame(this.animationFrame);
    window.removeEventListener('pointermove', this.throttledPointerMove);
    window.removeEventListener('keydown', this.keyDownHandler);
    window.removeEventListener('visibilitychange', this.visibilityHandler);
  }

  getData() {
    return {
      mouseEvents: this.mouseEvents,
      keyEvents: this.keyEvents
    };
  }

  handlePointerMove(event) {
    if (this.mouseEvents.length >= MAX_MOUSE_RECORDS) return;
    this.mouseEvents.push({
      x: event.clientX,
      y: event.clientY,
      timestamp: performance.now()
    });
  }

  handleKeyDown(event) {
    this.keyEvents.push({
      key: event.key.toLowerCase(),
      keyType: this.classifyKey(event.key),
      timestamp: performance.now()
    });
  }

  handleVisibilityChange() {
    const status = document.hidden
      ? 'Sigue en la página para completar la sesión.'
      : 'Capturando comportamiento...';
    this.onStatus(status);
  }

  updateCaptureProgress() {
    const elapsed = performance.now() - this.captureStart;
    const remainingMs = Math.max(0, CAPTURE_DURATION_MS - elapsed);
    const percent = Math.min(100, (elapsed / CAPTURE_DURATION_MS) * 100);

    this.onProgress(percent, remainingMs / 1000);

    if (remainingMs > 0) {
      this.animationFrame = requestAnimationFrame(this.updateCaptureProgress.bind(this));
    }
  }

  classifyKey(key) {
    return classifyKey(key);
  }
}

const MODIFIER_KEYS = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Tab'];
const NAVIGATION_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', 'Insert', 'Delete'];
const CONTROL_KEYS = ['Enter', 'Escape', 'Backspace', 'ContextMenu'];

/** Key class from a raw `KeyboardEvent.key` (case-sensitive, e.g. 'Backspace'). */
export function classifyKey(key) {
  if (MODIFIER_KEYS.includes(key)) return 'modifier';
  if (NAVIGATION_KEYS.includes(key)) return 'navigation';
  if (CONTROL_KEYS.includes(key)) return 'control';
  return 'character';
}
