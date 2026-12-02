import { Experience } from './three/Experience.js';
import {
  showPasswordScreen,
  isPasswordScreenUnlocked,
  clearPasswordScreenUnlocked,
  PASSWORD_GATED_CAROUSEL_INDEX
} from './passwordScreen.js';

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

    this._onWheel = (e) => this._handleWheel(e);
    this._onScroll = () => this._handleScroll();

    const finalizarBtn = document.getElementById('finalizarBtn');
    if (finalizarBtn) {
      finalizarBtn.addEventListener('click', () => {
        window.location.href = 'obra-completa.html';
      });
    }

    const resetBtn = document.getElementById('resetBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        for (let i = 0; i < 4; i++) {
          localStorage.removeItem('experiencia_' + i + '_data');
          localStorage.removeItem('experiencia_' + i + '_complete');
        }
        localStorage.removeItem('experiencias_all_complete');
        clearPasswordScreenUnlocked();
        window.location.href = 'index.html';
      });
    }

    if (this.section) {
      this.section.classList.add('hidden');
    }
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
  }

  _handleWheel(event) {
    if (!this.section) return;
    event.preventDefault();
    this._wheelAccumulator += event.deltaY;
    if (this.experience) {
      this.experience.setRotation(this._wheelAccumulator);
    }
    this._updateArtworkLabel();
  }

  _updateArtworkLabel() {
    const label = document.getElementById('artwork-label');
    const titleEl = document.getElementById('artwork-title');
    const authorEl = document.getElementById('artwork-author');
    const yearEl = document.getElementById('artwork-year');
    if (!label || !titleEl || !this.artworks.length) return;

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
      const wrapper = this.section.querySelector('.carousel-3d-wrapper');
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
        this.bgVideo.src = new URL('./video/BackgroundMenu.mp4', import.meta.url).href;
        this._bgVideoLoaded = true;
      }
      this.bgVideo.play().catch(() => {});
    }
  }

  _updateFinalizarBtn() {
    const btn = document.getElementById('finalizarBtn');
    if (!btn) return;
    const allDone = [0, 1, 2, 3].every(i =>
      localStorage.getItem('experiencia_' + i + '_complete') === 'true'
    );
    btn.classList.toggle('hidden', !allDone);
  }

  hide() {
    if (this.section) {
      this.section.classList.add('hidden');
    }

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
      window.location.href = 'experiencia2.html';
    } else if (index === 3) {
      window.location.href = 'experiencia1.html';
    } else {
      window.location.href = `demo.html?artwork=${index}`;
    }
  }
}
