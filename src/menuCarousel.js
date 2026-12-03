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

export class MenuCarousel {
  constructor(artworkUrls = [], artworks = []) {
    this.section = document.getElementById('menu-carousel-section');
    this.artworkUrls = artworkUrls;
    this.artworks = artworks;
    this.experience = null;

    this._targetRotation = 0;
    this._wheelAccumulator = 0;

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

    if (this.section) this.section.classList.add('hidden');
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
    this._wheelAccumulator += event.deltaY;
    if (this.experience) this.experience.setRotation(this._wheelAccumulator);
    this._updateArtworkLabel();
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

    if (!this.experience) {
      const wrapper = this.section.querySelector(CAROUSEL_WRAPPER_SELECTOR);
      if (wrapper) {
        this.experience = new Experience(wrapper, this.artworkUrls, this.artworks);
        this.experience.init();
        this.experience.onCarouselClick((index) => this._onCarouselClick(index));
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

    this._detachHandlers();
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
