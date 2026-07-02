import * as THREE from 'three';

export class Carousel3D {
  constructor(artworkUrls = []) {
    this.artworkUrls = artworkUrls;
    this.group = new THREE.Group();
    this.cards = [];
    this.currentRotation = 0;
    this.targetRotation = 0;
    this._velocity = 0;
    this.radius = 2.6;
    this.cardWidth = 1.8;
    this.cardHeight = 2.4;
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this.sceneLights = [];
    this._scene = null;
    this._clickCallbacks = [];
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
    const ambient = new THREE.AmbientLight(0x6688cc, 0.6);
    this.sceneLights.push(ambient);

    const key = new THREE.DirectionalLight(0xffeeee, 1.2);
    key.position.set(3, 5, 5);
    this.sceneLights.push(key);

    const fill = new THREE.DirectionalLight(0x4488ff, 0.5);
    fill.position.set(-4, 2, -2);
    this.sceneLights.push(fill);

    const rim = new THREE.DirectionalLight(0x00adc8, 0.4);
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
      const t = count > 1 ? i / (count - 1) : 0.5;
      const spiralRadius = this.radius * (1 - t * 0.45);
      const yPos = -1.0 + t * 2.0;

      const x = spiralRadius * Math.sin(angle);
      const z = spiralRadius * Math.cos(angle);

      const geometry = new THREE.PlaneGeometry(this.cardWidth, this.cardHeight);
      const material = new THREE.MeshStandardMaterial({
        color: 0x222244,
        roughness: 0.35,
        metalness: 0.1,
        side: THREE.DoubleSide,
      });

      const card = new THREE.Mesh(geometry, material);
      card.position.set(x, yPos, z);
      card.rotation.y = -angle;
      card.userData = { index: i, baseAngle: angle, baseY: yPos, baseRadius: spiralRadius };

      const borderMat = new THREE.LineBasicMaterial({
        color: 0x00adc8,
        transparent: true,
        opacity: 0.2,
      });
      const border = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.PlaneGeometry(this.cardWidth, this.cardHeight)),
        borderMat
      );
      card.add(border);

      this.group.add(card);
      this.cards.push(card);

      if (this.artworkUrls[i]) {
        textureLoader.load(this.artworkUrls[i], (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;

          const imgAspect = tex.image.naturalWidth / tex.image.naturalHeight;
          const planeAspect = this.cardWidth / this.cardHeight;

          if (imgAspect > planeAspect) {
            tex.repeat.x = planeAspect / imgAspect;
            tex.repeat.y = 1;
            tex.offset.x = (1 - tex.repeat.x) / 2;
            tex.offset.y = 0;
          } else {
            tex.repeat.x = 1;
            tex.repeat.y = imgAspect / planeAspect;
            tex.offset.x = 0;
            tex.offset.y = (1 - tex.repeat.y) / 2;
          }

          material.map = tex;
          material.color.set(0xffffff);
          material.needsUpdate = true;
        });
      }
    }
  }

  setRotation(degrees) {
    this.targetRotation = degrees;
  }

  update(delta, elapsed) {
    const diff = ((this.targetRotation - this.currentRotation) % 360 + 540) % 360 - 180;

    if (Math.abs(diff) > 0.5) {
      this._velocity += diff * 1.8 * delta;
    }
    this._velocity *= Math.pow(0.001, delta);
    if (Math.abs(this._velocity) < 0.005 && Math.abs(diff) < 0.5) {
      this._velocity = 0;
    }
    this.currentRotation += this._velocity * delta;
    this.group.rotation.y = THREE.MathUtils.degToRad(this.currentRotation);

    const count = this.cards.length;
    for (let i = 0; i < count; i++) {
      const card = this.cards[i];
      const data = card.userData;
      const cardAngle = data.baseAngle + THREE.MathUtils.degToRad(this.currentRotation);

      const r = data.baseRadius + Math.sin(cardAngle * 0.3 + elapsed * 0.2) * 0.06;
      card.position.x = r * Math.sin(cardAngle);
      card.position.z = r * Math.cos(cardAngle);
      card.position.y = data.baseY + Math.sin(cardAngle * 0.5 + elapsed * 0.15) * 0.06;
      card.rotation.y = -cardAngle;

      const border = card.children.find(c => c.isLineSegments);
      if (border) {
        border.material.opacity = 0.1 + 0.15 * (Math.sin(elapsed * 1.2 + i * 1.5) * 0.5 + 0.5);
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
