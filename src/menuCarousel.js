// 3D menu controller: wheel rotation, artwork label, completion state, routing.
import { Experience } from './three/Experience.js';
import {
  showPasswordScreen,
  isPasswordScreenUnlocked,
  clearPasswordScreenUnlocked,
  PASSWORD_GATED_CAROUSEL_INDEX
} from './passwordScreen.js';
import { areAllExperienciasComplete, clearAllTransmediaData } from './transmediaStorage.js';

const OBRA_COMPLETA_PAGE = 'obra-completa.html';
const EXPERIENCIA_2_PAGE = 'experiencia2.html';
const EXPERIENCIA_1_PAGE = 'experiencia1.html';
const HOME_PAGE = 'index.html';
const CAROUSEL_WRAPPER_SELECTOR = '.carousel-3d-wrapper';
// Noir-Immersive: dark background only — no background video.

// Smooth scroll-wheel input: normalize `deltaMode`, cap per-event step (no jumps)
const WHEEL_DELTA_LINE = 16;   // px per line (deltaMode 1)
const WHEEL_DELTA_PAGE = 800;  // px per page (deltaMode 2)
const MAX_WHEEL_STEP = 120;    // cap a single wheel event's contribution
const WHEEL_ROTATION_SCALE = 0.44; // slightly more sensitive; still <0.45 so single tiny touch can't reach half-step (45deg)

// Snap-to-card: after wheel input stops, ease to the nearest card.
const SNAP_DELAY_MS = 240;

