import * as THREE from 'three';

export class Carousel3D {
  constructor(artworkUrls = []) {
    this.artworkUrls = artworkUrls;
    this.group = new THREE.Group();
    this.cards = [];
    this.currentRotation = 0;
    this.targetRotation = 0;
    this.radius = 2.2;
    this.cardWidth = 1.8;
    this.cardHeight = 2.4;
    this._texturesLoaded = false;
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this.sceneLights = [];
    this._scene = null;
  }

  addToScene(scene) {
    this._scene = scene;
    this._createCards();
    this._addLights();
    scene.add(this.group);
    for (const light of this.sceneLights) {
      scene.add(light);
    }
  }

  removeFromScene(scene) {
    scene.remove(this.group);
    for (const light of this.sceneLights) {
      scene.remove(light);
    }
    this._scene = null;
  }

  _addLights() {
    const ambient = new THREE.AmbientLight(0x6688cc, 0.7);
    this.sceneLights.push(ambient);

    const key = new THREE.DirectionalLight(0xffeeee, 1.5);
    key.position.set(3, 5, 5);
    this.sceneLights.push(key);

    const fill = new THREE.DirectionalLight(0x4488ff, 0.6);
    fill.position.set(-4, 2, -2);
    this.sceneLights.push(fill);

    const rim = new THREE.DirectionalLight(0x00adc8, 0.5);
    rim.position.set(0, -3, -4);
    this.sceneLights.push(rim);

    const top = new THREE.DirectionalLight(0x88ccff, 0.3);
    top.position.set(0, 6, 0);
    this.sceneLights.push(top);
  }

  _createCards() {
    const count = 4;
    const textureLoader = new THREE.TextureLoader();
    const angleStep = (2 * Math.PI) / count;

    for (let i = 0; i < count; i++) {
      const angle = i * angleStep;
      const x = this.radius * Math.sin(angle);
      const z = this.radius * Math.cos(angle);

      const geometry = new THREE.PlaneGeometry(this.cardWidth, this.cardHeight);
      const material = new THREE.MeshStandardMaterial({
        color: 0x445577,
        roughness: 0.4,
        metalness: 0.1,
        side: THREE.DoubleSide,
        emissive: 0x1a1a3a,
        emissiveIntensity: 0.15,
      });

      const card = new THREE.Mesh(geometry, material);
      card.position.set(x, 0, z);
      card.rotation.y = -angle;
      card.userData = { index: i, angle };

      const borderGeo = new THREE.EdgesGeometry(geometry);
      const borderMat = new THREE.LineBasicMaterial({
        color: 0x00adc8,
        transparent: true,
        opacity: 0.25,
      });
      const border = new THREE.LineSegments(borderGeo, borderMat);
      card.add(border);

      this.group.add(card);
      this.cards.push(card);

      if (this.artworkUrls[i]) {
        textureLoader.load(
          this.artworkUrls[i],
          (texture) => {
            material.map = texture;
            material.color.set(0xffffff);
            material.needsUpdate = true;
          }
        );
      }
    }

    const debugGeo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
    const debugMat = new THREE.MeshStandardMaterial({ color: 0xf5b53f, emissive: 0xf5b53f, emissiveIntensity: 0.5 });
    const debugCube = new THREE.Mesh(debugGeo, debugMat);
    debugCube.position.y = 1.8;
    this.group.add(debugCube);

    this._texturesLoaded = true;
  }

  setRotation(degrees) {
    this.targetRotation = degrees;
  }

  update(delta, elapsed) {
    let diff = this.targetRotation - this.currentRotation;
    diff = ((diff % 360) + 540) % 360 - 180;

    if (Math.abs(diff) > 0.0001) {
      this.currentRotation += diff * Math.min(1, 8 * delta);
      this.group.rotation.y = THREE.MathUtils.degToRad(this.currentRotation);
    }

    const glowPhase = Math.sin(elapsed * 1.5) * 0.5 + 0.5;
    for (const card of this.cards) {
      const borderLine = card.children.find(c => c.isLineSegments);
      if (borderLine) {
        borderLine.material.color.setHSL(
          0.55 + glowPhase * 0.06,
          0.8,
          0.5 + glowPhase * 0.15
        );
      }
    }
  }

  onPointerDown(event, rect, camera) {
    this._pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this._pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this._raycaster.setFromCamera(this._pointer, camera);

    const meshes = this.cards.filter(c => c.visible);
    const intersects = this._raycaster.intersectObjects(meshes);

    if (intersects.length > 0) {
      const hit = intersects[0].object;
      const index = hit.userData.index;
      for (const cb of this._clickCallbacks) {
        cb(index);
      }
    }
  }

  onClick(callback) {
    this._clickCallbacks.push(callback);
  }

  destroy() {
    for (const card of this.cards) {
      card.geometry.dispose();
      if (card.material.map) card.material.map.dispose();
      card.material.dispose();
    }
    this.cards = [];
    this.sceneLights = [];
    this._clickCallbacks = [];
    this._scene = null;
  }
}
