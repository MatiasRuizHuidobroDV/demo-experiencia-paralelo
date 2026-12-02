import * as THREE from 'three';

// DESIGN_GUIDE.md §3: carousel borders/highlights cycle Teal, Red, Pink
const PARALELO_COLORS = [0x00adc8, 0xe7503b, 0xf49dd3];

export class Carousel3D {
  constructor(artworkUrls = []) {
    this.artworkUrls = artworkUrls;
    this.group = new THREE.Group();
    this.cards = [];
    this.currentRotation = 0;
    this.targetRotation = 0;
    this._velocity = 0;
    this.radius = 2.5;
    this.cardWidth = 4.0;
    this.cardHeight = 5.2;
    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();
    this._colorA = new THREE.Color();
    this._colorB = new THREE.Color();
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
    const count = Math.max(this.artworkUrls.length, 4);
    const textureLoader = new THREE.TextureLoader();
    const angleStep = (2 * Math.PI) / count;

    const cw = this.cardWidth;
    const ch = this.cardHeight;

    const vertexShader = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `;

    const fragmentShader = `
      uniform sampler2D uTexture;
      uniform vec2 uRepeat;
      uniform vec2 uOffset;
      uniform vec3 uBorderColor;
      uniform float uBorderSize;
      uniform float uBorderRadius;
      uniform vec3 uBgColor;
      uniform float uDesaturate;

      varying vec2 vUv;

      void main() {
        vec2 mappedUv = vUv * uRepeat + uOffset;

        vec2 halfSize = vec2(0.5);
        vec2 d = abs(vUv - halfSize) - (halfSize - uBorderRadius);
        float dist = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - uBorderRadius;

        if (dist > 0.0) discard;

        bool inBorder = dist > -uBorderSize;

        bool inLetterbox = mappedUv.x < 0.0 || mappedUv.x > 1.0 ||
                           mappedUv.y < 0.0 || mappedUv.y > 1.0;

        if (inBorder) {
          gl_FragColor = vec4(uBorderColor, 1.0);
        } else if (inLetterbox) {
          gl_FragColor = vec4(uBgColor, 1.0);
        } else {
          vec4 col = texture2D(uTexture, clamp(mappedUv, 0.0, 1.0));
          float gray = dot(col.rgb, vec3(0.299, 0.587, 0.114));
          col.rgb = mix(col.rgb, vec3(gray), uDesaturate);
          gl_FragColor = col;
        }
      }
    `;

    for (let i = 0; i < count; i++) {
      const angle = i * angleStep;
      const t = count > 1 ? i / (count - 1) : 0.5;
      const spiralRadius = this.radius * (1 - t * 0.35);
      const yPos = -2.5 + t * 5.0;

      const x = spiralRadius * Math.sin(angle);
      const z = spiralRadius * Math.cos(angle);

      const uniforms = {
        uTexture: { value: null },
        uRepeat: { value: new THREE.Vector2(1, 1) },
        uOffset: { value: new THREE.Vector2(0, 0) },
        uBorderColor: { value: new THREE.Color(PARALELO_COLORS[0]) },
        uBorderSize: { value: 0.04 },
        uBorderRadius: { value: 0.06 },
        uBgColor: { value: new THREE.Color(0x1a1a2e) },
        uDesaturate: { value: 0.0 },
      };

      const material = new THREE.ShaderMaterial({
        uniforms,
        vertexShader,
        fragmentShader,
        side: THREE.DoubleSide,
      });

      const card = new THREE.Mesh(
        new THREE.PlaneGeometry(cw, ch),
        material
      );
      card.position.set(x, yPos, z);
      card.rotation.y = -angle;
      card.userData = {
        index: i,
        baseAngle: angle,
        baseY: yPos,
        baseRadius: spiralRadius,
        borderColorUniform: uniforms.uBorderColor,
        desaturateUniform: uniforms.uDesaturate,
        completed: false,
      };

      this.group.add(card);
      this.cards.push(card);

      if (this.artworkUrls[i]) {
        textureLoader.load(this.artworkUrls[i], (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          uniforms.uTexture.value = tex;

          const imgAspect = tex.image.naturalWidth / tex.image.naturalHeight;
          const planeAspect = cw / ch;

          if (imgAspect > planeAspect) {
            uniforms.uRepeat.value.set(1, planeAspect / imgAspect);
            uniforms.uOffset.value.set(0, (1 - (planeAspect / imgAspect)) / 2);
          } else {
            uniforms.uRepeat.value.set(imgAspect / planeAspect, 1);
            uniforms.uOffset.value.set((1 - (imgAspect / planeAspect)) / 2, 0);
          }
        });
      }
    }
  }

  setRotation(degrees) {
    this.targetRotation = degrees;
  }

  resetRotation() {
    this.currentRotation = 0;
    this.targetRotation = 0;
    this._velocity = 0;
  }

  update(delta, elapsed) {
    const diff = this.targetRotation - this.currentRotation;
    this.currentRotation += diff * Math.min(1, 8 * delta);

    const count = this.cards.length;
    for (let i = 0; i < count; i++) {
      const card = this.cards[i];
      const data = card.userData;
      const cardAngle = data.baseAngle + THREE.MathUtils.degToRad(this.currentRotation);

      const r = data.baseRadius + Math.sin(cardAngle * 0.3 + elapsed * 0.2) * 0.06;
      card.position.x = r * Math.sin(cardAngle);
      card.position.z = r * Math.cos(cardAngle);
      card.position.y = data.baseY + Math.sin(cardAngle) * 0.6;
      card.rotation.y = -cardAngle;

      const colorUniform = card.userData.borderColorUniform;
      if (colorUniform) {
        if (data.completed) {
          colorUniform.value.setHex(0x444466);
        } else {
          const t = (elapsed * 0.4 + i * 0.33) % 3;
          const idxA = Math.floor(t);
          const idxB = (idxA + 1) % 3;
          const frac = t - idxA;
          this._colorA.setHex(PARALELO_COLORS[idxA]);
          this._colorB.setHex(PARALELO_COLORS[idxB]);
          this._colorA.lerp(this._colorB, frac);
          colorUniform.value.copy(this._colorA);
        }
      }
    }
  }

  applyCompletionState() {
    for (const card of this.cards) {
      const idx = card.userData.index;
      const completed = localStorage.getItem('experiencia_' + idx + '_complete') === 'true';
      card.userData.completed = completed;
      if (card.userData.desaturateUniform) {
        card.userData.desaturateUniform.value = completed ? 0.85 : 0.0;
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
      if (card.material.uniforms && card.material.uniforms.uTexture.value) {
        card.material.uniforms.uTexture.value.dispose();
      }
      card.material.dispose();
    }
    this.cards = [];
    this.sceneLights = [];
    this._clickCallbacks = [];
    this._scene = null;
  }
}
