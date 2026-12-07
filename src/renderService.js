// Canvas 2D renderer for the Kandinsky-style composition (see compositionService.js).
// Fully deterministic: grain uses a seeded PRNG stored in the composition.
import { clamp, addOpacity, sampleCatmullRom } from './utils.js';
import { mulberry32 } from './behaviorAnalysis.js';

/** Back-to-front drawing order. The flashback and build animation use it too. */
export const LAYER_ORDER = [
  'ground', 'fields', 'grids', 'circles', 'planes', 'arcs', 'lines',
  'gesture', 'halos', 'zigzags', 'details', 'logo', 'grain'
];

export function renderComposition(ctx, composition) {
  LAYER_ORDER.forEach((layer) => drawLayer(ctx, composition, layer, 1));
  if (composition.originMarker) drawOriginMarker(ctx, composition.originMarker);
}

/**
 * Draw one layer. `progress` 0..1 reveals its elements one after another, each fading in.
 */
export function drawLayer(ctx, composition, layer, progress = 1) {
  if (progress <= 0) return;
  const c = composition;
  switch (layer) {
    case 'ground': return drawGround(ctx, c, progress);
    case 'fields': return eachRevealed(c.fields, progress, (f, a) => drawField(ctx, f, a));
    case 'grids': return eachRevealed(c.grids, progress, (g, a) => drawGrid(ctx, g, a));
    case 'circles': return eachRevealed(c.circles, progress, (s, a) => drawConcentric(ctx, s, a, c.palette));
    case 'planes': return eachRevealed(c.planes, progress, (p, a) => drawPlane(ctx, p, a, c.palette));
    case 'arcs': return eachRevealed(c.arcs, progress, (s, a) => drawArc(ctx, s, a, c.palette));
    case 'lines': return eachRevealed(c.lines, progress, (l, a) => drawStraightLine(ctx, l, a, c.palette));
    case 'gesture': return c.gesture ? drawGesture(ctx, c.gesture, progress) : undefined;
    case 'halos': return eachRevealed(c.halos, progress, (h, a) => drawHalo(ctx, h, a, c.palette));
    case 'zigzags': return eachRevealed(c.zigzags, progress, (z, a) => drawZigzag(ctx, z, a, c.palette));
    case 'details': return eachRevealed(c.details, progress, (d, a) => drawDetail(ctx, d, a, c.palette));
    case 'logo': return eachRevealed(c.logoMotifs, progress, (m, a) => drawLogoMotif(ctx, m, a));
    case 'grain': return drawGrain(ctx, c, progress);
    default: return undefined;
  }
}

function eachRevealed(items, progress, draw) {
  if (!items || !items.length) return;
  const shown = progress * items.length;
  for (let i = 0; i < items.length; i += 1) {
    const fade = clamp(shown - i, 0, 1);
    if (fade <= 0) break;
    draw(items[i], fade);
  }
}

/**
 * Animate the painting being built, layer by layer.
 * Returns a cancel function. `onDone` fires once the final frame is drawn.
 */
export function animateBuildComposition(ctx, composition, _palette, { duration = 2800, onDone } = {}) {
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let active = true;
  if (reduced) {
    renderComposition(ctx, composition);
    if (onDone) onDone();
    return () => { active = false; };
  }

  const start = performance.now();
  const slots = LAYER_ORDER.length;
  const frame = (now) => {
    if (!active) return;
    const t = clamp((now - start) / duration, 0, 1);
    ctx.clearRect(0, 0, composition.width, composition.height);
    LAYER_ORDER.forEach((layer, index) => {
      // layers overlap: each starts a bit before the previous one ends
      const begin = (index / slots) * 0.8;
      const local = clamp((t - begin) / 0.28, 0, 1);
      drawLayer(ctx, composition, layer, layer === 'ground' ? 1 : easeOut(local));
    });
    if (t < 1) {
      requestAnimationFrame(frame);
    } else {
      renderComposition(ctx, composition);
      if (onDone) onDone();
    }
  };
  requestAnimationFrame(frame);
  return () => { active = false; };
}

function easeOut(t) {
  return 1 - Math.pow(1 - t, 3);
}

// ---- layers --------------------------------------------------------------

