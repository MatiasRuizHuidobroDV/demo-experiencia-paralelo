// Kandinsky-style composition built from behaviour.
//
// Every element is deterministic from `rng` and coloured ONLY with the five Paralelo brand
// colours (no green; + ink / cream ground neutrals). Each element records which input produced it
// (`source`: 'keys' | 'mouse' | 'pause' | 'rhythm' | 'profile'), and `composition.lineage`
// summarises those links so the flashback can explain the painting.
//
// Vocabulary (after Kandinsky's Bauhaus period: "Several Circles", "Composition VIII",
// "Squares with Concentric Circles"):
//   fields   — large soft colour washes on a cream ground      ← top letters + exploration
//   grids    — small checkerboards                              ← typing regularity
//   circles  — concentric rings, one per most-typed letter      ← key frequency + BPM
//   planes   — translucent wedges / quads / semicircles         ← energy + impulsiveness
//   lines    — thin crisp black lines through the cursor turns  ← mouse direction changes
//   arcs     — black arcs around the big circles                ← mouse curvature
//   gesture  — one calligraphic line following the cursor path  ← the real mouse path
//   halos    — discs with a glow where the cursor rested        ← mouse pauses
//   zigzags  — sharp zigzag marks                               ← typing bursts
//   details  — dots, small squares, crosses, semicircles        ← remaining letters + exploration
import { clamp, average, hexToHsl, adjustHsl } from './utils.js';
import { createLogoMotifs } from './logoService.js';
import { createOriginToken } from './provenanceService.js';
import { MIN_PAUSE_DISTANCE, PAUSE_THRESHOLD_MS } from './constants.js';
import { NEUTRAL_STEER } from './cisnesProfile.js';

// Green (#185d1a) is intentionally excluded from the artwork palette.
export const BRAND_HEX = ['#00adc8', '#f49dd3', '#f4c153', '#4773fc', '#e7503b'];
export const BRAND_NAMES = ['turquesa', 'rosa', 'amarillo', 'azul', 'rojo'];
const PALETTE_SIZE = BRAND_HEX.length;

const INK = 'hsl(240, 8%, 8%)';
const QWERTY_ROWS = ['qwertyuiop', 'asdfghjklñ', 'zxcvbnm'];
const QWERTY_ROW_Y = [0.2, 0.52, 0.8];

export function generatePalette() {
  const palette = BRAND_HEX.map(hexToHsl);
  return {
    background: 'hsl(42, 32%, 93%)',
    backgroundSoft: 'hsl(38, 30%, 86%)',
    palette,
    detailPalette: palette.map((color) => adjustHsl(color, 6, -10)),
    names: BRAND_NAMES,
    accent: palette[PALETTE_SIZE - 1],
    main: palette[0],
    ink: INK,
    lineAccent: INK
  };
}

/** Brand colour index for a letter: stable, so the same letter always paints the same colour. */
export function letterColorIndex(letter) {
  const code = (letter || 'a').codePointAt(0) || 0;
  return code % BRAND_HEX.length;
}

/** QWERTY position of a key, in composition space. Unknown keys map to the centre. */
export function mapKeyToPosition(key, width, height) {
  for (let rowIndex = 0; rowIndex < QWERTY_ROWS.length; rowIndex += 1) {
    const row = QWERTY_ROWS[rowIndex];
    const columnIndex = row.indexOf(key);
    if (columnIndex !== -1) {
      return {
        x: width * ((columnIndex + 1) / (row.length + 1)),
        y: QWERTY_ROW_Y[rowIndex] * height
      };
    }
  }
  return { x: width * 0.5, y: height * 0.52 };
}

