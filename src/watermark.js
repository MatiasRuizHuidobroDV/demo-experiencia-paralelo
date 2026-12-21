// Paralelo wordmark stamped in the bottom-right corner of downloaded artwork.
// Only the download exports use this; the on-screen art is never watermarked.
import { logoGlyphs } from './logoService.js';

// The full wordmark's box in its own coordinate space (viewBox of ParaleloISO/SVG/Asset 2.svg).
const GLYPH_BOUNDS = { x: 0, y: 0, w: 286.54, h: 119.31 };
const WIDTH_RATIO = 0.16; // wordmark width as a share of the output width
const MARGIN_RATIO = 0.035; // gap to the edges, relative to the shorter side
const OPACITY = 0.85;

/** Placement of the wordmark for an output of width × height (any unit, same as the target). */
export function watermarkLayout(width, height) {
  const boxW = width * WIDTH_RATIO;
  const scale = boxW / GLYPH_BOUNDS.w;
  const boxH = GLYPH_BOUNDS.h * scale;
  const margin = Math.min(width, height) * MARGIN_RATIO;
  return {
    x: width - margin - boxW,
    y: height - margin - boxH,
    scale,
    opacity: OPACITY
  };
}

/** Draws the wordmark onto a 2D context whose current transform is the identity (pixel output). */
export function drawWatermarkCanvas(ctx, width, height) {
  const { x, y, scale, opacity } = watermarkLayout(width, height);
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.translate(0, -GLYPH_BOUNDS.y);
  for (const glyph of logoGlyphs) {
    ctx.fillStyle = glyph.fill;
    ctx.fill(new Path2D(glyph.path));
  }
  ctx.restore();
}

/** SVG markup for the wordmark, to be placed just before </svg> in a viewBox of width × height. */
export function watermarkSVG(width, height) {
  const { x, y, scale, opacity } = watermarkLayout(width, height);
  const paths = logoGlyphs
    .map((glyph) => `<path d="${glyph.path}" fill="${glyph.fill}"/>`)
    .join('');
  return `<g id="paralelo-watermark" opacity="${opacity}" transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(5)}) translate(0 ${-GLYPH_BOUNDS.y})">${paths}</g>`;
}
