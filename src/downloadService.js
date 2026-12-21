import { escapeXml, clamp } from './utils.js';
import { provenanceConfig } from './provenanceService.js';
import { mulberry32 } from './behaviorAnalysis.js';
import { drawWatermarkCanvas, watermarkSVG } from './watermark.js';
import { planePath, lineCopies, gesturePoints, offsetPolyline, zigzagPoints } from './renderService.js';

export function downloadPNG(canvas, filenameBase, targetWidth, targetHeight) {
  const outW = targetWidth || canvas.width;
  const outH = targetHeight || canvas.height;
  const off = document.createElement('canvas');
  off.width = outW;
  off.height = outH;
  const ctx = off.getContext('2d');
  // draw the source canvas scaled to target resolution
  ctx.drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, outW, outH);
  drawWatermarkCanvas(ctx, outW, outH);
  off.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    triggerDownload(url, `${filenameBase}.png`);
  }, 'image/png');
}

export function downloadSVG(composition, metadata, filenameBase, outputWidth, outputHeight) {
  const artSVG = generateSVG(composition, metadata, outputWidth, outputHeight);
  const svgText = artSVG.replace(/<\/svg>\s*$/, `${watermarkSVG(composition.width, composition.height)}</svg>`);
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

const n = (value) => Number(value.toFixed(2));
const deg = (rad) => n((rad * 180) / Math.PI);
const poly = (pts) => pts.map(([x, y]) => `${n(x)},${n(y)}`).join(' ');
const pathFrom = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'} ${n(p.x)} ${n(p.y)}`).join(' ');

export function generateSVG(composition, metadata, outputWidth, outputHeight) {
  const c = composition;
  const { width, height, palette, originMarker } = c;
  const ink = palette.ink;
  const meta = JSON.stringify({ seed: metadata.seed, originMarker, provenance: provenanceConfig, ...metadata.profile }, null, 2);
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${outputWidth || width}" height="${outputHeight || height}">`];
  const defs = [];

  defs.push(`<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${palette.background}"/><stop offset="100%" stop-color="${palette.backgroundSoft}"/></linearGradient>`);
  defs.push('<radialGradient id="vignette" cx="50%" cy="50%" r="75%"><stop offset="45%" stop-color="rgb(60,40,20)" stop-opacity="0"/><stop offset="100%" stop-color="rgb(60,40,20)" stop-opacity="0.12"/></radialGradient>');
  const radial = (id, color, inner, opacity) =>
    defs.push(`<radialGradient id="${id}"><stop offset="${inner}" stop-color="${color}" stop-opacity="${opacity}"/><stop offset="100%" stop-color="${color}" stop-opacity="0"/></radialGradient>`);

  const body = [];
  body.push(`<!-- provenance:${originMarker || 'none'} -->`);
  body.push(`<metadata>${escapeXml(meta)}</metadata>`);
  body.push('<rect width="100%" height="100%" fill="url(#bg)"/>');
  body.push('<rect width="100%" height="100%" fill="url(#vignette)"/>');

  c.fields.forEach((f, i) => {
    radial(`field${i}`, f.color, '0%', n(f.alpha));
    body.push(`<circle cx="${n(f.x)}" cy="${n(f.y)}" r="${n(f.r)}" fill="url(#field${i})"/>`);
  });

  c.grids.forEach((g) => {
    const w = g.cols * g.cell;
    const h = g.rows * g.cell;
    const cells = [`<rect x="${n(-w / 2)}" y="${n(-h / 2)}" width="${n(w)}" height="${n(h)}" fill="${g.gapColor}"/>`];
    for (let r = 0; r < g.rows; r += 1) {
      for (let col = 0; col < g.cols; col += 1) {
        cells.push(`<rect x="${n(-w / 2 + col * g.cell)}" y="${n(-h / 2 + r * g.cell)}" width="${n(g.cell)}" height="${n(g.cell)}" fill="${g.colors[(r + col) % 2]}"/>`);
      }
    }
    body.push(`<g transform="translate(${n(g.x)} ${n(g.y)}) rotate(${deg(g.rotation)})"><g opacity="0.92">${cells.join('')}</g><rect x="${n(-w / 2)}" y="${n(-h / 2)}" width="${n(w)}" height="${n(h)}" fill="none" stroke="${ink}" stroke-width="1.2"/></g>`);
  });

  c.circles.forEach((s, i) => {
    defs.push(`<radialGradient id="glow${i}" cx="${n(s.x)}" cy="${n(s.y)}" r="${n(s.r * 1.7)}" gradientUnits="userSpaceOnUse"><stop offset="47%" stop-color="${s.glow}" stop-opacity="0.45"/><stop offset="100%" stop-color="${s.glow}" stop-opacity="0"/></radialGradient>`);
    body.push(`<circle cx="${n(s.x)}" cy="${n(s.y)}" r="${n(s.r * 1.7)}" fill="url(#glow${i})"/>`);
    s.rings.forEach((ring) => body.push(`<circle cx="${n(s.x)}" cy="${n(s.y)}" r="${n(ring.r)}" fill="${ring.color}"/>`));
    body.push(`<circle cx="${n(s.x)}" cy="${n(s.y)}" r="${n(s.r * 0.14)}" fill="${s.core}"/>`);
    if (s.outline) body.push(`<circle cx="${n(s.x)}" cy="${n(s.y)}" r="${n(s.r)}" fill="none" stroke="${ink}" stroke-width="${n(clamp(s.r * 0.018, 1, 3))}"/>`);
  });

  c.planes.forEach((p) => {
    const pts = planePath(p);
    const shape = pts
      ? `<polygon points="${poly(pts)}"`
      : `<path d="M ${n(-p.size / 2)} 0 A ${n(p.size / 2)} ${n(p.size / 2)} 0 0 1 ${n(p.size / 2)} 0 Z"`;
    const outline = p.outline ? (pts ? `<polygon points="${poly(pts)}"` : `<path d="M ${n(-p.size / 2)} 0 A ${n(p.size / 2)} ${n(p.size / 2)} 0 0 1 ${n(p.size / 2)} 0 Z"`) + ` fill="none" stroke="${ink}" stroke-width="1.4"/>` : '';
    body.push(`<g transform="translate(${n(p.x)} ${n(p.y)}) rotate(${deg(p.rotation)})">${shape} fill="${p.color}" fill-opacity="${n(p.alpha)}" style="mix-blend-mode:multiply"/>${outline}</g>`);
  });

  c.arcs.forEach((a) => {
    const x1 = a.x + Math.cos(a.start) * a.r;
    const y1 = a.y + Math.sin(a.start) * a.r;
    const x2 = a.x + Math.cos(a.end) * a.r;
    const y2 = a.y + Math.sin(a.end) * a.r;
    const large = a.end - a.start > Math.PI ? 1 : 0;
    body.push(`<path d="M ${n(x1)} ${n(y1)} A ${n(a.r)} ${n(a.r)} 0 ${large} 1 ${n(x2)} ${n(y2)}" fill="none" stroke="${ink}" stroke-opacity="0.9" stroke-width="${n(a.width)}" stroke-linecap="round"/>`);
  });

  c.lines.forEach((line) => {
    lineCopies(line).forEach((s) => {
      body.push(`<line x1="${n(s.x1)}" y1="${n(s.y1)}" x2="${n(s.x2)}" y2="${n(s.y2)}" stroke="${ink}" stroke-opacity="0.92" stroke-width="${n(line.width)}"/>`);
    });
  });

  if (c.gesture) {
    const g = c.gesture;
    const pts = gesturePoints(g);
    body.push(`<path d="${pathFrom(offsetPolyline(pts, g.bandOffset))}" fill="none" stroke="${g.band}" stroke-opacity="0.75" stroke-width="${n(g.bandWidth)}" stroke-linecap="round" stroke-linejoin="round" style="mix-blend-mode:multiply"/>`);
    for (let i = 1; i < pts.length; i += 1) {
      const t = i / (pts.length - 1);
      const w = g.width * (0.25 + 0.75 * Math.sin(Math.PI * t));
      body.push(`<line x1="${n(pts[i - 1].x)}" y1="${n(pts[i - 1].y)}" x2="${n(pts[i].x)}" y2="${n(pts[i].y)}" stroke="${g.color}" stroke-width="${n(w)}" stroke-linecap="round"/>`);
    }
  }

  c.halos.forEach((h, i) => {
    defs.push(`<radialGradient id="halo${i}" cx="${n(h.x)}" cy="${n(h.y)}" r="${n(h.r * 2.6)}" gradientUnits="userSpaceOnUse"><stop offset="23%" stop-color="${h.glow}" stop-opacity="0.55"/><stop offset="100%" stop-color="${h.glow}" stop-opacity="0"/></radialGradient>`);
    body.push(`<circle cx="${n(h.x)}" cy="${n(h.y)}" r="${n(h.r * 2.6)}" fill="url(#halo${i})"/>`);
    body.push(`<circle cx="${n(h.x)}" cy="${n(h.y)}" r="${n(h.r)}" fill="${h.color}" stroke="${ink}" stroke-width="1.5"/>`);
  });

  c.zigzags.forEach((z) => {
    body.push(`<polyline points="${poly(zigzagPoints(z))}" fill="none" stroke="${ink}" stroke-width="${n(z.width)}" transform="translate(${n(z.x)} ${n(z.y)}) rotate(${deg(z.rotation)})"/>`);
  });

  c.details.forEach((d) => {
    const t = `transform="translate(${n(d.x)} ${n(d.y)}) rotate(${deg(d.rotation)})"`;
    if (d.type === 'dot') body.push(`<circle r="${n(d.size / 2)}" fill="${d.color}" ${t}/>`);
    else if (d.type === 'square') body.push(`<rect x="${n(-d.size / 2)}" y="${n(-d.size / 2)}" width="${n(d.size)}" height="${n(d.size)}" fill="${d.color}" ${t}/>`);
    else if (d.type === 'cross') body.push(`<path d="M ${n(-d.size)} 0 H ${n(d.size)} M 0 ${n(-d.size)} V ${n(d.size)}" stroke="${d.color}" stroke-width="${n(Math.max(1.2, d.size * 0.25))}" ${t}/>`);
    else if (d.type === 'semicircle') body.push(`<path d="M ${n(-d.size)} 0 A ${n(d.size)} ${n(d.size)} 0 0 1 ${n(d.size)} 0 Z" fill="${d.color}" ${t}/>`);
    else body.push(`<circle r="${n(d.size * 0.8)}" fill="none" stroke="${d.color}" stroke-width="${n(Math.max(1, d.size * 0.22))}" ${t}/>`);
  });

  c.logoMotifs.forEach((m) => {
    body.push(`<path d="${escapeXml(m.path)}" fill="${m.fill}" opacity="${n(m.opacity)}" transform="translate(${n(m.x)} ${n(m.y)}) rotate(${n(m.rotation)}) scale(${n(m.scale)})"/>`);
  });

  // grain, same seeded sequence as the canvas renderer
  const rng = mulberry32(c.grainSeed || 1);
  const grainCount = Math.round((width * height) / 1600);
  const grain = [];
  for (let i = 0; i < grainCount; i += 1) {
    const dark = rng() < 0.5;
    const a = 0.02 + rng() * 0.05;
    const size = 0.6 + rng() * 1.6;
    grain.push(`<rect x="${n(rng() * width)}" y="${n(rng() * height)}" width="${n(size)}" height="${n(size)}" fill="${dark ? 'rgb(40,30,20)' : 'rgb(255,250,240)'}" fill-opacity="${n(a)}"/>`);
  }
  body.push(`<g>${grain.join('')}</g>`);

  out.push(`<defs>${defs.join('')}</defs>`);
  out.push(...body);
  out.push('</svg>');
  return out.join('\n');
}
