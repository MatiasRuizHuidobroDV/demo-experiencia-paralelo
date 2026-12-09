import * as THREE from 'three';

// Soft glowing particles with individual lifetimes. Each particle fades in,
// drifts across most of the visible screen, fades out, and respawns elsewhere.
export class ParticleSystem {
  constructor({
    count = 400,
    halfWidth = 12,
    halfHeight = 7,
    depth = -1,
    minLife = 6,
    maxLife = 14,
    speed = 0.35,
    colors = ['#00adc8', '#f49dd3', '#e7503b'],
  } = {}) {
    this.group = new THREE.Group();
    this.count = count;
    this.halfWidth = halfWidth;
    this.halfHeight = halfHeight;
    this.depth = depth;
    this.minLife = minLife;
    this.maxLife = maxLife;
    this.speed = speed;
    this.colors = colors;
    this.points = null;
    this._state = [];
    this._time = 0;
  }

  _spawn(i, randomAge) {
    const s = this._state[i];
    const p = this.points.geometry.attributes.position.array;
    const i3 = i * 3;
    p[i3] = (Math.random() * 2 - 1) * this.halfWidth;
    p[i3 + 1] = (Math.random() * 2 - 1) * this.halfHeight;
    p[i3 + 2] = this.depth + (Math.random() - 0.5) * 2;

    const angle = Math.random() * Math.PI * 2;
    const v = this.speed * (0.5 + Math.random() * 0.8);
    s.vx = Math.cos(angle) * v;
    s.vy = Math.sin(angle) * v;
    s.life = this.minLife + Math.random() * (this.maxLife - this.minLife);
    s.age = randomAge ? Math.random() * s.life : 0;
    s.phase = Math.random() * Math.PI * 2;
  }

  addToScene(scene) {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(this.count * 3);
    const sizes = new Float32Array(this.count);
    const alphas = new Float32Array(this.count);
    const colorArray = new Float32Array(this.count * 3);

    for (let i = 0; i < this.count; i++) {
      sizes[i] = 0.12 + Math.random() * 0.22;
      const color = new THREE.Color(this.colors[i % this.colors.length]);
      colorArray[i * 3] = color.r;
      colorArray[i * 3 + 1] = color.g;
      colorArray[i * 3 + 2] = color.b;
      this._state.push({});
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('alpha', new THREE.BufferAttribute(alphas, 1));
    geometry.setAttribute('particleColor', new THREE.BufferAttribute(colorArray, 3));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uScale: { value: 1 },
        uOpacity: { value: 0.9 },
      },
      vertexShader: /* glsl */ `
        attribute float size;
        attribute float alpha;
        attribute vec3 particleColor;
        uniform float uScale;
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          vAlpha = alpha;
          vColor = particleColor;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying float vAlpha;
        varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          float glow = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(vColor, glow * vAlpha * uOpacity);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.points = new THREE.Points(geometry, material);
    this.group.add(this.points);
    scene.add(this.group);

    for (let i = 0; i < this.count; i++) this._spawn(i, true);
    geometry.attributes.position.needsUpdate = true;
  }

  removeFromScene(scene) {
    scene.remove(this.group);
    if (this.points) {
      this.points.geometry.dispose();
      this.points.material.dispose();
    }
    this.points = null;
  }

  update(delta, elapsed) {
    if (!this.points) return;

    const dt = Math.min(delta, 1 / 30);
    this._time += dt;

    // Keep point size in screen pixels: three.js uses height/2 as the scale factor.
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.points.material.uniforms.uScale.value = (window.innerHeight * pixelRatio) / 2;

    const geometry = this.points.geometry;
    const positions = geometry.attributes.position.array;
    const alphas = geometry.attributes.alpha.array;

    for (let i = 0; i < this.count; i++) {
      const s = this._state[i];
      s.age += dt;
      if (s.age >= s.life) {
        this._spawn(i, false);
      }

      const i3 = i * 3;
      const wobble = Math.sin(this._time * 0.6 + s.phase) * 0.12;
      positions[i3] += (s.vx + wobble * 0.5) * dt;
      positions[i3 + 1] += (s.vy + wobble) * dt;

      // Wrap around the visible area so particles keep crossing the screen.
      if (positions[i3] > this.halfWidth) positions[i3] = -this.halfWidth;
      else if (positions[i3] < -this.halfWidth) positions[i3] = this.halfWidth;
      if (positions[i3 + 1] > this.halfHeight) positions[i3 + 1] = -this.halfHeight;
      else if (positions[i3 + 1] < -this.halfHeight) positions[i3 + 1] = this.halfHeight;

      // Smooth fade in and out over each particle's life.
      const t = s.age / s.life;
      alphas[i] = Math.sin(Math.PI * Math.min(Math.max(t, 0), 1));
    }

    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.alpha.needsUpdate = true;

    this.points.material.uniforms.uOpacity.value = 0.75 + Math.sin(elapsed * 0.05) * 0.2;
  }

  destroy() {
    if (this.points) {
      this.points.geometry.dispose();
      this.points.material.dispose();
    }
    this.points = null;
    this._state = [];
  }
}
