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
    this._carouselComplete = false;

    this._wheelHandlerAttached = false;
    this._scrollHandlerAttached = false;
    this._bgVideoLoaded = false;

    this._onWheel = (e) => this._handleWheel(e);
    this._onScroll = () => this._handleScroll();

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
    if (!this.section || this._carouselEntryScrollTop !== null || this._carouselComplete) return;
    const wrapper = this.section.querySelector('.carousel-3d-wrapper');
    if (!wrapper) return;

    const wrapperRect = wrapper.getBoundingClientRect();
    if (wrapperRect.top <= 0 && wrapperRect.bottom > 0) {
      this._carouselEntryScrollTop = wrapperRect.top + this.section.scrollTop;
    }
  }

  _handleWheel(event) {
    if (!this.section) return;
    const wrapper = this.section.querySelector('.carousel-3d-wrapper');
    if (!wrapper) return;

    const wrapperRect = wrapper.getBoundingClientRect();
    const wrapperAtTop = wrapperRect.top <= 0 && wrapperRect.bottom > 0;
    const scrollingDown = event.deltaY > 0;

    if (wrapperAtTop && !this._carouselComplete && scrollingDown) {
      event.preventDefault();

      if (this._carouselEntryScrollTop === null) {
        this._carouselEntryScrollTop = wrapperRect.top + this.section.scrollTop;
      }

      this._wheelAccumulator += event.deltaY;
      this._wheelAccumulator = Math.max(0, this._wheelAccumulator);

      const rotationRange = window.innerHeight * 3;
      const progress = Math.min(1, this._wheelAccumulator / rotationRange);

      this._targetRotation = progress * 360;
      if (this.experience) {
        this.experience.setRotation(this._targetRotation);
      }

      if (progress >= 1) {
        this._carouselComplete = true;
      }

      this.section.scrollTop = this._carouselEntryScrollTop;
    }
  }

  show() {
    if (!this.section) return;

    this.section.classList.remove('hidden');
    this._targetRotation = 0;
    this._wheelAccumulator = 0;
    this._carouselEntryScrollTop = null;
    this._carouselComplete = false;
    this.section.scrollTop = 0;

    if (!this.experience) {
      const wrapper = this.section.querySelector('.carousel-3d-wrapper');
      if (wrapper) {
        this.experience = new Experience(wrapper, this.artworkUrls);
        this.experience.init();
        this.experience.onCarouselClick(() => this._onCarouselClick());
      }
    }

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

  _onCarouselClick() {
    const event = new CustomEvent('carousel-start');
    document.dispatchEvent(event);
  }
}
