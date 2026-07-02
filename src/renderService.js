import { clamp, adjustHsl } from './utils.js';

export function renderComposition(ctx, composition) {
  const { width, height, shapes, structureLines, brushStrokes, textures, logoMotifs, interactionTrail, palette } = composition;
  ctx.clearRect(0, 0, width, height);

  const bgGradient = ctx.createLinearGradient(0, 0, width, height);
  bgGradient.addColorStop(0, palette.background);
  bgGradient.addColorStop(1, palette.backgroundSoft);
  ctx.fillStyle = bgGradient;
  ctx.fillRect(0, 0, width, height);

  for (let i = 0; i < 900; i += 1) {
    ctx.fillStyle = `rgba(245, 236, 218, ${0.005 + Math.random() * 0.02})`;
    const size = 1 + Math.random() * 2;
    ctx.fillRect(Math.random() * width, Math.random() * height, size, size);
  }

  structureLines.forEach((line) => drawLine(ctx, line));
  if (interactionTrail) drawInteractionTrail(ctx, interactionTrail);
  logoMotifs.forEach((motif) => drawLogoMotif(ctx, motif));
  shapes.filter((shape) => shape.layerType === 'dominant').forEach((shape) => drawShape(ctx, shape));
  shapes.filter((shape) => shape.layerType === 'secondary').forEach((shape) => drawShape(ctx, shape));
  brushStrokes.forEach((stroke) => drawBrushStroke(ctx, stroke));
  textures.forEach((mark) => drawTextureMark(ctx, mark));
  shapes.filter((shape) => shape.layerType === 'detail').forEach((shape) => drawShape(ctx, shape));
  if (composition.originMarker) drawOriginMarker(ctx, composition.originMarker);
}

// Catmull-Rom to points sampler. Returns array of sampled points along curve.
function sampleCatmullRom(pts, sampleCount) {
  if (!pts || pts.length < 2) return pts || [];
  const src = pts.map((p) => ({ x: p.x, y: p.y }));
  // pad start and end to handle endpoints
  const points = [src[0], ...src, src[src.length - 1]];

  const out = [];
  const totalSeg = points.length - 3;
  const samplesPerSeg = Math.max(2, Math.floor(sampleCount / Math.max(1, totalSeg)));

  for (let i = 0; i < totalSeg; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const p2 = points[i + 2];
    const p3 = points[i + 3];
    for (let s = 0; s < samplesPerSeg; s += 1) {
      const t = s / samplesPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      out.push({ x, y });
    }
  }
  out.push(src[src.length - 1]);
  return out;
}

export function animateBuildComposition(ctx, composition, palette) {
  const { width, height, shapes, structureLines, brushStrokes, textures, logoMotifs, interactionTrail } = composition;
  const totalElements = structureLines.length + brushStrokes.length + shapes.length + (interactionTrail ? 1 : 0);
  const elementsPerFrame = Math.max(2, Math.floor(totalElements / 45));
  const progress = { linesIndex: 0, strokesIndex: 0, shapesIndex: 0 };
  let active = true;

  const drawFrame = () => {
    if (!active) return;
    ctx.clearRect(0, 0, width, height);

    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, palette.background);
    gradient.addColorStop(1, palette.backgroundSoft);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    for (let i = 0; i < 320; i += 1) {
      ctx.fillStyle = `rgba(250, 248, 243, ${0.004 + Math.random() * 0.011})`;
      const size = 0.8 + Math.random() * 1.8;
      ctx.fillRect(Math.random() * width, Math.random() * height, size, size);
    }

    textures.forEach((mark) => drawTextureMark(ctx, mark));

    progress.linesIndex = Math.min(progress.linesIndex + elementsPerFrame, structureLines.length);
    structureLines.slice(0, progress.linesIndex).forEach((line) => drawLine(ctx, line));
    if (interactionTrail) drawInteractionTrail(ctx, interactionTrail);
    logoMotifs.forEach((motif) => drawLogoMotif(ctx, motif));

    if (progress.linesIndex >= structureLines.length) {
      progress.strokesIndex = Math.min(progress.strokesIndex + elementsPerFrame, brushStrokes.length);
      brushStrokes.slice(0, progress.strokesIndex).forEach((stroke) => drawBrushStroke(ctx, stroke));
    }

    if (progress.strokesIndex >= brushStrokes.length) {
      progress.shapesIndex = Math.min(progress.shapesIndex + elementsPerFrame, shapes.length);
      shapes.slice(0, progress.shapesIndex).forEach((shape) => drawShape(ctx, shape));
    }

    const isComplete = progress.linesIndex >= structureLines.length &&
      progress.strokesIndex >= brushStrokes.length &&
      progress.shapesIndex >= shapes.length;

    if (!isComplete) {
      requestAnimationFrame(drawFrame);
    }
  };

  drawFrame();
  return () => { active = false; };
}