// `steer` (from cisnesSteer) scales element counts and picks field colours; neutral = unchanged.
export function generateComposition(captureData, features, profile, rng, palette, width, height, steer = NEUTRAL_STEER) {
  const minSide = Math.min(width, height);
  const mouseEvents = (captureData && captureData.mouseEvents) || [];
  const mouse = features.mouse;
  const keyboard = features.keyboard;

  const letters = rankLetters(keyboard, width, height, palette);
  const path = simplifyPath(mouseEvents, 48);
  const turns = findTurns(path, 0.9);
  const placed = []; // {x, y, r} for loose collision avoidance

  const circles = createConcentricCircles(letters, keyboard, profile, rng, width, height, minSide, palette, placed);
  const fields = createColorFields(letters, profile, rng, width, height, minSide, palette, steer);
  const grids = createGrids(keyboard, profile, rng, width, height, minSide, palette, placed);
  const planes = createPlanes(profile, rng, width, height, minSide, palette, placed, letters, steer);
  const lines = createLines(path, turns, mouse, profile, rng, width, height, minSide, steer);
  const arcs = createArcs(circles, mouse, profile, rng, minSide);
  const gesture = createGesture(path, mouse, profile, palette, rng, letters, minSide);
  const halos = createHalos(detectPauses(mouseEvents), rng, width, height, minSide, palette);
  const zigzags = createZigzags(keyboard, profile, rng, width, height, minSide, steer);
  const details = createDetails(letters, profile, rng, width, height, minSide, palette);

  const logoMotifs = createLogoMotifs(profile, rng, width, height)
    .slice(0, 2)
    .map((motif) => ({ ...motif, opacity: motif.opacity * 0.35, stroke: null, scale: motif.scale * 0.6 }));

  return {
    width,
    height,
    palette,
    fields,
    grids,
    circles,
    planes,
    lines,
    arcs,
    gesture,
    halos,
    zigzags,
    details,
    logoMotifs,
    grainSeed: Math.floor(rng() * 4294967296),
    originMarker: createOriginToken(`${width}x${height}:${profile.energy}:${profile.impulsiveness}`),
    profile,
    lineage: {
      letters: letters.map(({ key, count, share, x, y, colorIndex }) => ({
        key, count, share, x, y, color: palette.palette[colorIndex], colorName: BRAND_NAMES[colorIndex]
      })),
      mousePath: path,
      turns,
      pauses: halos.map((halo) => ({ x: halo.x, y: halo.y, r: halo.r, duration: halo.duration })),
      bpm: keyboard.bpm,
      burstScore: keyboard.burstScore
    }
  };
}

// ---- inputs --------------------------------------------------------------

function rankLetters(keyboard, width, height) {
  const entries = keyboard && keyboard.keyUsage ? Object.entries(keyboard.keyUsage) : [];
  const total = entries.reduce((sum, [, count]) => sum + count, 0) || 1;
  return entries
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([key, count]) => ({
      key,
      count,
      share: count / total,
      colorIndex: letterColorIndex(key),
      ...mapKeyToPosition(key, width, height)
    }));
}

/** Evenly re-sample the cursor path (by index) to at most `maxPoints` points. */
function simplifyPath(events, maxPoints) {
  if (!events || events.length < 3) return [];
  const step = Math.max(1, Math.ceil(events.length / maxPoints));
  const out = [];
  for (let i = 0; i < events.length; i += step) out.push({ x: events[i].x, y: events[i].y });
  const last = events[events.length - 1];
  if (out[out.length - 1].x !== last.x || out[out.length - 1].y !== last.y) out.push({ x: last.x, y: last.y });
  // drop near-duplicates
  return out.filter((p, i) => i === 0 || Math.hypot(p.x - out[i - 1].x, p.y - out[i - 1].y) > 2);
}

/** Ramer–Douglas–Peucker line simplification. */
function simplifyRdp(points, epsilon) {
  if (points.length < 3) return points;
  const a = points[0];
  const b = points[points.length - 1];
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  let maxDist = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const p = points[i];
    const dist = len > 1
      ? Math.abs((b.y - a.y) * p.x - (b.x - a.x) * p.y + b.x * a.y - b.y * a.x) / len
      : Math.hypot(p.x - a.x, p.y - a.y);
    if (dist > maxDist) {
      maxDist = dist;
      index = i;
    }
  }
  if (maxDist <= epsilon) return [a, b];
  const left = simplifyRdp(points.slice(0, index + 1), epsilon);
  const right = simplifyRdp(points.slice(index), epsilon);
  return [...left.slice(0, -1), ...right];
}

/** Points where the path turns sharply; each carries the outgoing direction. */
function findTurns(path, threshold) {
  const turns = [];
  for (let i = 1; i < path.length - 1; i += 1) {
    const a = Math.atan2(path[i].y - path[i - 1].y, path[i].x - path[i - 1].x);
    const b = Math.atan2(path[i + 1].y - path[i].y, path[i + 1].x - path[i].x);
    let delta = Math.abs(b - a);
    if (delta > Math.PI) delta = 2 * Math.PI - delta;
    if (delta >= threshold) turns.push({ x: path[i].x, y: path[i].y, angle: b, sharpness: delta });
  }
  return turns.sort((p, q) => q.sharpness - p.sharpness);
}

// ---- placement -----------------------------------------------------------

