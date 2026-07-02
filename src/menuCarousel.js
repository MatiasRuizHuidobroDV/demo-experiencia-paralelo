export class MenuCarousel {
  constructor(artworkUrls = []) {
    this.section = document.getElementById('menu-carousel-section');
    this.canvas = document.getElementById('neon-tree-canvas');
    this.bgVideo = document.getElementById('menu-background-video');
    this.carousel = document.querySelector('.carousel-3d');
    this.items = document.querySelectorAll('.carousel-item');

    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.scrollProgress = 0;
    this.currentRotation = 0;
    this.itemCount = this.items.length;
    this.artworkUrls = artworkUrls;

    this.items.forEach((item, index) => {
      if (this.artworkUrls[index]) {
        item.style.backgroundImage = `url('${this.artworkUrls[index]}')`;
        item.style.backgroundSize = 'cover';
        item.style.backgroundPosition = 'center';
      }
    });

    if (this.section) {
      this.section.classList.add('hidden');
    }

    this._scrollListenerAttached = false;
    this._animationFrame = null;
    this._bgVideoLoaded = false;
    this.carouselInner = document.getElementById('menuCarouselSectionInner');
    this._normalizedTarget = 0;

    if (this.canvas && this.ctx) {
      this.setupCanvas();
      this.animateNeonTree();
    }
  }

  setupCanvas() {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = window.innerWidth * dpr;
    this.canvas.height = window.innerHeight * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    window.addEventListener('resize', () => this.resizeCanvas());
  }

  resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = window.innerWidth * dpr;
    this.canvas.height = window.innerHeight * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  getItemAngle(index) {
    return (360 / this.itemCount) * index;
  }

  updateTransforms(rotation) {
    if (!this.carousel || !this.items.length) {
      return;
    }

    const radius = 220;

    this.carousel.style.transform = `rotateY(${-rotation}deg)`;

    this.items.forEach((item, index) => {
      const angle = this.getItemAngle(index);
      const radians = angle * Math.PI / 180;
      const spiralY = Math.sin(radians) * 120;

      const relativeAngle = ((angle - rotation % 360) + 360) % 360;
      const itemZ = Math.cos(relativeAngle * Math.PI / 180) * radius;
      const normalizedZ = itemZ / radius;
      const scale = 1.0 + normalizedZ * 0.4;

      const distFromCenter = Math.min(
        Math.abs((angle - rotation % 360 + 540) % 360 - 180),
        180
      );

      const isFront = distFromCenter < 45;

      item.style.transform = `
        rotateY(${angle}deg)
        translateZ(${radius}px)
        translateY(${spiralY}px)
        scale(${scale})
      `;

      const baseOpacity = 1 - distFromCenter / 180 * 0.35;
      item.style.opacity = Math.max(0.55, baseOpacity);
      item.classList.toggle('selected', isFront);
    });
  }

  attachScrollListener() {
    if (!this.section || !this.carouselInner) {
      return;
    }

    this._rotationEase = 0.12;

    console.log('[carousel] scroll listener attached to', this.section.id);

    this.section.addEventListener('scroll', () => this.handleSectionScroll(), { passive: true });

    this._scrollListenerAttached = true;

    console.log('[carousel] DOM dimensions:', {
      sectionClientH: this.section.clientHeight,
      carouselInnerTop: this.carouselInner.offsetTop,
      carouselInnerH: this.carouselInner.offsetHeight,
      wrapperH: this.carouselInner.querySelector('.carousel-3d-wrapper')?.offsetHeight,
      carousel3dH: this.carouselInner.querySelector('.carousel-3d')?.offsetHeight,
    });
  }

  handleSectionScroll() {
    if (!this.section || !this.carouselInner) return;

    const containerHeight = this.section.clientHeight;
    const sectionTop = this.carouselInner.offsetTop;
    const sectionHeight = this.carouselInner.offsetHeight;
    const scrollTop = this.section.scrollTop;

    console.log('[carousel scroll]', {
      scrollTop,
      sectionTop,
      sectionHeight,
      containerHeight,
      target: this._targetRotation.toFixed(1),
      current: this.currentRotation.toFixed(1),
    });

    const scrollStart = sectionTop;
    const scrollEnd = sectionTop + sectionHeight - containerHeight;
    const range = scrollEnd - scrollStart;

    if (range <= 0) {
      console.warn('[carousel] bad scroll range', { scrollStart, scrollEnd, range });
      return;
    }

    const progress = Math.max(0, Math.min(1, (scrollTop - scrollStart) / range));
    this._targetRotation = progress * 360;
  }

  show() {
    if (!this.section) {
      return;
    }

    this.section.classList.remove('hidden');
    this.section.scrollTop = 0;
    this.scrollProgress = 0;
    this.currentRotation = 0;
    this._targetRotation = 0;
    this.updateTransforms(0);

    console.log('[carousel] show() called. carousel DOM?',
      !!this.carousel,
      'items?', this.items.length,
      'section?', !!this.section,
      'raf running?', !!this._rotationFrame);

    if (!this._scrollListenerAttached) {
      this.attachScrollListener();
    }

    if (!this._rotationFrame) {
      this.animateRotation();
    }

    if (this.bgVideo) {
      if (!this._bgVideoLoaded) {
        this.bgVideo.src = new URL('./video/BackgroundMenu.mp4', import.meta.url).href;
        this._bgVideoLoaded = true;
      }
      this.bgVideo.play().catch(() => {});
    }
  }

  hide() {
    if (this.section) {
      this.section.classList.add('hidden');
    }
    if (this._rotationFrame) {
      cancelAnimationFrame(this._rotationFrame);
      this._rotationFrame = null;
    }

    if (this.bgVideo) {
      this.bgVideo.pause();
      this.bgVideo.currentTime = 0;
    }
  }

  animateRotation() {
    if (!this.section) {
      return;
    }

    const ease = this._rotationEase || 0.16;
    let diff = this._targetRotation - this.currentRotation;

    // Shortest-path wrap that is safe for any integer value in JS
    diff = ((diff % 360) + 540) % 360 - 180;

    if (Math.abs(diff) > 0.05) {
      this.currentRotation += diff * ease;
      this.updateTransforms(this.currentRotation);
    } else if (Math.abs(diff) > 0.001) {
      this.currentRotation = this._targetRotation;
      this.updateTransforms(this.currentRotation);
    }

    this._rotationFrame = requestAnimationFrame(() => this.animateRotation());
  }

  debugSpin() {
    if (!this.section || !this.carousel) return;

    const t = Date.now() / 1000;
    this.currentRotation = t * 45;
    this.updateTransforms(this.currentRotation);
    requestAnimationFrame(() => this.debugSpin());
  }

  getFrontIndex() {
    const normalized = ((this.currentRotation % 360) + 360) % 360;
    const segment = 360 / this.itemCount;
    const raw = Math.round(normalized / segment) % this.itemCount;
    return (this.itemCount - raw) % this.itemCount;
  }

  animateNeonTree() {
    if (!this.ctx || !this.canvas) {
      return;
    }

    const w = this.canvas.width / (window.devicePixelRatio || 1);
    const h = this.canvas.height / (window.devicePixelRatio || 1);

    this.ctx.clearRect(0, 0, w, h);

    const centerX = w / 2;
    const topY = 90;
    const bottomY = h - 140;
    const trunkHeight = bottomY - topY;
    const time = Date.now();
    const wobble = Math.sin(time / 800) * 6;

    const drawGlow = (color, blur, fn) => {
      this.ctx.shadowColor = color;
      this.ctx.shadowBlur = blur;
      fn();
    };

    const energyFlow = (t, limit, speed) =>
      Math.max(0, Math.sin(t / speed) * 0.5 + 0.5) * limit;

    // Main trunk with pulsing glow + energy pulse traveling up/down
    const trunkOpacity = 0.65 + Math.sin(time / 520) * 0.25;
    const energyY = topY + ((time / 8) % trunkHeight);
    drawGlow('rgba(0, 173, 200, 0.9)', 24, () => {
      this.ctx.strokeStyle = `rgba(0, 173, 200, ${trunkOpacity})`;
      this.ctx.lineWidth = 5;
      this.ctx.beginPath();
      this.ctx.moveTo(centerX + wobble * 0.3, topY);
      this.ctx.lineTo(centerX - wobble * 0.3, bottomY);
      this.ctx.stroke();
    });

    // Bright energy pulse on trunk
    drawGlow('rgba(0, 255, 240, 0.9)', 18, () => {
      const t = ((energyY - topY) / trunkHeight);
      const pulseOpacity = Math.sin(t * Math.PI) * 0.8;
      this.ctx.strokeStyle = `rgba(0, 255, 240, ${pulseOpacity})`;
      this.ctx.lineWidth = 3;
      this.ctx.beginPath();
      this.ctx.moveTo(centerX + wobble * 0.3, energyY - 12);
      this.ctx.lineTo(centerX - wobble * 0.3, energyY + 12);
      this.ctx.stroke();
    });

    // Richer branch layout: 7 rows, 4-5 branches each
    const branchRows = [
      { y: topY + 90,  heightFactor: 0.22, spread: 0.55, angleBase: -0.5,  count: 4 },
      { y: topY + 160, heightFactor: 0.32, spread: 0.65, angleBase: -0.55, count: 5 },
      { y: topY + 240, heightFactor: 0.28, spread: 0.7,  angleBase: 0.45,  count: 4 },
      { y: topY + 320, heightFactor: 0.35, spread: 0.75, angleBase: -0.6,  count: 5 },
      { y: topY + 400, heightFactor: 0.25, spread: 0.6,  angleBase: 0.5,   count: 4 },
      { y: bottomY - 260, heightFactor: 0.30, spread: 0.72, angleBase: -0.5, count: 5 },
      { y: bottomY - 160, heightFactor: 0.22, spread: 0.6,  angleBase: 0.55,  count: 4 },
    ];

    const trunkMid = (topY + bottomY) / 2;

    branchRows.forEach((row, rowIndex) => {
      const sway = Math.sin(time / 900 + rowIndex) * (4 + rowIndex * 1.2);
      const rowSpread = (h * row.spread);

      for (let i = 0; i < row.count; i++) {
        const t = row.count === 1 ? 0 : i / (row.count - 1);
        const side = i % 2 === 0 ? -1 : 1;
        const offsetFromCenter = (t - 0.5) * rowSpread;
        const angle = side * (row.angleBase + t * 1.1);
        const branchLen = trunkHeight * row.heightFactor * (0.75 + Math.sin(time / 620 + i) * 0.2);
        const startX = centerX + offsetFromCenter * 0.25;
        const startY = row.y;

        const endX = startX + Math.cos(angle) * branchLen * side + sway * side;
        const endY = startY - Math.abs(Math.sin(angle)) * branchLen;
        const ctrlX = startX + Math.cos(angle) * branchLen * 0.5 * side + sway * 0.5 * side;
        const ctrlY = startY - Math.abs(Math.sin(angle)) * branchLen * 0.5;
        const opacity = 0.6 + Math.sin(time / 700 + i + rowIndex) * 0.25;
        const hue = i % 3;

        // Branch glow
        const branchColor = hue === 0
          ? `rgba(231, 80, 59, ${opacity})`
          : hue === 1
            ? `rgba(249, 190, 52, ${opacity})`
            : `rgba(0, 173, 200, ${opacity})`;

        drawGlow(branchColor, 14 + i * 2, () => {
          this.ctx.strokeStyle = branchColor;
          this.ctx.lineWidth = 2.5;
          this.ctx.beginPath();
          this.ctx.moveTo(startX, startY);
          this.ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
          this.ctx.stroke();
        });

        // Sub-twig / leaf cluster at tip
        if (Math.abs(endY - row.y) > 20) {
          drawGlow('rgba(249, 190, 52, 0.85)', 18, () => {
            const leafSize = 5 + Math.sin(time / 400 + i) * 2.5;
            this.ctx.fillStyle = `rgba(249, 190, 52, ${0.65 + Math.sin(time / 420 + i) * 0.3})`;
            this.ctx.beginPath();
            this.ctx.arc(endX, endY, leafSize, 0, Math.PI * 2);
            this.ctx.fill();

            this.ctx.beginPath();
            this.ctx.arc(endX + 6, endY - 4, leafSize * 0.7, 0, Math.PI * 2);
            this.ctx.fill();
          });
        }
      }
    });

    // Trunk nodes with staggered pulsing
    const nodeDefs = [
      { y: topY, size: 12, phase: 0 },
      { y: topY + 160, size: 9, phase: 1.2 },
      { y: topY + 320, size: 9, phase: 2.4 },
      { y: trunkMid, size: 11, phase: 3.6 },
      { y: bottomY - 200, size: 9, phase: 4.8 },
      { y: bottomY - 60, size: 10, phase: 6.0 },
      { y: bottomY, size: 12, phase: 7.2 },
    ];

    drawGlow('rgba(0, 173, 200, 0.9)', 32, () => {
      nodeDefs.forEach(({ y, size, phase }) => {
        const pulse = 0.75 + Math.sin(time / 380 + phase) * 0.25;
        this.ctx.fillStyle = `rgba(0, 173, 200, ${pulse})`;
        this.ctx.beginPath();
        this.ctx.arc(centerX + wobble * 0.15, y, size, 0, Math.PI * 2);
        this.ctx.fill();
      });
    });

    // Floating spark particles
    for (let s = 0; s < 14; s++) {
      const sx = centerX + Math.sin(time / 700 + s * 1.3) * (w * 0.3);
      const sy = topY + ((time / 600 + s * 50) % trunkHeight);
      const alpha = Math.max(0, Math.sin(time / 350 + s) * 0.6);
      drawGlow('rgba(0, 255, 240, 0.7)', 10, () => {
        this.ctx.fillStyle = `rgba(0, 255, 240, ${alpha})`;
        this.ctx.beginPath();
        this.ctx.arc(sx, sy, 1.4, 0, Math.PI * 2);
        this.ctx.fill();
      });
    }

    this.ctx.shadowBlur = 0;
    this._animationFrame = requestAnimationFrame(() => this.animateNeonTree());
  }

  destroy() {
    if (this._animationFrame) {
      cancelAnimationFrame(this._animationFrame);
    }
  }
}
