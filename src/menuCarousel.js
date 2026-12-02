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
const BACKGROUND_VIDEO_URL = new URL('./video/BackgroundMenu.mp4', import.meta.url).href;

export class MenuCarousel {
  constructor(artworkUrls = [], artworks = []) {
    this.section = document.getElementById('menu-carousel-section');
    this.bgVideo = document.getElementById('menu-background-video');
    this.artworkUrls = artworkUrls;
    this.artworks = artworks;
    this.experience = null;

    this._targetRotation = 0;
    this._wheelAccumulator = 0;

    this._wheelHandlerAttached = false;
    this._scrollHandlerAttached = false;
    this._bgVideoLoaded = false;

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
    const label = document.getElementById('artwork-label');
    const titleEl = document.getElementById('artwork-title');
    const authorEl = document.getElementById('artwork-author');
    const yearEl = document.getElementById('artwork-year');
    if (!label || !titleEl || this.artworks.length === 0) return;

    const count = this.artworks.length;
    const angleStep = 360 / count;
    const frontIndex = ((Math.round(-this._wheelAccumulator / angleStep) % count) + count) % count;
    const artwork = this.artworks[frontIndex];

    titleEl.textContent = artwork.title;
    authorEl.textContent = artwork.author;
    yearEl.textContent = artwork.year;
    label.classList.add('visible');
  }

  show() {
    if (!this.section) return;

    this.section.classList.remove('hidden');
    this._targetRotation = 0;
    this._wheelAccumulator = 0;

    if (!this.experience) {
      const wrapper = this.section.querySelector(CAROUSEL_WRAPPER_SELECTOR);
      if (wrapper) {
        this.experience = new Experience(wrapper, this.artworkUrls);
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

    if (this.bgVideo) {
      if (!this._bgVideoLoaded) {
        this.bgVideo.src = BACKGROUND_VIDEO_URL;
        this._bgVideoLoaded = true;
      }
      this.bgVideo.play().catch(() => {});
    }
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

    if (this.bgVideo) {
      this.bgVideo.pause();
      this.bgVideo.currentTime = 0;
    }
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