function drawGround(ctx, c) {
  const { width, height, palette } = c;
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, palette.background);
  gradient.addColorStop(1, palette.backgroundSoft);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  // soft vignette like aged canvas
  const vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.35, width / 2, height / 2, Math.max(width, height) * 0.75);
  vignette.addColorStop(0, 'rgba(60, 40, 20, 0)');
  vignette.addColorStop(1, 'rgba(60, 40, 20, 0.12)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function drawField(ctx, field, fade) {
  ctx.save();
  const gradient = ctx.createRadialGradient(field.x, field.y, 0, field.x, field.y, field.r);
  gradient.addColorStop(0, addOpacity(field.color, field.alpha * fade));
  gradient.addColorStop(0.6, addOpacity(field.color, field.alpha * 0.5 * fade));
  gradient.addColorStop(1, addOpacity(field.color, 0));
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(field.x, field.y, field.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGrid(ctx, grid, fade) {
  ctx.save();
  ctx.translate(grid.x, grid.y);
  ctx.rotate(grid.rotation);
  ctx.globalAlpha = 0.92 * fade;
  const w = grid.cols * grid.cell;
  const h = grid.rows * grid.cell;
  ctx.fillStyle = grid.gapColor;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  for (let r = 0; r < grid.rows; r += 1) {
    for (let col = 0; col < grid.cols; col += 1) {
      ctx.fillStyle = grid.colors[(r + col) % 2];
      ctx.fillRect(-w / 2 + col * grid.cell, -h / 2 + r * grid.cell, grid.cell, grid.cell);
    }
  }
  ctx.globalAlpha = fade;
  ctx.strokeStyle = 'hsl(240, 8%, 8%)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.restore();
}

function drawConcentric(ctx, circle, fade, palette) {
  ctx.save();
  // glow halo behind the rings
  const glow = ctx.createRadialGradient(circle.x, circle.y, circle.r * 0.8, circle.x, circle.y, circle.r * 1.7);
  glow.addColorStop(0, addOpacity(circle.glow, 0.45 * fade));
  glow.addColorStop(1, addOpacity(circle.glow, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(circle.x, circle.y, circle.r * 1.7, 0, Math.PI * 2);
  ctx.fill();

  const scale = 0.6 + 0.4 * fade;
  ctx.globalAlpha = fade;
  circle.rings.forEach((ring) => {
    ctx.fillStyle = ring.color;
    ctx.beginPath();
    ctx.arc(circle.x, circle.y, ring.r * scale, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = circle.core;
  ctx.beginPath();
  ctx.arc(circle.x, circle.y, circle.r * 0.14 * scale, 0, Math.PI * 2);
  ctx.fill();

  if (circle.outline) {
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = clamp(circle.r * 0.018, 1, 3);
    ctx.beginPath();
    ctx.arc(circle.x, circle.y, circle.r * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Plane outline in local coordinates (shared with the SVG exporter). */
export function planePath(plane) {
  const s = plane.size;
  if (plane.type === 'wedge') {
    const half = s * plane.aspect;
    return [[s / 2, 0], [-s / 2, -half], [-s / 2, half]];
  }
  if (plane.type === 'quad') {
    const h = s * plane.aspect;
    const k = s * plane.skew;
    return [[-s / 2 + k, -h / 2], [s / 2 + k, -h / 2], [s / 2 - k, h / 2], [-s / 2 - k, h / 2]];
  }
  return null; // semicircle
}

function drawPlane(ctx, plane, fade, palette) {
  ctx.save();
  ctx.translate(plane.x, plane.y);
  ctx.rotate(plane.rotation);
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = plane.alpha * fade;
  ctx.fillStyle = plane.color;
  ctx.beginPath();
  const pts = planePath(plane);
  if (pts) {
    ctx.moveTo(pts[0][0], pts[0][1]);
    pts.slice(1).forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
  } else {
    ctx.arc(0, 0, plane.size / 2, Math.PI, 0);
    ctx.closePath();
  }
  ctx.fill();
  if (plane.outline) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = fade;
    ctx.strokeStyle = palette.ink;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  ctx.restore();
}

function drawArc(ctx, arc, fade, palette) {
  ctx.save();
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = arc.width;
  ctx.lineCap = 'round';
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(arc.x, arc.y, arc.r, arc.start, arc.start + (arc.end - arc.start) * fade);
  ctx.stroke();
  ctx.restore();
}

/** Perpendicular offsets for parallel line copies (shared with the SVG exporter). */
export function lineCopies(line) {
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  return Array.from({ length: line.parallel }, (_, i) => {
    const o = (i - (line.parallel - 1) / 2) * line.spacing;
    return { x1: line.x1 + nx * o, y1: line.y1 + ny * o, x2: line.x2 + nx * o, y2: line.y2 + ny * o };
  });
}

function drawStraightLine(ctx, line, fade, palette) {
  ctx.save();
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = line.width;
  ctx.lineCap = 'butt';
  ctx.globalAlpha = 0.92;
  lineCopies(line).forEach((seg) => {
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x1 + (seg.x2 - seg.x1) * fade, seg.y1 + (seg.y2 - seg.y1) * fade);
    ctx.stroke();
  });
  ctx.restore();
}

/** Smoothed gesture points (shared with flashback + SVG). */
export function gesturePoints(gesture) {
  return sampleCatmullRom(gesture.points, Math.max(60, gesture.points.length * 4));
}

export function offsetPolyline(points, offset) {
  return points.map((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: p.x - ((b.y - a.y) / len) * offset, y: p.y + ((b.x - a.x) / len) * offset };
  });
}

function drawGesture(ctx, gesture, progress) {
  const all = gesturePoints(gesture);
  const count = Math.max(2, Math.floor(all.length * progress));
  const pts = all.slice(0, count);

  ctx.save();
  // colour band riding beside the line
  const band = offsetPolyline(pts, gesture.bandOffset);
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = 0.75;
  ctx.strokeStyle = gesture.band;
  ctx.lineWidth = gesture.bandWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  band.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.stroke();

  // calligraphic ink line: thick in the middle, tapering at both ends
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.strokeStyle = gesture.color;
  ctx.lineCap = 'round';
  for (let i = 1; i < pts.length; i += 1) {
    const t = i / (all.length - 1);
    ctx.lineWidth = gesture.width * (0.25 + 0.75 * Math.sin(Math.PI * t));
    ctx.beginPath();
    ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
    ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHalo(ctx, halo, fade, palette) {
  ctx.save();
  const glow = ctx.createRadialGradient(halo.x, halo.y, halo.r * 0.6, halo.x, halo.y, halo.r * 2.6);
  glow.addColorStop(0, addOpacity(halo.glow, 0.55 * fade));
  glow.addColorStop(1, addOpacity(halo.glow, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(halo.x, halo.y, halo.r * 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = fade;
  ctx.fillStyle = halo.color;
  ctx.beginPath();
  ctx.arc(halo.x, halo.y, halo.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

/** Zigzag points in local coordinates (shared with the SVG exporter). */
export function zigzagPoints(z) {
  const pts = [];
  for (let i = 0; i <= z.teeth; i += 1) {
    pts.push([-z.length / 2 + (i / z.teeth) * z.length, i % 2 ? z.amplitude : -z.amplitude]);
  }
  return pts;
}

function drawZigzag(ctx, z, fade, palette) {
  ctx.save();
  ctx.translate(z.x, z.y);
  ctx.rotate(z.rotation);
  ctx.globalAlpha = fade;
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = z.width;
  ctx.lineJoin = 'miter';
  ctx.beginPath();
  zigzagPoints(z).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.restore();
}

function drawDetail(ctx, d, fade, palette) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.rotation);
  ctx.globalAlpha = fade;
  ctx.fillStyle = d.color;
  ctx.strokeStyle = d.type === 'cross' || d.type === 'ring' ? d.color : palette.ink;
  ctx.lineWidth = d.type === 'cross' ? Math.max(1.2, d.size * 0.25) : 1;
  ctx.beginPath();
  if (d.type === 'dot') {
    ctx.arc(0, 0, d.size * 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (d.type === 'square') {
    ctx.rect(-d.size / 2, -d.size / 2, d.size, d.size);
    ctx.fill();
  } else if (d.type === 'cross') {
    ctx.moveTo(-d.size, 0); ctx.lineTo(d.size, 0);
    ctx.moveTo(0, -d.size); ctx.lineTo(0, d.size);
    ctx.stroke();
  } else if (d.type === 'semicircle') {
    ctx.arc(0, 0, d.size, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.lineWidth = Math.max(1, d.size * 0.22);
    ctx.arc(0, 0, d.size * 0.8, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawLogoMotif(ctx, motif, fade) {
  ctx.save();
  ctx.translate(motif.x, motif.y);
  ctx.rotate((motif.rotation * Math.PI) / 180);
  ctx.scale(motif.scale, motif.scale);
  ctx.globalAlpha = motif.opacity * fade;
  ctx.fillStyle = motif.fill;
  ctx.fill(new Path2D(motif.path));
  ctx.restore();
}

function drawGrain(ctx, c, progress) {
  const rng = mulberry32(c.grainSeed || 1);
  const count = Math.round((c.width * c.height) / 1600);
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const dark = rng() < 0.5;
    const a = (0.02 + rng() * 0.05) * progress;
    ctx.fillStyle = dark ? `rgba(40, 30, 20, ${a})` : `rgba(255, 250, 240, ${a})`;
    const size = 0.6 + rng() * 1.6;
    ctx.fillRect(rng() * c.width, rng() * c.height, size, size);
  }
  ctx.restore();
}

function drawOriginMarker(ctx, marker) {
  ctx.save();
  ctx.globalAlpha = 0.01;
  ctx.fillStyle = '#000000';
  ctx.font = '10px monospace';
  ctx.fillText(marker, 10, 18);
  ctx.restore();
}
