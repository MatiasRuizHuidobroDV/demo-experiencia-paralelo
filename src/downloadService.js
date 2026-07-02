import { escapeXml } from './utils.js';
import { provenanceConfig } from './provenanceService.js';

export function downloadPNG(canvas, filenameBase, targetWidth, targetHeight) {
  const outW = targetWidth || canvas.width;
  const outH = targetHeight || canvas.height;
  const off = document.createElement('canvas');
  off.width = outW;
  off.height = outH;
  const ctx = off.getContext('2d');
  // draw the source canvas scaled to target resolution
  ctx.drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, outW, outH);
  off.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    triggerDownload(url, `${filenameBase}.png`);
  }, 'image/png');
}

export function downloadSVG(composition, metadata, filenameBase, outputWidth, outputHeight) {
  const svgText = generateSVG(composition, metadata, outputWidth, outputHeight);
  const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, `${filenameBase}.svg`);
}

function triggerDownload(url, filename) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function generateSVG(composition, metadata, outputWidth, outputHeight) {
  const { width, height, palette, shapes, structureLines, brushStrokes, textures, logoMotifs, interactionTrail, originMarker } = composition;
  const xmlns = 'http://www.w3.org/2000/svg';
  const meta = JSON.stringify({
    seed: metadata.seed,
    originMarker,
    provenance: provenanceConfig,
    ...metadata.profile
  }, null, 2);
  const outW = outputWidth || width;
  const outH = outputHeight || height;
  // keep original viewBox but set exported width/height to requested resolution
  const lines = [`<svg xmlns="${xmlns}" viewBox="0 0 ${width} ${height}" width="${outW}" height="${outH}">`];

  lines.push('<defs>');
  lines.push(`<linearGradient id="bgGradient" x1="0" y1="0" x2="1" y2="1">`);
  lines.push(`<stop offset="0%" stop-color="${palette.background}" />`);
  lines.push(`<stop offset="100%" stop-color="${palette.backgroundSoft}" />`);
  lines.push('</linearGradient>');
  lines.push('</defs>');
  lines.push(`<rect width="100%" height="100%" fill="url(#bgGradient)" />`);
  lines.push(`<!-- provenance:${originMarker || 'none'} -->`);
  lines.push(`<metadata>${escapeXml(meta)}</metadata>`);

  structureLines.forEach((line) => {
    const x1 = line.x1;
    const y1 = line.y1;
    const x2 = line.x2;
    const y2 = line.y2;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const perpX = -dy / len;
    const perpY = dx / len;
    const offset = Math.min(40, Math.max(6, len * 0.03));
    const cx = (x1 + x2) * 0.5 + perpX * offset;
    const cy = (y1 + y2) * 0.5 + perpY * offset;
    const d = `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;
    lines.push(`<path d="${d}" stroke="${line.color}" stroke-width="${line.width}" stroke-linecap="round" fill="none" />`);
  });

  if (interactionTrail && interactionTrail.points.length) {
    lines.push(`<path d="${escapeXml(interactionTrail.points.map((point, index) => (index === 0 ? `M ${point.x} ${point.y}` : `L ${point.x} ${point.y}`)).join(' '))}" fill="none" stroke="${interactionTrail.color}" stroke-width="${interactionTrail.width}" stroke-opacity="${interactionTrail.opacity}" stroke-linecap="round" stroke-linejoin="round" />`);
    interactionTrail.pulsePoints.forEach((point) => {
      lines.push(`<circle cx="${point.x}" cy="${point.y}" r="${point.radius}" fill="${interactionTrail.color}" fill-opacity="0.18" />`);
    });
  }

  logoMotifs.forEach((motif) => {
    const transform = `translate(${motif.x} ${motif.y}) rotate(${motif.rotation}) scale(${motif.scale})`;
    const strokeAttrs = motif.stroke ? ` stroke="${motif.stroke}" stroke-width="${motif.strokeWidth || 2}"` : '';
    lines.push(`<path d="${escapeXml(motif.path)}" fill="${motif.fill}" opacity="${motif.opacity}" transform="${transform}"${strokeAttrs} />`);
  });

  ['dominant', 'secondary', 'detail'].forEach((layerType) => {
    shapes.filter((shape) => shape.layerType === layerType).forEach((shape) => {
      lines.push(renderShapeSVG(shape));
    });
  });

  brushStrokes.forEach((stroke) => {
    const pathData = renderBrushStrokeSVG(stroke);
    if (pathData) {
      if (stroke.type === 'mousePath' || stroke.type === 'artist') {
        // export tapered path as series of circles to approximate painterly taper
        const rawPoints = stroke.points || [];
        if (rawPoints.length) {
          const points = sampleCatmullRom(rawPoints, Math.max(24, rawPoints.length * 3));
          const distances = [0];
          for (let i = 1; i < points.length; i += 1) {
            const dx = points[i].x - points[i - 1].x;
            const dy = points[i].y - points[i - 1].y;
            distances.push(distances[i - 1] + Math.hypot(dx, dy));
          }
          const total = distances[distances.length - 1] || 1;
          for (let i = 0; i < points.length; i += 1) {
            const t = distances[i] / total;
            const taper = 0.25 + 0.75 * Math.pow(Math.sin(Math.PI * t), 1.2);
            const baseFactor = stroke.type === 'artist' ? 0.55 : 0.5;
            const r = Math.max(1, stroke.thickness * baseFactor * taper);
            lines.push(`<circle cx="${points[i].x}" cy="${points[i].y}" r="${r}" fill="${stroke.color}" fill-opacity="${stroke.opacity || 1}" />`);
          }
        }
      } else {
        const transform = `translate(${stroke.x} ${stroke.y}) rotate(${(stroke.angle * 180) / Math.PI})`;
        const opacityAttr = stroke.opacity ? ` stroke-opacity="${stroke.opacity}"` : '';
        lines.push(`<path d="${escapeXml(pathData)}" fill="none" stroke="${stroke.color || 'rgb(18, 18, 22)'}"${opacityAttr} stroke-linecap="round" stroke-linejoin="round" stroke-width="${stroke.thickness}" transform="${transform}" />`);
      }
    }
  });

  textures.forEach((mark) => {
    lines.push(renderTextureSVG(mark));
  });

  lines.push('</svg>');
  return lines.join('\n');
}

function renderShapeSVG(shape) {
  const color = shape.color;
  const opacity = shape.opacity;
  const strokeAttr = shape.stroke ? ` stroke="${shape.stroke}" stroke-width="1.5"` : '';

  if (shape.type === 'circle') {
    return `<circle cx="${shape.x}" cy="${shape.y}" r="${shape.size * 0.5}" fill="${color}" fill-opacity="${opacity}"${strokeAttr} />`;
  }

  if (shape.type === 'rectangle') {
    return `<rect x="${shape.x - shape.size * 0.5}" y="${shape.y - shape.size * 0.35}" width="${shape.size}" height="${shape.size * 0.7}" fill="${color}" fill-opacity="${opacity}" transform="rotate(${(shape.rotation * 180) / Math.PI}, ${shape.x}, ${shape.y})"${strokeAttr} />`;
  }

  if (shape.type === 'triangle') {
    const points = [
      [shape.x, shape.y - shape.size * 0.55],
      [shape.x + shape.size * 0.55, shape.y + shape.size * 0.55],
      [shape.x - shape.size * 0.55, shape.y + shape.size * 0.55]
    ];
    return `<polygon points="${points.map((point) => point.join(',')).join(' ')}" fill="${color}" fill-opacity="${opacity}" transform="rotate(${(shape.rotation * 180) / Math.PI}, ${shape.x}, ${shape.y})"${strokeAttr} />`;
  }

  if (shape.type === 'line') {
    const x1 = -shape.size * 0.5;
    const x2 = shape.size * 0.5;
    const controlY = -shape.size * 0.12 * Math.sin(shape.rotation || 0);
    const d = `M ${x1} 0 Q 0 ${controlY} ${x2} 0`;
    return `<path d="${d}" transform="translate(${shape.x} ${shape.y}) rotate(${(shape.rotation * 180) / Math.PI})" fill="none" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${clamp(shape.size * 0.08, 2, 10)}" stroke-linecap="round" stroke-linejoin="round" />`;
  }

  if (shape.type === 'explosion') {
    const count = 8 + Math.round(shape.size / 40);
    return Array.from({ length: count }).map((_, i) => {
      const angle = (Math.PI * 2 * i) / count;
      const x2 = shape.x + Math.cos(angle) * shape.size * 0.6;
      const y2 = shape.y + Math.sin(angle) * shape.size * 0.6;
      return `<line x1="${shape.x}" y1="${shape.y}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-opacity="${opacity}" stroke-width="${clamp(shape.size * 0.04, 1, 8)}" stroke-linecap="round" />`;
    }).join('\n');
  }

  if (shape.type === 'dot') {
    return `<circle cx="${shape.x}" cy="${shape.y}" r="${shape.size * 0.18}" fill="${color}" fill-opacity="${opacity}"${strokeAttr} />`;
  }

  return '';
}

function renderBrushStrokeSVG(stroke) {
  if (stroke.type === 'mousePath' || stroke.type === 'artist') {
    if (!stroke.points || !stroke.points.length) return '';
    return stroke.points.map((point, index) => index === 0 ? `M ${point.x} ${point.y}` : `L ${point.x} ${point.y}`).join(' ');
  }

  if (stroke.type === 'subtle') {
    if (!stroke.points || !stroke.points.length) return '';
    const pts = sampleCatmullRom(stroke.points, Math.max(24, stroke.points.length * 3));
    return pts.map((point, index) => index === 0 ? `M ${point.x} ${point.y}` : `L ${point.x} ${point.y}`).join(' ');
  }

  const length = stroke.length;
  if (stroke.type === 'broad') {
    return `M ${-length * 0.5} 0 Q 0 ${length * stroke.curve * 0.9} ${length * 0.5} 0`;
  }

  if (stroke.type === 'arc') {
    const radius = length * 0.38;
    const sweep = stroke.detail > 0.5 ? 1 : 0;
    return `M 0 ${-radius} A ${radius} ${radius} 0 0 ${sweep} 0 ${radius}`;
  }

  if (stroke.type === 'swirl') {
    const loops = 2 + Math.round((stroke.detail || 0) * 4);
    const points = [];
    for (let i = 0; i <= 120; i += 1) {
      const t = (i / 120) * Math.PI * loops;
      const radiusPoint = length * 0.15 + (i / 120) * length * 0.38;
      const x = Math.cos(t) * radiusPoint;
      const y = Math.sin(t) * radiusPoint * (1 - (stroke.spread || 0) * 0.8);
      points.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`);
    }
    return points.join(' ');
  }

  if (stroke.type === 'split') {
    return `M ${-length * 0.5} ${-stroke.thickness * 0.2} Q 0 ${length * (stroke.curve + 0.12)} ${length * 0.5} ${-stroke.thickness * 0.2} M ${-length * 0.5} ${stroke.thickness * 0.2} Q 0 ${length * (stroke.curve - 0.12)} ${length * 0.5} ${stroke.thickness * 0.2}`;
  }

  if (stroke.type === 'splash') {
    const segments = 10 + Math.round((stroke.detail || 0) * 12);
    return Array.from({ length: segments }).map((_, i) => {
      const start = -length * 0.45 + (i / segments) * length * 0.92;
      const drift = 0;
      return `M ${start} ${drift} l ${length * 0.09} ${0}`;
    }).join(' ');
  }

  return `M ${-length * 0.5} 0 L ${length * 0.5} 0`;
}

function renderTextureSVG(mark) {
  if (mark.type === 'dot') {
    return `<circle cx="${mark.x}" cy="${mark.y}" r="${mark.radius}" fill="${mark.color}" />`;
  }

  if (mark.type === 'halo') {
    return `<g transform="translate(${mark.x} ${mark.y}) rotate(${(mark.rotation * 180) / Math.PI})"><circle cx="0" cy="0" r="${mark.radius + 2}" fill="none" stroke="${mark.stroke}" stroke-width="${clamp(mark.thickness * 1.3, 1, 4)}" /><circle cx="0" cy="0" r="${mark.radius * 0.6}" fill="${mark.color}" fill-opacity="0.4" /></g>`;
  }

  return `<g transform="translate(${mark.x} ${mark.y}) rotate(${(mark.rotation * 180) / Math.PI})"><line x1="${-mark.length * 0.5}" y1="0" x2="${mark.length * 0.5}" y2="0" stroke="${mark.stroke}" stroke-width="${mark.thickness}" /><line x1="${-mark.length * 0.4}" y1="${-mark.thickness * 0.4}" x2="${-mark.length * 0.2}" y2="${mark.thickness * 0.6}" stroke="${mark.stroke}" stroke-width="${mark.thickness}" /></g>`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// Catmull-Rom to points sampler. Returns array of sampled points along curve.
function sampleCatmullRom(pts, sampleCount) {
  if (!pts || pts.length < 2) return pts || [];
  const src = pts.map((p) => ({ x: p.x, y: p.y }));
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
