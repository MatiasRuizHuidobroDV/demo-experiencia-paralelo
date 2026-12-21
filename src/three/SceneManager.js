import * as THREE from 'three';

export class SceneManager {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = null;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 100);
    this.camera.position.set(0, 0, 12);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    container.appendChild(this.renderer.domElement);

    this.clock = new THREE.Clock();
    this.components = [];
    this.animating = false;
    this._frameId = null;
    this._initialResizeDone = false;

    this._resizeHandler = () => this._onResize();
    window.addEventListener('resize', this._resizeHandler);
  }

  add(component) {
    this.components.push(component);
    if (component.addToScene) component.addToScene(this.scene);
  }

  remove(component) {
    const index = this.components.indexOf(component);
    if (index !== -1) this.components.splice(index, 1);
    if (component.removeFromScene) component.removeFromScene(this.scene);
  }

  start() {
    if (this.animating) return;
    this.animating = true;
    // The container is display:none while another view is on screen, so a window
    // resize in that time sees 0×0. Re-sync the size every time the scene is shown.
    this._onResize();
    this.clock.start();
    this._animate();
  }

  stop() {
    this.animating = false;
    if (this._frameId) {
      cancelAnimationFrame(this._frameId);
      this._frameId = null;
    }
  }

  _animate() {
    if (!this.animating) return;
    this._frameId = requestAnimationFrame(() => this._animate());

    const delta = this.clock.getDelta();
    const elapsed = this.clock.getElapsedTime();

    if (!this._initialResizeDone) {
      this._initialResizeDone = true;
      this._onResize();
    }

    for (const c of this.components) {
      if (c.update) c.update(delta, elapsed);
    }

    this.renderer.render(this.scene, this.camera);
  }

  _onResize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    // Hidden (display:none) containers report 0×0: keep the last good size instead of
    // setting a NaN aspect and a 0×0 canvas that stays blank when the menu comes back.
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  destroy() {
    this.stop();
    window.removeEventListener('resize', this._resizeHandler);
    for (const c of this.components) {
      if (c.destroy) c.destroy();
    }
    this.components = [];
    this.renderer.dispose();
    if (this.container.contains(this.renderer.domElement)) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
