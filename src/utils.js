// Small shared helpers (math, color, strings, scheduling).

export function average(values) {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function standardDeviation(values, mean) {
  if (values.length === 0) return 0;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function throttle(callback, delay) {
  let lastCall = 0;
  return (event) => {
    const now = performance.now();
    if (now - lastCall >= delay) {
      lastCall = now;
      callback(event);
    }
  };
}

export function hexToHsl(hex) {
  const sanitized = hex.replace('#', '');
  const r = Number.parseInt(sanitized.substring(0, 2), 16) / 255;
  const g = Number.parseInt(sanitized.substring(2, 4), 16) / 255;
  const b = Number.parseInt(sanitized.substring(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let hue = 0;
  const lightness = (max + min) / 2;
  const delta = max - min;
  let saturation = 0;

  if (delta !== 0) {
    saturation = delta / (1 - Math.abs(2 * lightness - 1));
    switch (max) {
      case r:
        hue = ((g - b) / delta) % 6;
        break;
      case g:
        hue = (b - r) / delta + 2;
        break;
      case b:
        hue = (r - g) / delta + 4;
        break;
      default:
        break;
    }
    hue = Math.round(hue * 60);
    if (hue < 0) hue += 360;
  }

  return `hsl(${hue}, ${Math.round(saturation * 100)}%, ${Math.round(lightness * 100)}%)`;
}

const HSL_PATTERN = /hsl\((\d+),\s*(\d+)%.*,\s*(\d+)%\)/;

/**
 * Adjust an `hsl(h, s%, l%)` string.
 * NOTE: first delta adjusts saturation, second adjusts lightness
 * (kept for output parity; parameter names previously said otherwise).
 */
export function adjustHsl(hslString, deltaS = 0, deltaL = 0) {
  const match = hslString.match(HSL_PATTERN);
  if (!match) return hslString;
  const hue = Number(match[1]);
  const saturation = clamp(Number(match[2]) + deltaS, 0, 100);
  const lightness = clamp(Number(match[3]) + deltaL, 0, 100);
  return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}

export function addOpacity(hslString, alpha) {
  const match = hslString.match(HSL_PATTERN);
  if (!match) return hslString;
  return `hsla(${match[1]}, ${match[2]}%, ${match[3]}%, ${alpha})`;
}

export function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Catmull-Rom spline sampler. Returns `sampleCount`-ish points along the curve.
export function sampleCatmullRom(pts, sampleCount) {
  if (!pts || pts.length < 2) return pts || [];

  const src = pts.map((p) => ({ x: p.x, y: p.y }));
  // pad start and end to handle endpoints
  const points = [src[0], ...src, src[src.length - 1]];

  const out = [];
  const totalSegments = points.length - 3;
  const samplesPerSegment = Math.max(2, Math.floor(sampleCount / Math.max(1, totalSegments)));

  for (let i = 0; i < totalSegments; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const p2 = points[i + 2];
    const p3 = points[i + 3];

    for (let s = 0; s < samplesPerSegment; s += 1) {
      const t = s / samplesPerSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y = 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      out.push({ x, y });
    }
  }

  out.push(src[src.length - 1]);
  return out;
}