function drawLine(ctx, line) {
  const x1 = line.x1;
  const y1 = line.y1;
  const x2 = line.x2;
  const y2 = line.y2;

  ctx.save();
  ctx.beginPath();
  if (line.type === 'hard') {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  } else {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const perpX = -dy / len;
    const perpY = dx / len;
    const offset = Math.min(28, Math.max(4, len * 0.025));
    const cx = (x1 + x2) * 0.5 + perpX * offset;
    const cy = (y1 + y2) * 0.5 + perpY * offset;
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
  }
  ctx.lineWidth = line.width;
  ctx.strokeStyle = line.color;
  ctx.lineCap = line.type === 'hard' ? 'square' : 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 1;
  ctx.stroke();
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

function drawLogoMotif(ctx, motif) {
  ctx.save();
  ctx.translate(motif.x, motif.y);
  ctx.rotate((motif.rotation * Math.PI) / 180);
  ctx.scale(motif.scale, motif.scale);
  ctx.globalAlpha = motif.opacity;
  const path = new Path2D(motif.path);
  ctx.fillStyle = motif.fill;
  ctx.fill(path);

  if (motif.stroke) {
    ctx.strokeStyle = motif.stroke;
    ctx.lineWidth = motif.strokeWidth || 2;
    ctx.stroke(path);
  }

  ctx.restore();
}

function drawInteractionTrail(ctx, trail) {
  if (!trail || !trail.points || trail.points.length < 3) return;
  ctx.save();
  // smooth trail using Catmull-Rom sampling for a less angular look
  const sampled = sampleCatmullRom(trail.points, Math.max(24, trail.points.length * 3));
  const p = new Path2D();
  p.moveTo(sampled[0].x, sampled[0].y);
  for (let i = 1; i < sampled.length - 1; i += 1) {
    const midX = (sampled[i].x + sampled[i + 1].x) * 0.5;
    const midY = (sampled[i].y + sampled[i + 1].y) * 0.5;
    p.quadraticCurveTo(sampled[i].x, sampled[i].y, midX, midY);
  }
  p.lineTo(sampled[sampled.length - 1].x, sampled[sampled.length - 1].y);

  // soft underlayer (water-stain look)
  ctx.save();
  ctx.filter = 'blur(4px)';
  ctx.globalAlpha = Math.max(0.02, trail.opacity * 0.5);
  ctx.lineWidth = Math.max(2, trail.width * 2.0);
  ctx.strokeStyle = trail.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(p);
  ctx.restore();

  // main thin stroke
  ctx.globalAlpha = Math.max(0.02, trail.opacity * 0.9);
  ctx.lineWidth = Math.max(1, trail.width);
  ctx.strokeStyle = trail.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(p);

  // pulses
  ctx.fillStyle = trail.color;
  trail.pulsePoints.forEach((point) => {
    ctx.globalAlpha = 0.12;
    ctx.beginPath();
    ctx.arc(point.x, point.y, point.radius, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();
}

function drawTextureMark(ctx, mark) {
  ctx.save();
  ctx.translate(mark.x, mark.y);
  ctx.rotate(mark.rotation || 0);

  if (mark.type === 'dot') {
    ctx.beginPath();
    ctx.arc(0, 0, mark.radius, 0, Math.PI * 2);
    ctx.fillStyle = mark.color;
    ctx.fill();
  } else if (mark.type === 'halo') {
    ctx.lineWidth = clamp(mark.thickness * 1.3, 1, 4);
    ctx.strokeStyle = mark.stroke;
    ctx.beginPath();
    ctx.arc(0, 0, mark.radius + 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = mark.color;
    ctx.beginPath();
    ctx.arc(0, 0, mark.radius * 0.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (mark.type === 'square') {
    ctx.fillStyle = mark.color;
    ctx.fillRect(-mark.squareSize * 0.5, -mark.squareSize * 0.5, mark.squareSize, mark.squareSize);
    ctx.strokeStyle = mark.stroke;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-mark.squareSize * 0.5, -mark.squareSize * 0.5, mark.squareSize, mark.squareSize);
  } else {
    ctx.lineWidth = mark.thickness;
    ctx.strokeStyle = mark.stroke;
    ctx.beginPath();
    ctx.moveTo(-mark.length * 0.5, 0);
    ctx.lineTo(mark.length * 0.5, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-mark.length * 0.4, -mark.thickness * 0.4);
    ctx.lineTo(-mark.length * 0.2, mark.thickness * 0.6);
    ctx.stroke();
  }

  ctx.restore();
}

function drawShape(ctx, shape) {
  ctx.save();
  ctx.translate(shape.x, shape.y);
  ctx.rotate(shape.rotation || 0);
  ctx.globalAlpha = shape.opacity;

  if (shape.type === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, shape.size * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = shape.color;
    ctx.fill();
    ctx.strokeStyle = adjustHsl(shape.color, -18, -16);
    ctx.lineWidth = clamp(shape.size * 0.03, 1, 5);
    ctx.stroke();
  } else if (shape.type === 'rectangle') {
    ctx.fillStyle = shape.color;
    ctx.fillRect(-shape.size * 0.5, -shape.size * 0.35, shape.size, shape.size * 0.7);
    ctx.strokeStyle = adjustHsl(shape.color, -18, -16);
    ctx.lineWidth = clamp(shape.size * 0.03, 1, 5);
    ctx.strokeRect(-shape.size * 0.5, -shape.size * 0.35, shape.size, shape.size * 0.7);
  } else if (shape.type === 'triangle') {
    ctx.beginPath();
    ctx.moveTo(0, -shape.size * 0.55);
    ctx.lineTo(shape.size * 0.55, shape.size * 0.55);
    ctx.lineTo(-shape.size * 0.55, shape.size * 0.55);
    ctx.closePath();
    ctx.fillStyle = shape.color;
    ctx.fill();
    ctx.strokeStyle = adjustHsl(shape.color, -18, -16);
    ctx.lineWidth = clamp(shape.size * 0.03, 1, 5);
    ctx.stroke();
  } else if (shape.type === 'line') {
    ctx.strokeStyle = shape.color;
    ctx.lineWidth = clamp(shape.size * 0.08, 2, 10);
    const controlY = -shape.size * 0.12 * (Math.sin(shape.rotation) || 1);
    ctx.beginPath();
    ctx.moveTo(-shape.size * 0.5, 0);
    ctx.quadraticCurveTo(0, controlY, shape.size * 0.5, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  } else if (shape.type === 'explosion') {
    ctx.strokeStyle = shape.color;
    ctx.lineWidth = clamp(shape.size * 0.04, 1, 8);
    const steps = 8 + Math.round(shape.size / 40);
    for (let i = 0; i < steps; i += 1) {
      const angle = (Math.PI * 2 * i) / steps;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(angle) * shape.size * 0.6, Math.sin(angle) * shape.size * 0.6);
      ctx.stroke();
    }
  } else if (shape.type === 'dot') {
    ctx.beginPath();
    ctx.arc(0, 0, shape.size * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = shape.color;
    ctx.fill();
    ctx.strokeStyle = adjustHsl(shape.color, -20, -18);
    ctx.lineWidth = clamp(shape.size * 0.04, 0.8, 2.5);
    ctx.stroke();
  }

  if (shape.stroke) {
    ctx.strokeStyle = shape.stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  ctx.restore();
}

function drawBrushStroke(ctx, stroke) {
  if (stroke.type === 'mousePath' || stroke.type === 'artist' || stroke.type === 'subtle') {
    if (!stroke.points || stroke.points.length < 2) return;
    ctx.save();
    const rawPoints = stroke.points;
    // sample a smooth Catmull-Rom spline for organic strokes
    const points = sampleCatmullRom(rawPoints, Math.max(24, rawPoints.length * 3));
    // prepare cumulative distances for tapering
    const distances = [0];
    for (let i = 1; i < points.length; i += 1) {
      const dx = points[i].x - points[i - 1].x;
      const dy = points[i].y - points[i - 1].y;
      distances.push(distances[i - 1] + Math.hypot(dx, dy));
    }
    const total = distances[distances.length - 1] || 1;

    if (stroke.type === 'subtle') {
      // thin, watery replica of the mouse movement
      const p = new Path2D();
      p.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length - 1; i += 1) {
        const midX = (points[i].x + points[i + 1].x) * 0.5;
        const midY = (points[i].y + points[i + 1].y) * 0.5;
        p.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
      }
      p.lineTo(points[points.length - 1].x, points[points.length - 1].y);

      // watery blur underlayer
      ctx.save();
      ctx.filter = 'blur(6px)';
      ctx.globalAlpha = Math.max(0.01, stroke.opacity * 0.6);
      ctx.lineWidth = Math.max(1, stroke.thickness * 1.6);
      ctx.strokeStyle = stroke.color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke(p);
      ctx.restore();

      // subtle main line
      ctx.globalAlpha = stroke.opacity;
      ctx.lineWidth = Math.max(0.6, stroke.thickness * 0.6);
      ctx.strokeStyle = stroke.color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke(p);

      ctx.restore();
      return;
    }

    // artist or mousePath: more painterly
    ctx.fillStyle = stroke.color;
    ctx.globalAlpha = Math.min(1, stroke.opacity * (stroke.type === 'artist' ? 1.06 : 0.98));
    ctx.shadowBlur = stroke.type === 'artist' ? Math.min(28, stroke.thickness * 0.42) : Math.min(18, stroke.thickness * 0.28);
    ctx.shadowColor = 'rgba(18,18,18,0.08)';

    for (let i = 0; i < points.length; i += 1) {
      const t = distances[i] / total;
      const taper = 0.25 + 0.75 * Math.pow(Math.sin(Math.PI * t), 1.2);
      const localDist = i === 0 ? (distances[1] || 1) : (distances[i] - distances[i - 1]) || 1;
      const rBase = stroke.thickness * (stroke.type === 'artist' ? 0.6 : 0.5) * taper;
      const r = Math.max(1, Math.min(rBase, Math.max(1, localDist * 1.6)));
      ctx.beginPath();
      ctx.arc(points[i].x, points[i].y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const p = new Path2D();
    p.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length - 1; i += 1) {
      const midX = (points[i].x + points[i + 1].x) * 0.5;
      const midY = (points[i].y + points[i + 1].y) * 0.5;
      p.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
    }
    p.lineTo(points[points.length - 1].x, points[points.length - 1].y);

    ctx.lineWidth = Math.max(3, stroke.thickness * (stroke.type === 'artist' ? 0.68 : 0.62));
    ctx.strokeStyle = stroke.color;
    ctx.globalAlpha = Math.min(1, stroke.opacity * (stroke.type === 'artist' ? 1.0 : 0.96));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke(p);

    // highlight
    ctx.lineWidth = Math.max(2, stroke.thickness * 0.36);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.globalAlpha = Math.min(1, stroke.opacity * 0.36);
    ctx.stroke(p);

    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(stroke.x, stroke.y);
  ctx.rotate(stroke.angle);
  ctx.strokeStyle = stroke.color || 'rgb(18, 18, 22)';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowBlur = stroke.thickness * 0.35;
  ctx.shadowColor = 'rgba(10, 10, 10, 0.14)';

  // For other synthetic stroke types, build Path2D then render a soft underlayer + main stroke
  let p = new Path2D();
  if (stroke.type === 'broad') {
    p.moveTo(-stroke.length * 0.5, 0);
    p.quadraticCurveTo(0, stroke.length * stroke.curve * 0.9, stroke.length * 0.5, 0);
  } else if (stroke.type === 'arc') {
    // approximate arc with Path2D arc
    p.arc(0, 0, stroke.length * 0.38, -Math.PI / 2, Math.PI / 2, stroke.detail > 0.5);
  } else if (stroke.type === 'swirl') {
    const loops = 2 + Math.round(stroke.detail * 4);
    for (let i = 0; i <= 120; i += 1) {
      const t = (i / 120) * Math.PI * loops;
      const radius = stroke.length * 0.15 + (i / 120) * stroke.length * 0.38;
      const x = Math.cos(t) * radius;
      const y = Math.sin(t) * radius * (1 - stroke.spread * 0.8);
      if (i === 0) p.moveTo(x, y);
      else p.lineTo(x + (Math.random() - 0.5) * stroke.wobble * 2, y);
    }
  } else if (stroke.type === 'split') {
    p.moveTo(-stroke.length * 0.5, -stroke.thickness * 0.2);
    p.quadraticCurveTo(0, stroke.length * (stroke.curve + 0.12), stroke.length * 0.5, -stroke.thickness * 0.2);
    p.moveTo(-stroke.length * 0.5, stroke.thickness * 0.2);
    p.quadraticCurveTo(0, stroke.length * (stroke.curve - 0.12), stroke.length * 0.5, stroke.thickness * 0.2);
  } else if (stroke.type === 'splash') {
    const segments = 10 + Math.round(stroke.detail * 12);
    for (let i = 0; i < segments; i += 1) {
      const start = -stroke.length * 0.45 + (i / segments) * stroke.length * 0.92;
      const drift = (Math.random() - 0.5) * stroke.length * 0.06;
      p.moveTo(start, drift);
      p.lineTo(start + stroke.length * 0.09, drift + (Math.random() - 0.5) * stroke.length * 0.05);
    }
  }

  // render soft underlayer
  ctx.save();
  ctx.filter = 'blur(2px)';
  ctx.globalAlpha = 0.12; // reduce synthetic underlayer prominence
  ctx.lineWidth = stroke.thickness * 1.4;
  ctx.strokeStyle = stroke.color || 'rgb(18,18,22)';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(p);
  ctx.restore();

  // render main stroke with slightly reduced opacity so mousePath stands out
  ctx.save();
  ctx.globalAlpha = Math.min(0.96, (stroke.opacity || 1) * 0.9);
  ctx.lineWidth = stroke.thickness;
  ctx.strokeStyle = stroke.color || 'rgb(18,18,22)';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(p);
  ctx.restore();

  ctx.restore();
}
