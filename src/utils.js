export function average(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function standardDeviation(values, mean) {
  if (!values.length) return 0;
  const variance = values.reduce((sum, value) => sum + Math.pow(value - mean, 2), 0) / values.length;
  return Math.sqrt(variance);
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
  const r = parseInt(sanitized.substring(0, 2), 16) / 255;
  const g = parseInt(sanitized.substring(2, 4), 16) / 255;
  const b = parseInt(sanitized.substring(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let hDeg = 0;
  const l = (max + min) / 2;
  const d = max - min;
  let s = 0;

  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case r:
        hDeg = ((g - b) / d) % 6;
        break;
      case g:
        hDeg = (b - r) / d + 2;
        break;
      case b:
        hDeg = (r - g) / d + 4;
        break;
    }
    hDeg = Math.round(hDeg * 60);
    if (hDeg < 0) hDeg += 360;
  }

  return `hsl(${hDeg}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

export function adjustHsl(hslString, deltaL = 0, deltaS = 0) {
  const match = hslString.match(/hsl\((\d+),\s*(\d+)%.*,\s*(\d+)%\)/);
  if (!match) return hslString;
  const hue = Number(match[1]);
  const saturation = clamp(Number(match[2]) + deltaL, 0, 100);
  const lightness = clamp(Number(match[3]) + deltaS, 0, 100);
  return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
}

export function addOpacity(hslString, alpha) {
  const match = hslString.match(/hsl\((\d+),\s*(\d+)%.*,\s*(\d+)%\)/);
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
