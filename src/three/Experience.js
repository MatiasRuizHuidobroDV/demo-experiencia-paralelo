import { SceneManager } from './SceneManager.js';
import { Carousel3D } from './Carousel3D.js';
import { ParticleSystem } from './ParticleSystem.js';
import { NeonTree3D } from './NeonTree3D.js';

export class Experience {
  constructor(container, artworkUrls, artworks = []) {
    this.container = container;
    this.sceneManager = new SceneManager(container);
    this.carousel = new Carousel3D(artworkUrls, artworks);
    this.particles = new ParticleSystem({
      count: 250,
      spread: 8,
    });
    this.neonTree = new NeonTree3D();
    this._started = false;
  }

  init() {
    this.sceneManager.add(this.carousel);
    this.sceneManager.add(this.particles);
    this.sceneManager.add(this.neonTree);

    this._setupPointerEvents();
  }

  start() {
    if (this._started) return;
    this._started = true;
    this.sceneManager.start();
  }

  stop() {
    this._started = false;
    this.sceneManager.stop();
  }

  setRotation(degrees) {
    this.carousel.setRotation(degrees);
  }

  onCarouselClick(callback) {
    this.carousel.onClick(callback);
  }

  _setupPointerEvents() {
    const canvas = this.sceneManager.renderer.domElement;
    const camera = this.sceneManager.camera;
    canvas.addEventListener('pointerdown', (e) => {
      const rect = this.container.getBoundingClientRect();
      this.carousel.onPointerDown(e, rect, camera);
    });
    // hover polish + cursor feedback
    canvas.addEventListener('pointermove', (e) => {
      const rect = this.container.getBoundingClientRect();
      const hovered = this.carousel.onPointerMove(e, rect, camera);
      canvas.style.cursor = hovered >= 0 ? 'pointer' : '';
    });
    canvas.addEventListener('pointerleave', () => {
      this.carousel.clearHover();
      canvas.style.cursor = '';
    });
    canvas.style.touchAction = 'none';
  }

  destroy() {
    this.stop();
    this.sceneManager.destroy();
  }
}
