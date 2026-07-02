import { SceneManager } from './SceneManager.js';
import { Carousel3D } from './Carousel3D.js';
import { ParticleSystem } from './ParticleSystem.js';
import { NeonTree3D } from './NeonTree3D.js';

export class Experience {
  constructor(container, artworkUrls) {
    this.container = container;
    this.sceneManager = new SceneManager(container);
    this.carousel = new Carousel3D(artworkUrls);
    this.particles = new ParticleSystem({
      count: 250,
      spread: 8,
    });
    this.neonTree = new NeonTree3D();
    this._started = false;
  }

  init() {
    console.log('[Experience] init - container:', this.container, 'size:', this.container.clientWidth, 'x', this.container.clientHeight);
    this.sceneManager.add(this.carousel);
    this.sceneManager.add(this.particles);
    this.sceneManager.add(this.neonTree);

    this._setupPointerEvents();
    console.log('[Experience] init done');
  }

  start() {
    if (this._started) return;
    this._started = true;
    console.log('[Experience] start');
    this.sceneManager.start();
    console.log('[Experience] started, renderer canvas:', this.sceneManager.renderer.domElement);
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
    const rect = this.container.getBoundingClientRect();
    const camera = this.sceneManager.camera;
    canvas.addEventListener('pointerdown', (e) => {
      this.carousel.onPointerDown(e, rect, camera);
    });
    canvas.style.touchAction = 'none';
  }

  destroy() {
    this.stop();
    this.sceneManager.destroy();
  }
}
