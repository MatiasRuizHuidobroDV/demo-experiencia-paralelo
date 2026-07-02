import * as THREE from 'three';

export class NeonTree3D {
  constructor() {
    this.group = new THREE.Group();
    this._meshes = [];
  }

  addToScene(scene) {
    scene.add(this.group);
    this._buildTree();
  }

  removeFromScene(scene) {
    scene.remove(this.group);
    for (const m of this._meshes) {
      m.geometry.dispose();
      if (Array.isArray(m.material)) m.material.forEach(mat => mat.dispose());
      else m.material.dispose();
    }
    this._meshes = [];
  }

  _buildTree() {
    const trunkPoints = [
      new THREE.Vector3(0, -2.0, 0),
      new THREE.Vector3(0.03, -1.5, 0.04),
      new THREE.Vector3(-0.02, -1.0, -0.03),
      new THREE.Vector3(0.04, -0.5, 0.02),
      new THREE.Vector3(-0.01, 0.0, -0.02),
      new THREE.Vector3(0.02, 0.5, 0.03),
      new THREE.Vector3(-0.03, 1.0, -0.01),
      new THREE.Vector3(0.01, 1.5, 0.02),
      new THREE.Vector3(0, 2.0, 0),
    ];

    const trunkCurve = new THREE.CatmullRomCurve3(trunkPoints);
    const trunkGeo = new THREE.TubeGeometry(trunkCurve, 16, 0.04, 8, false);
    const trunkMat = new THREE.MeshBasicMaterial({
      color: 0x00adc8,
      transparent: true,
      opacity: 0.7,
    });
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    this.group.add(trunk);
    this._meshes.push(trunk);

    const trunkGlowMat = new THREE.MeshBasicMaterial({
      color: 0x00ffff,
      transparent: true,
      opacity: 0.15,
    });
    const trunkGlow = new THREE.Mesh(
      new THREE.TubeGeometry(trunkCurve, 16, 0.1, 8, false),
      trunkGlowMat
    );
    this.group.add(trunkGlow);
    this._meshes.push(trunkGlow);

    const branches = [
      { start: 0.2, angle: -0.5, length: 0.7, side: -1 },
      { start: 0.6, angle: 0.4, length: 0.9, side: 1 },
      { start: 0.9, angle: -0.6, length: 0.65, side: -1 },
      { start: 1.2, angle: 0.5, length: 0.8, side: 1 },
      { start: 1.5, angle: -0.4, length: 0.6, side: -1 },
      { start: 1.8, angle: 0.3, length: 0.5, side: 1 },
    ];

    const branchColors = [0xe7503b, 0xf9be34, 0x00adc8];

    for (let b = 0; b < branches.length; b++) {
      const { start, angle, length, side } = branches[b];
      const t = (start + 2) / 4;
      const basePoint = trunkCurve.getPoint(t);
      const tangent = trunkCurve.getTangent(t);

      const endX = basePoint.x + Math.cos(angle) * length * side;
      const endY = basePoint.y + Math.sin(Math.abs(angle)) * length * 0.7;

      const branchPoints = [
        new THREE.Vector3(basePoint.x, basePoint.y, basePoint.z),
        new THREE.Vector3(
          basePoint.x + (endX - basePoint.x) * 0.5,
          basePoint.y + (endY - basePoint.y) * 0.6,
          (Math.random() - 0.5) * 0.1
        ),
        new THREE.Vector3(endX, endY, (Math.random() - 0.5) * 0.1),
      ];

      const branchCurve = new THREE.CatmullRomCurve3(branchPoints);
      const color = branchColors[b % branchColors.length];

      const branchMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.6,
      });
      const branch = new THREE.Mesh(
        new THREE.TubeGeometry(branchCurve, 8, 0.015, 4, false),
        branchMat
      );
      this.group.add(branch);
      this._meshes.push(branch);

      const glowMat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.1,
      });
      const branchGlow = new THREE.Mesh(
        new THREE.TubeGeometry(branchCurve, 8, 0.04, 4, false),
        glowMat
      );
      this.group.add(branchGlow);
      this._meshes.push(branchGlow);

      const leafMat = new THREE.MeshBasicMaterial({
        color: 0xf9be34,
        transparent: true,
        opacity: 0.4,
      });
      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.04 + Math.random() * 0.03, 8, 8),
        leafMat
      );
      leaf.position.set(endX, endY, (Math.random() - 0.5) * 0.1);
      this.group.add(leaf);
      this._meshes.push(leaf);
    }

    this._energyPulse = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.9 })
    );
    this._energyPulse.position.copy(trunkPoints[0]);
    this.group.add(this._energyPulse);
  }

  update(delta, elapsed) {
    const trunk = this._meshes[0];
    if (trunk) {
      const wobble = Math.sin(elapsed * 0.8) * 0.02;
      trunk.rotation.z = wobble;
    }

    if (this._energyPulse) {
      const t = (elapsed * 0.3) % 1;
      const y = -2 + t * 4;
      this._energyPulse.position.y = y;
      this._energyPulse.material.opacity = 0.4 + Math.sin(t * Math.PI) * 0.5;
      const s = 1 + Math.sin(t * Math.PI) * 0.5;
      this._energyPulse.scale.set(s, s, s);
    }
  }

  destroy() {
    for (const m of this._meshes) {
      m.geometry.dispose();
      if (Array.isArray(m.material)) m.material.forEach(mat => mat.dispose());
      else m.material.dispose();
    }
    this._meshes = [];
  }
}