function overlapScore(x, y, r, placed) {
  let score = 0;
  for (const other of placed) {
    const gap = Math.hypot(other.x - x, other.y - y) - (other.r + r) * 0.82;
    if (gap < 0) score += -gap;
  }
  return score;
}

function placeNear(cx, cy, spread, r, rng, width, height, placed, attempts = 18) {
  let best = null;
  let bestScore = Infinity;
  const margin = Math.min(r * 0.6, Math.min(width, height) * 0.08);
  for (let i = 0; i < attempts; i += 1) {
    const angle = rng() * Math.PI * 2;
    const dist = spread * Math.sqrt(rng());
    const x = clamp(cx + Math.cos(angle) * dist, margin, width - margin);
    const y = clamp(cy + Math.sin(angle) * dist, margin, height - margin);
    const score = overlapScore(x, y, r, placed);
    if (score < bestScore) {
      bestScore = score;
      best = { x, y };
      if (score === 0) break;
    }
  }
  return best;
}

// ---- elements ------------------------------------------------------------

function createConcentricCircles(letters, keyboard, profile, rng, width, height, minSide, palette, placed) {
  const circles = [];
  const ringCount = 3 + Math.round(clamp((keyboard.bpm - 40) / 180, 0, 1) * 4);
  const source = letters.length
    ? letters.slice(0, 5)
    : [{ key: null, share: 0.4 + rng() * 0.2, colorIndex: Math.floor(rng() * PALETTE_SIZE), x: width * (0.3 + rng() * 0.4), y: height * (0.3 + rng() * 0.4) }];

  source.forEach((letter, index) => {
    const isTop = index < 3;
    const r = clamp(
      minSide * (isTop ? 0.07 + letter.share * 0.42 : 0.035 + letter.share * 0.2) * (0.9 + profile.exploration * 0.25),
      minSide * 0.03,
      minSide * 0.25
    );
    const spot = placeNear(letter.x, letter.y, minSide * 0.12, r, rng, width, height, placed);
    const rings = [];
    const n = isTop ? ringCount : Math.max(2, ringCount - 2);
    for (let i = 0; i < n; i += 1) {
      const t = 1 - i / n;
      const colorIndex = (letter.colorIndex + i * (1 + Math.floor(rng() * 3))) % PALETTE_SIZE;
      rings.push({ r: r * t, color: palette.palette[colorIndex] });
    }
    circles.push({
      x: spot.x,
      y: spot.y,
      r,
      rings,
      core: rng() < 0.55 ? palette.ink : palette.palette[(letter.colorIndex + 3) % PALETTE_SIZE],
      glow: palette.palette[letter.colorIndex],
      outline: rng() < 0.6,
      letter: letter.key,
      colorName: BRAND_NAMES[letter.colorIndex],
      source: letter.key ? 'keys' : 'profile'
    });
    placed.push({ x: spot.x, y: spot.y, r });
  });
  return circles;
}

function createColorFields(letters, profile, rng, width, height, minSide, palette, steer) {
  const count = 2 + Math.round(profile.exploration * 2);
  const fields = [];
  for (let i = 0; i < count; i += 1) {
    const letter = letters[i % Math.max(1, letters.length)];
    const colorIndex = steer.fieldColors
      ? steer.fieldColors[i % steer.fieldColors.length]
      : letter ? (letter.colorIndex + i * 2) % PALETTE_SIZE : Math.floor(rng() * PALETTE_SIZE);
    fields.push({
      x: letter ? clamp(letter.x + (rng() - 0.5) * width * 0.3, 0, width) : rng() * width,
      y: letter ? clamp(letter.y + (rng() - 0.5) * height * 0.3, 0, height) : rng() * height,
      r: minSide * (0.3 + rng() * 0.25) * (0.75 + profile.exploration * 0.5),
      color: palette.palette[colorIndex],
      alpha: 0.12 + rng() * 0.1,
      source: letter ? 'keys' : 'profile'
    });
  }
  return fields;
}

function createGrids(keyboard, profile, rng, width, height, minSide, palette, placed) {
  // Regular typing (low variability) → more ordered grids.
  const order = clamp(1 - keyboard.variability / 1.2, 0, 1);
  const count = Math.round(order * 2 + profile.stability * 1.2);
  const grids = [];
  for (let i = 0; i < count; i += 1) {
    const cols = 3 + Math.floor(rng() * 4);
    const rows = 2 + Math.floor(rng() * 4);
    const cell = minSide * (0.018 + rng() * 0.022);
    const r = Math.hypot(cols, rows) * cell * 0.5;
    const spot = placeNear(rng() * width, rng() * height, minSide * 0.4, r, rng, width, height, placed);
    const a = Math.floor(rng() * PALETTE_SIZE);
    grids.push({
      x: spot.x,
      y: spot.y,
      cols,
      rows,
      cell,
      rotation: (rng() - 0.5) * 0.9,
      colors: [palette.palette[a], rng() < 0.5 ? palette.ink : palette.palette[(a + 3) % PALETTE_SIZE]],
      gapColor: palette.background,
      source: 'rhythm'
    });
    placed.push({ x: spot.x, y: spot.y, r });
  }
  return grids;
}

