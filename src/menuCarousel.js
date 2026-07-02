import { Experience } from './three/Experience.js';

export class MenuCarousel {
  constructor(artworkUrls = []) {
    this.section = document.getElementById('menu-carousel-section');
    this.bgVideo = document.getElementById('menu-background-video');
    this.carouselInner = document.getElementById('menuCarouselSectionInner');
    this.artworkUrls = artworkUrls;
    this.experience = null;

    this.scrollProgress = 0;
    this.currentRotation = 0;
    this._targetRotation = 0;
    this._scrollListenerAttached = false;
    this._bgVideoLoaded = false;

    if (this.section) {
      this.section.classList.add('hidden');
    }
  }

  attachScrollListener() {
    if (!this.section || !this.carouselInner || this._scrollListenerAttached) {
      return;
    }

    this._scrollListenerAttached = true;
    this.section.addEventListener('scroll', () => this.handleSectionScroll(), { passive: true });
  }

  handleSectionScroll() {
    if (!this.section || !this.carouselInner) return;

    const containerHeight = this.section.clientHeight;
    const sectionTop = this.carouselInner.offsetTop;
    const sectionHeight = this.carouselInner.offsetHeight;
    const scrollTop = this.section.scrollTop;

    const scrollStart = sectionTop;
    const scrollEnd = sectionTop + sectionHeight - containerHeight;
    const range = scrollEnd - scrollStart;

    if (range <= 0) return;

    const progress = Math.max(0, Math.min(1, (scrollTop - scrollStart) / range));
    this._targetRotation = progress * 360;

    if (this.experience) {
      this.experience.setRotation(this._targetRotation);
    }
  }

  show() {
    if (!this.section) return;

    this.section.classList.remove('hidden');
    this.section.offsetHeight;
    this.section.scrollTop = 0;
    this.scrollProgress = 0;
    this.currentRotation = 0;
    this._targetRotation = 0;

    if (!this.experience) {
      try {
        const wrapper = this.section.querySelector('.carousel-3d-wrapper');
        if (wrapper) {
          console.log('[MenuCarousel] Creating Experience, wrapper:', wrapper, 'size:', wrapper.clientWidth, 'x', wrapper.clientHeight);
          this.experience = new Experience(wrapper, this.artworkUrls);
          this.experience.init();
          this.experience.onCarouselClick(() => this._onCarouselClick());
          console.log('[MenuCarousel] Experience created and initialized');
        } else {
          console.warn('[MenuCarousel] No .carousel-3d-wrapper found');
        }
      } catch (err) {
        console.error('[MenuCarousel] Failed to create Experience:', err);
      }
    }

    this.experience?.start();
    console.log('[MenuCarousel] Experience started');
    this.attachScrollListener();

    if (this.bgVideo) {
      if (!this._bgVideoLoaded) {
        this.bgVideo.src = new URL('./video/BackgroundMenu.mp4', import.meta.url).href;
        this._bgVideoLoaded = true;
        console.log('[MenuCarousel] bgVideo src set to:', this.bgVideo.src);
      }
      this.bgVideo.play().then(() => {
        console.log('[MenuCarousel] bgVideo playing');
      }).catch((e) => {
        console.warn('[MenuCarousel] bgVideo play failed:', e);
      });
    }
  }

  hide() {
    if (this.section) {
      this.section.classList.add('hidden');
    }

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
