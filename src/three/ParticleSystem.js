import * as THREE from 'three';

export class ParticleSystem {
  // 250 additive particles, drifting with sine-wave motion, brand colors (carousel_specification.ssd)
  constructor({ count = 250, spread = 6, colors = ['#00adc8', '#f49dd3', '#e7503b'] } = {}) {
    this.group = new THREE.Group();
    this.count = count;
    this.spread = spread;
    this.colors = colors;
    this.particles = null;
    this.velocities = [];
    this._basePositions = [];
  }

  addToScene(scene) {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(this.count * 3);
    const sizes = new Float32Array(this.count);
    const colorArray = new Float32Array(this.count * 3);

    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      positions[i3] = (Math.random() - 0.5) * this.spread;
      positions[i3 + 1] = (Math.random() - 0.5) * this.spread * 0.6;
      positions[i3 + 2] = (Math.random() - 0.5) * this.spread * 0.5 - 1;

      this._basePositions.push({
        x: positions[i3],
        y: positions[i3 + 1],
        z: positions[i3 + 2],
      });

      this.velocities.push({
        x: (Math.random() - 0.5) * 0.02,
        y: (Math.random() - 0.5) * 0.01,
        z: (Math.random() - 0.5) * 0.02,
      });

      sizes[i] = 0.02 + Math.random() * 0.06;

      const color = new THREE.Color(this.colors[i % this.colors.length]);
      colorArray[i3] = color.r;
      colorArray[i3 + 1] = color.g;
      colorArray[i3 + 2] = color.b;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));

    const material = new THREE.PointsMaterial({
      size: 0.04,
      vertexColors: true,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.particles = new THREE.Points(geometry, material);
    this.group.add(this.particles);
    scene.add(this.group);
  }

  removeFromScene(scene) {
    scene.remove(this.group);
    if (this.particles) {
      this.particles.geometry.dispose();
      this.particles.material.dispose();
    }
    this.particles = null;
  }

  update(delta, elapsed) {
    if (!this.particles) return;

    const positions = this.particles.geometry.attributes.position.array;

    for (let i = 0; i < this.count; i++) {
      const i3 = i * 3;
      positions[i3] += this.velocities[i].x + Math.sin(elapsed * 0.1 + i) * 0.002;
      positions[i3 + 1] += this.velocities[i].y + Math.sin(elapsed * 0.08 + i * 0.7) * 0.001;
      positions[i3 + 2] += this.velocities[i].z + Math.cos(elapsed * 0.12 + i * 1.3) * 0.002;

      if (Math.abs(positions[i3] - this._basePositions[i].x) > this.spread * 0.5) {
        positions[i3] = this._basePositions[i].x;
      }
      if (Math.abs(positions[i3 + 1] - this._basePositions[i].y) > this.spread * 0.3) {
        positions[i3 + 1] = this._basePositions[i].y;
      }
      if (Math.abs(positions[i3 + 2] - this._basePositions[i].z) > this.spread * 0.25) {
        positions[i3 + 2] = this._basePositions[i].z;
      }
    }

    this.particles.geometry.attributes.position.needsUpdate = true;

    this.particles.material.opacity = 0.35 + Math.sin(elapsed * 0.05) * 0.15;
  }

  destroy() {
    if (this.particles) {
      this.particles.geometry.dispose();
      this.particles.material.dispose();
    }
    this.particles = null;
    this.velocities = [];
    this._basePositions = [];
  }
}