function createPlanes(profile, rng, width, height, minSide, palette, placed, letters, steer) {
  const count = Math.round((3 + profile.energy * 3 + profile.impulsiveness * 2) * steer.planes);
  const planes = [];
  for (let i = 0; i < count; i += 1) {
    const pick = rng();
    const type = pick < 0.25 + profile.impulsiveness * 0.3 ? 'wedge' : pick < 0.75 ? 'quad' : 'semicircle';
    const size = minSide * (type === 'wedge' ? 0.3 + rng() * 0.35 : 0.1 + rng() * 0.16);
    const anchor = letters[i % Math.max(1, letters.length)];
    const spot = placeNear(
      anchor ? anchor.x : width * 0.5,
      anchor ? anchor.y : height * 0.5,
      minSide * 0.45,
      size * 0.35,
      rng,
      width,
      height,
      placed,
      10
    );
    const colorIndex = Math.floor(rng() * PALETTE_SIZE);
    planes.push({
      type,
      x: spot.x,
      y: spot.y,
      size,
      aspect: type === 'wedge' ? 0.08 + rng() * 0.12 : 0.45 + rng() * 0.6,
      skew: (rng() - 0.5) * 0.5,
      rotation: rng() * Math.PI * 2,
      color: palette.palette[colorIndex],
      alpha: 0.55 + rng() * 0.35,
      outline: rng() < 0.4,
      source: 'profile'
    });
  }
  return planes;
}

function createLines(path, turns, mouse, profile, rng, width, height, minSide, steer) {
  const count = Math.round((4 + profile.impulsiveness * 6 + clamp(average(mouse.directionChanges || [0]), 0, 1.5) * 3) * steer.lines);
  const anchors = turns.length ? turns : path;
  const lines = [];
  for (let i = 0; i < count; i += 1) {
    const anchor = anchors.length ? anchors[i % anchors.length] : null;
    const x = anchor ? anchor.x : rng() * width;
    const y = anchor ? anchor.y : rng() * height;
    const baseAngle = anchor && anchor.angle !== undefined ? anchor.angle : rng() * Math.PI;
    const angle = baseAngle + (rng() - 0.5) * 0.5;
    const length = minSide * (0.25 + rng() * 0.7);
    const bias = rng(); // how far the line extends on each side of its anchor
    const heavy = rng() < 0.18 + profile.energy * 0.2;
    lines.push({
      x1: x - Math.cos(angle) * length * bias,
      y1: y - Math.sin(angle) * length * bias,
      x2: x + Math.cos(angle) * length * (1 - bias),
      y2: y + Math.sin(angle) * length * (1 - bias),
      width: heavy ? 3.5 + profile.energy * 5 : 1 + rng() * 1.6,
      parallel: rng() < 0.22 ? 2 + Math.floor(rng() * 3) : 1,
      spacing: 5 + rng() * 7,
      anchor: anchor ? { x, y } : null,
      source: anchor ? 'mouse' : 'profile'
    });
  }
  return lines;
}

function createArcs(circles, mouse, profile, rng, minSide) {
  const curl = clamp(average(mouse.directionChanges || [0]) / 1.2, 0, 1);
  const count = 1 + Math.round(curl * 2 + profile.exploration);
  const arcs = [];
  for (let i = 0; i < count; i += 1) {
    const host = circles[i % Math.max(1, circles.length)];
    if (!host) break;
    const start = rng() * Math.PI * 2;
    arcs.push({
      x: host.x + (rng() - 0.5) * host.r * 0.6,
      y: host.y + (rng() - 0.5) * host.r * 0.6,
      r: host.r * (1.25 + rng() * 0.9) + minSide * 0.02,
      start,
      end: start + Math.PI * (0.45 + rng() * 0.8),
      width: 1.5 + rng() * 2.5 + profile.energy * 2,
      source: 'mouse'
    });
  }
  return arcs;
}

