import { Experience } from './three/Experience.js';

export class MenuCarousel {
  constructor(artworkUrls = []) {
    this.section = document.getElementById('menu-carousel-section');
    this.bgVideo = document.getElementById('menu-background-video');
    this.artworkUrls = artworkUrls;
    this.experience = null;

    this._targetRotation = 0;
    this._wheelAccumulator = 0;
    this._carouselEntryScrollTop = null;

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
    const wrapper = this.section.querySelector('.carousel-3d-wrapper');
    if (!wrapper) return;

    const wrapperRect = wrapper.getBoundingClientRect();
    const wrapperAtTop = wrapperRect.top <= 0 && wrapperRect.bottom > 0;

    if (!wrapperAtTop) {
      this._carouselEntryScrollTop = null;
      return;
    }

    const scrollingDown = event.deltaY > 0;
    const rotationRange = window.innerHeight * 3;
    const atMin = this._wheelAccumulator <= 0;
    const atMax = this._wheelAccumulator >= rotationRange;

    if ((scrollingDown && atMax) || (!scrollingDown && atMin)) {
      this._carouselEntryScrollTop = null;
      return;
    }

    event.preventDefault();

    if (this._carouselEntryScrollTop === null) {
      this._carouselEntryScrollTop = wrapperRect.top + this.section.scrollTop;
    }

    this._wheelAccumulator += event.deltaY;
    this._wheelAccumulator = Math.max(0, Math.min(rotationRange, this._wheelAccumulator));

    const progress = this._wheelAccumulator / rotationRange;
    this._targetRotation = progress * 360;
    if (this.experience) {
      this.experience.setRotation(this._targetRotation);
    }

    this.section.scrollTop = this._carouselEntryScrollTop;
  }

  show() {
    if (!this.section) return;

    this.section.classList.remove('hidden');
    this._targetRotation = 0;
    this._wheelAccumulator = 0;
    this._carouselEntryScrollTop = null;
    this.section.scrollTop = 0;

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
    if (index === 2) {
      window.location.href = 'experiencia2.html';
    } else if (index === 3) {
      window.location.href = 'experiencia1.html';
    } else {
      window.location.href = `demo.html?artwork=${index}`;
    }
  }
}