export class MenuCarousel {
  constructor(artworkUrls = [], artworks = []) {
    this.section = document.getElementById('menu-carousel-section');
    this.artworkUrls = artworkUrls;
    this.artworks = artworks;
    this.experience = null;

    this._targetRotation = 0;
    this._wheelAccumulator = 0;
    this._snapTimer = null;

    this._wheelHandlerAttached = false;
    this._scrollHandlerAttached = false;

    this._onWheel = (event) => this._handleWheel(event);
    this._onScroll = () => this._handleScroll();

    const finalizarBtn = document.getElementById('finalizarBtn');
    if (finalizarBtn) {
      finalizarBtn.addEventListener('click', () => {
        window.location.href = OBRA_COMPLETA_PAGE;
      });
    }

    const resetBtn = document.getElementById('resetBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        clearAllTransmediaData();
        clearPasswordScreenUnlocked();
        window.location.href = HOME_PAGE;
      });
    }

    // T6 overlay: title pill and "open" button for the front card (HTML over the canvas).
    this._titleEl = document.getElementById('carousel-title');
    this._pillEl = document.getElementById('carousel-title-pill');
    this._openBtn = document.getElementById('carousel-open-btn');
    this._metaEl = document.getElementById('carousel-meta');
    this._overlayState = null;
    if (this._openBtn) {
      this._openBtn.addEventListener('click', () => this._onOpenClick());
    }

    if (this.section) this.section.classList.add('hidden');
  }

  _updateOverlay({ slot, moving }) {
    // The pill and button follow the front card. They fade out while the reel moves,
    // so the title only changes at rest-like moments.
    this._overlayState = { slot, moving };
    if (this._titleEl) {
      const title = this.artworks[slot]?.title || '';
      if (this._titleEl.textContent !== title) this._titleEl.textContent = title;
    }
    if (this._metaEl) {
      const artwork = this.artworks[slot] || {};
      const meta = [artwork.author, artwork.year].filter(Boolean).join(' · ');
      if (this._metaEl.textContent !== meta) this._metaEl.textContent = meta;
      this._metaEl.classList.toggle('is-moving', moving);
    }
    if (this._pillEl) this._pillEl.classList.toggle('is-moving', moving);
    if (this._openBtn) {
      this._openBtn.dataset.slot = String(slot);
      this._openBtn.classList.toggle('is-moving', moving);
      this._openBtn.disabled = moving;
    }
  }

  _onOpenClick() {
    const state = this._overlayState;
    if (!state || state.moving) return;
    this._onCarouselClick(state.slot); // slot = original artwork index (routing, storage)
  }

  _attachHandlers() {
    if (!this.section) return;
    if (!this._wheelHandlerAttached) {
      this._wheelHandlerAttached = true;
      this.section.addEventListener('wheel', this._onWheel, { passive: false });
    }
    if (!this._scrollHandlerAttached) {
      this._scrollHandlerAttached = true;
      this.section.addEventListener('scroll', this._onScroll, { passive: true });
    }
  }

  _detachHandlers() {
    if (!this.section) return;
    if (this._wheelHandlerAttached) {
      this._wheelHandlerAttached = false;
      this.section.removeEventListener('wheel', this._onWheel);
    }
    if (this._scrollHandlerAttached) {
      this._scrollHandlerAttached = false;
      this.section.removeEventListener('scroll', this._onScroll);
    }
  }

  _handleScroll() {
    // no-op: wheel handling drives rotation
  }

  _handleWheel(event) {
    if (!this.section) return;
    event.preventDefault();

    // Normalize deltaMode -> px; cap per-event step -> smoother input
    let dy = event.deltaY;
    if (event.deltaMode === 1) dy *= WHEEL_DELTA_LINE;
    else if (event.deltaMode === 2) dy *= (this.section.clientHeight || WHEEL_DELTA_PAGE);
    dy = Math.max(-MAX_WHEEL_STEP, Math.min(MAX_WHEEL_STEP, dy));

    this._wheelAccumulator += dy * WHEEL_ROTATION_SCALE;
    if (this.experience) this.experience.setRotation(this._wheelAccumulator);
    this._scheduleSnap();
    this._updateArtworkLabel();
  }

  _scheduleSnap() {
    this._clearSnapTimer();
    this._snapTimer = setTimeout(() => this._snapToNearestCard(), SNAP_DELAY_MS);
  }

  _snapToNearestCard() {
    this._snapTimer = null;
    if (!this.experience) return;
    const target = this.experience.carousel.snapToNearestCard();
    // keep accumulator in sync with snapped target (small `_wheelAccumulator` == `targetRotation`)
    this._wheelAccumulator = target;
    this.experience.setRotation(target);
    this._updateArtworkLabel();
  }

  _clearSnapTimer() {
    if (this._snapTimer) {
      clearTimeout(this._snapTimer);
      this._snapTimer = null;
    }
  }

  _updateArtworkLabel() {
    // Title / author / date are now overlaid on each card in a liquid-glass
    // container (Carousel3D canvas texture). Separate label is not populated.
    const label = document.getElementById('artwork-label');
    if (label) label.classList.remove('visible');
  }

  show() {
    if (!this.section) return;

    this.section.classList.remove('hidden');
    this._targetRotation = 0;
    this._wheelAccumulator = 0;
    this._clearSnapTimer();

    if (!this.experience) {
      const wrapper = this.section.querySelector(CAROUSEL_WRAPPER_SELECTOR);
      if (wrapper) {
        this.experience = new Experience(wrapper, this.artworkUrls, this.artworks);
        this.experience.init();
        this.experience.onCarouselClick((index) => this._onCarouselClick(index));
        this.experience.carousel.addOverlayListener((state) => this._updateOverlay(state));
      }
    }

    this._updateFinalizarBtn();
    this.experience?.carousel.applyCompletionState();
    this.experience?.carousel.resetRotation();
    this.experience?.start();
    this._attachHandlers();
    this._updateArtworkLabel();
  }

  _updateFinalizarBtn() {
    const btn = document.getElementById('finalizarBtn');
    if (!btn) return;
    btn.classList.toggle('hidden', !areAllExperienciasComplete());
  }

  hide() {
    if (this.section) this.section.classList.add('hidden');

    this._clearSnapTimer();
    this._detachHandlers();
    this.experience?.carousel.clearHover();
    this.experience?.stop();
  }

  destroy() {
    this.hide();
    this.experience?.destroy();
    this.experience = null;
  }

  _onCarouselClick(index) {
    // Password screen: transitional state before a specific navigation choice.
    // Shown once; successful entry persists (localStorage + sessionStorage).
    if (index === PASSWORD_GATED_CAROUSEL_INDEX && !isPasswordScreenUnlocked()) {
      showPasswordScreen({
        trigger: { type: 'carousel', index },
        onSuccess: () => this._navigateToExperience(index)
      });
      return;
    }

    this._navigateToExperience(index);
  }

  _navigateToExperience(index) {
    if (index === 2) {
      window.location.href = EXPERIENCIA_2_PAGE;
    } else if (index === 3) {
      window.location.href = EXPERIENCIA_1_PAGE;
    } else {
      window.location.href = `demo.html?artwork=${index}`;
    }
  }
}