function createGesture(path, mouse, profile, palette, rng, letters, minSide) {
  if (path.length < 4) return null;
  const xs = path.map((p) => p.x);
  const ys = path.map((p) => p.y);
  const spread = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  if (spread < 2500) return null;
  const speed = clamp(average(mouse.speedSamples || [0]) / 0.8, 0, 1);
  const colorIndex = letters[0] ? (letters[0].colorIndex + 2) % PALETTE_SIZE : Math.floor(rng() * PALETTE_SIZE);
  // A long wander would read as a scribble: keep only the path's main sweeps.
  let points = simplifyRdp(path, Math.max(12, minSide * 0.05));
  if (points.length > 14) {
    const step = (points.length - 1) / 13;
    points = Array.from({ length: 14 }, (_, i) => points[Math.round(i * step)]);
  }
  if (points.length < 3) points = path;
  return {
    points,
    width: 2.5 + speed * 5 + profile.energy * 2,
    color: palette.ink,
    band: palette.palette[colorIndex],
    bandWidth: 5 + speed * 7,
    bandOffset: 6 + rng() * 6,
    source: 'mouse'
  };
}

/**
 * Cursor rests, on the full (not down-sampled) event stream: a gap of ≥ 300 ms with < 5 px
 * of movement. Nearby rests merge. Shared with the flashback so both show the same pauses.
 */
export function detectPauses(events) {
  const pauses = [];
  for (let i = 1; i < (events || []).length; i += 1) {
    const prev = events[i - 1];
    const cur = events[i];
    const dt = cur.timestamp - prev.timestamp;
    if (dt < PAUSE_THRESHOLD_MS || Math.hypot(cur.x - prev.x, cur.y - prev.y) >= MIN_PAUSE_DISTANCE) continue;
    const last = pauses[pauses.length - 1];
    if (last && Math.hypot(last.x - prev.x, last.y - prev.y) < 20) {
      last.duration += dt;
    } else {
      pauses.push({ x: prev.x, y: prev.y, duration: dt, timestamp: cur.timestamp });
    }
  }
  return pauses;
}

function createHalos(allPauses, rng, width, height, minSide, palette) {
  const pauses = [...allPauses].sort((a, b) => b.duration - a.duration || a.timestamp - b.timestamp).slice(0, 5);
  return pauses.map((pause) => {
    const colorIndex = Math.floor(rng() * PALETTE_SIZE);
    return {
      x: clamp(pause.x, 0, width),
      y: clamp(pause.y, 0, height),
      r: clamp(minSide * 0.018 + pause.duration * 0.012, minSide * 0.018, minSide * 0.075),
      duration: pause.duration,
      color: palette.palette[colorIndex],
      glow: palette.palette[(colorIndex + 3) % PALETTE_SIZE],
      source: 'pause'
    };
  });
}

function createZigzags(keyboard, profile, rng, width, height, minSide, steer) {
  const count = Math.round((keyboard.burstScore * 3 + profile.energy * 1.5) * steer.zigzags);
  const zigzags = [];
  for (let i = 0; i < count; i += 1) {
    zigzags.push({
      x: rng() * width,
      y: rng() * height,
      length: minSide * (0.12 + rng() * 0.18),
      amplitude: minSide * (0.012 + rng() * 0.02),
      teeth: 5 + Math.floor(rng() * 7),
      rotation: rng() * Math.PI * 2,
      width: 1.5 + rng() * 2,
      source: 'rhythm'
    });
  }
  return zigzags;
}

function createDetails(letters, profile, rng, width, height, minSide, palette) {
  const count = 16 + Math.round(profile.exploration * 22);
  const kinds = ['dot', 'dot', 'square', 'cross', 'semicircle', 'ring'];
  const details = [];
  for (let i = 0; i < count; i += 1) {
    const letter = letters.length ? letters[(i + 3) % letters.length] : null;
    const nearLetter = letter && rng() < 0.5;
    const colorIndex = letter ? (letter.colorIndex + i) % PALETTE_SIZE : Math.floor(rng() * PALETTE_SIZE);
    details.push({
      type: kinds[Math.floor(rng() * kinds.length)],
      x: nearLetter ? clamp(letter.x + (rng() - 0.5) * minSide * 0.5, 0, width) : rng() * width,
      y: nearLetter ? clamp(letter.y + (rng() - 0.5) * minSide * 0.5, 0, height) : rng() * height,
      size: minSide * (0.006 + rng() * 0.018),
      rotation: rng() * Math.PI * 2,
      color: rng() < 0.25 ? palette.ink : palette.palette[colorIndex],
      source: nearLetter ? 'keys' : 'profile'
    });
  }
  return details;
}
