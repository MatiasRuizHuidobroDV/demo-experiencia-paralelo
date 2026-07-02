import { clamp, average, hexToHsl, adjustHsl, addOpacity } from './utils.js';
import { createLogoMotifs } from './logoService.js';
import { createOriginToken } from './provenanceService.js';

export function generatePalette(profile) {
  const brandHex = ['#00adc8', '#f49dd3', '#185d1a', '#f4c153', '#4773fc', '#e7503b'];
  const palette = brandHex.map(hexToHsl);
  const detailPalette = [
    adjustHsl(palette[0], 10, -6),
    adjustHsl(palette[1], 8, -6),
    adjustHsl(palette[2], 10, -10),
    adjustHsl(palette[3], 10, -8),
    adjustHsl(palette[4], 12, -8),
    adjustHsl(palette[5], 8, -6)
  ];

  return {
    background: 'hsl(42, 14%, 96%)',
    backgroundSoft: 'hsl(42, 18%, 90%)',
    palette,
    detailPalette,
    accent: palette[5],
    main: palette[0],
    lineAccent: 'hsl(15, 8%, 12%)'
  };
}

export function generateComposition(captureData, features, profile, rng, palette, width, height) {
  const masterNodes = selectMasterNodes(features.mouse, features.keyboard, rng, width, height);
  const families = clusterMasterNodes(masterNodes, rng);
  const shapes = [];

  const shapeGenerators = [
    ...new Array(3).fill('dominant'),
    ...new Array(6).fill('secondary'),
    ...new Array(10).fill('detail')
  ];

  const totalScreenArea = width * height;
  const maxShapeArea = totalScreenArea * 0.55;

  if (families.length) {
    shapeGenerators.forEach((layerType) => {
      const family = selectWeightedFamily(families, rng);
      const shape = createShape(layerType, family, features, profile, rng, width, height, palette, shapes);
      if (shape) shapes.push(shape);
    });
  }

  const initialArea = shapes.reduce((sum, shape) => sum + Math.PI * Math.pow(shape.size * 0.5, 2), 0);
  const overallScale = initialArea > maxShapeArea ? Math.sqrt(maxShapeArea / initialArea) : 1;
  if (overallScale < 1) {
    shapes.forEach((shape) => {
      shape.size *= overallScale;
      shape.radius *= overallScale;
    });
  }

  return {
    width,
    height,
    palette,
    shapes,
    structureLines: createStructureLines(profile, rng, width, height, palette),
    brushStrokes: createBrushStrokes(profile, rng, width, height, palette, captureData.mouseEvents, features.mouse),
    textures: createTextureMarks(features, profile, rng, width, height, palette),
    logoMotifs: createLogoMotifs(profile, rng, width, height),
    interactionTrail: createInteractionTrail(captureData.mouseEvents, features.mouse, palette, width, height),
    originMarker: createOriginToken(`${width}x${height}:${profile.energy}:${profile.impulsiveness}`),
    profile
  };
}

function selectMasterNodes(mouse, keyboard, rng, width, height) {
  const keys = keyboard && keyboard.keyUsage ? Object.entries(keyboard.keyUsage) : [];
  const totalKeyCount = keys.reduce((sum, [, count]) => sum + count, 0) || 1;
  const totalScreenArea = width * height;
  const maxShapeArea = totalScreenArea * 0.65;

  if (!keys.length) {
    return [];
  }

  const anchors = [];
  const sortedKeys = keys.sort((a, b) => b[1] - a[1]).slice(0, 6);
  sortedKeys.forEach(([key, count]) => {
    const share = count / totalKeyCount;
    const position = mapKeyToPosition(key, width, height);
    anchors.push({
      x: position.x,
      y: position.y,
      importance: 0.9 + share * 2.2,
      radius: 80 + share * 180,
      weight: share,
      targetArea: share * maxShapeArea
    });
  });

  anchors.sort((a, b) => b.importance - a.importance);
  const pickCount = Math.min(3, Math.max(1, Math.ceil(anchors.length * 0.35)));
  const topAnchors = anchors.slice(0, pickCount);
  const totalWeight = topAnchors.reduce((sum, anchor) => sum + (anchor.weight || 0.1), 0) || 1;

  return topAnchors.map((anchor) => ({
    x: anchor.x,
    y: anchor.y,
    importance: clamp(anchor.importance, 0.5, 4),
    radius: anchor.radius,
    weight: (anchor.weight || 0.1) / totalWeight,
    targetArea: anchor.targetArea || maxShapeArea * 0.2
  }));
}

function mapKeyToPosition(key, width, height) {
  const layouts = ['qwertyuiop', 'asdfghjklñ', 'zxcvbnm'];
  for (let rowIndex = 0; rowIndex < layouts.length; rowIndex += 1) {
    const row = layouts[rowIndex];
    const columnIndex = row.indexOf(key);
    if (columnIndex !== -1) {
      return {
        x: width * ((columnIndex + 1) / (row.length + 1)),
        y: [0.18, 0.52, 0.82][rowIndex] * height
      };
    }
  }
  return { x: width * 0.5, y: height * 0.52 };
}

function createInteractionTrail(mouseEvents, mouseFeatures, palette, width, height) {
  const sample = mouseEvents.length > 120 ? mouseEvents.filter((_, index) => index % Math.ceil(mouseEvents.length / 120) === 0) : mouseEvents;
  const points = sample.map((event) => ({ x: event.x, y: event.y }));
  if (!points || points.length < 3) return null;
  const motionIntensity = clamp(mouseFeatures.pathLength / 9000, 0, 1);
  const pulsePoints = mouseFeatures.pauses.slice(0, 4).map((pause) => ({
    x: clamp(pause.x / window.innerWidth, 0, 1) * width,
    y: clamp(pause.y / window.innerHeight, 0, 1) * height,
    radius: clamp(16 + pause.duration * 0.05, 16, 48)
  }));

  // desaturate main color and make it subtle/watery
  const desat = adjustHsl(palette.main, 6, -48);
  return {
    points,
    color: desat,
    width: 1 + motionIntensity * 3,
    opacity: 0.08 + motionIntensity * 0.12,
    pulsePoints
  };
}

function clusterMasterNodes(nodes, rng) {
  if (!nodes.length) {
    return [];
  }

  const clusters = [];
  const visited = new Array(nodes.length).fill(false);
  const eps = 180;

  for (let i = 0; i < nodes.length; i += 1) {
    if (visited[i]) continue;
    const seedNode = nodes[i];
    const cluster = [seedNode];
    visited[i] = true;

    for (let j = i + 1; j < nodes.length; j += 1) {
      if (visited[j]) continue;
      const other = nodes[j];
      const distance = Math.hypot(seedNode.x - other.x, seedNode.y - other.y);
      if (distance < eps) {
        cluster.push(other);
        visited[j] = true;
      }
    }

    const center = averagePoint(cluster);
    clusters.push({
      x: center.x,
      y: center.y,
      direction: rng() * Math.PI * 2,
      density: clamp(cluster.length / 3, 0.3, 1),
      colorShift: Math.floor(rng() * 32)
    });
  }

  return clusters;
}

function averagePoint(points) {
  const sum = points.reduce((acc, point) => ({ x: acc.x + point.x, y: acc.y + point.y }), { x: 0, y: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

function createShape(layerType, family, features, profile, rng, width, height, palette, existingShapes) {
  const baseSize = {
    dominant: 120 + rng() * 140,
    secondary: 50 + rng() * 42,
    detail: 14 + rng() * 24
  }[layerType];

  const maxSize = layerType === 'dominant'
    ? Math.min(width, height) * 0.42
    : layerType === 'secondary'
      ? Math.min(width, height) * 0.22
      : Math.min(width, height) * 0.098;

  const size = clamp(
    baseSize * (0.75 + family.density * 0.52 + (family.weight || 0.1) * 0.68) * (1 + profile.exploration * 0.18),
    layerType === 'dominant' ? 100 : layerType === 'secondary' ? 32 : 10,
    maxSize
  );

  const opacity = layerType === 'dominant'
    ? clamp(0.92 + rng() * 0.08, 0.88, 1)
    : layerType === 'secondary'
      ? clamp(0.72 + rng() * 0.14, 0.6, 0.86)
      : clamp(0.5 + rng() * 0.16, 0.42, 0.72);

  const shape = {
    type: determineShapeType(layerType, profile.energy, profile.impulsiveness, average(features.mouse.directionChanges || [0]), rng()),
    x: 0,
    y: 0,
    size,
    rotation: rng() * Math.PI * 2,
    color: chooseShapeColor(layerType, rng(), palette, family),
    opacity,
    layerType,
    stroke: layerType === 'detail' ? 'rgba(14, 18, 28, 0.18)' : null,
    radius: size * 0.52
  };

  const padding = layerType === 'detail' ? 16 : layerType === 'secondary' ? 36 : 62;
  const minDistance = shape.radius + padding;
  const position = findNonOverlappingPosition(family, layerType, width, height, rng, minDistance, existingShapes || []);

  if (!position) return null;
  shape.x = position.x;
  shape.y = position.y;
  return shape;
}

function findNonOverlappingPosition(family, layerType, width, height, rng, minDistance, existingShapes) {
  const maxAttempts = layerType === 'dominant' ? 24 : layerType === 'secondary' ? 18 : 14;
  let bestCandidate = null;
  let bestScore = Infinity;
  const acceptableScore = layerType === 'dominant' ? 10 : layerType === 'secondary' ? 24 : 42;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const candidate = placeShape(family, layerType, width, height, rng);
    const score = computeConflict(candidate, minDistance, existingShapes, layerType);
    if (score <= acceptableScore) return candidate;
    if (score < bestScore) {
      bestScore = score;
      bestCandidate = candidate;
    }
  }

  return bestCandidate || placeShape(family, layerType, width, height, rng);
}

function computeConflict(candidate, minDistance, existingShapes, layerType) {
  if (!existingShapes.length) return 0;
  let totalPenalty = 0;
  let conflicts = 0;
  const loosenFactor = layerType === 'detail' ? 0.55 : layerType === 'secondary' ? 0.78 : 1;

  existingShapes.forEach((shape) => {
    const distance = Math.hypot(shape.x - candidate.x, shape.y - candidate.y);
    const shapeRadius = shape.radius || shape.size * 0.5;
    const requiredDistance = shapeRadius + minDistance;
    const gap = distance - requiredDistance;
    if (gap < 0) {
      conflicts += 1;
      totalPenalty += Math.pow(Math.abs(gap) + 3, 1.85) * loosenFactor;
    } else if (gap < 24) {
      totalPenalty += (24 - gap) * 0.14 * loosenFactor;
    }
  });

  return totalPenalty + conflicts * 3.2 * loosenFactor;
}

function selectWeightedFamily(families, rng) {
  const totalWeight = families.reduce((sum, family) => sum + (family.weight || 0.1), 0);
  let target = rng() * totalWeight;
  for (const family of families) {
    target -= family.weight || 0.1;
    if (target <= 0) return family;
  }
  return families[0];
}

function determineShapeType(layerType, energy, impulsiveness, directionChange, pick) {
  if (layerType === 'detail') {
    if (pick > 0.65) return 'dot';
    return pick > 0.35 ? 'line' : 'triangle';
  }
  if (directionChange > 1.2) return pick < 0.6 ? 'triangle' : 'rectangle';
  if (energy > 0.7 && pick < 0.6) return 'triangle';
  if (impulsiveness > 0.65 && pick < 0.45) return 'rectangle';
  if (layerType === 'dominant') return pick > 0.45 ? 'circle' : 'triangle';
  if (layerType === 'secondary') return pick < 0.55 ? 'rectangle' : 'circle';
  return pick < 0.5 ? 'triangle' : 'dot';
}

function chooseShapeColor(layerType, pick, palette, family) {
  const colors = [...palette.palette, ...(palette.detailPalette || palette.palette)];
  const index = Math.floor((family.colorShift + pick * colors.length) % colors.length);
  if (layerType === 'dominant') {
    return colors[index];
  }
  if (layerType === 'secondary') {
    return pick > 0.5 ? colors[(index + 2) % colors.length] : addOpacity(colors[(index + 1) % colors.length], 0.96);
  }
  if (pick > 0.75) return colors[(index + 4) % colors.length];
  return addOpacity(colors[index], 0.92);
}

function placeShape(family, layerType, width, height, rng) {
  const radius = layerType === 'dominant' ? 260 : layerType === 'secondary' ? 150 : 90;
  const distance = radius * (0.3 + rng() * 0.7);
  const angle = family.direction + rng() * Math.PI * 2;
  return {
    x: clamp(family.x + Math.cos(angle) * distance, 60, width - 60),
    y: clamp(family.y + Math.sin(angle) * distance, 60, height - 60)
  };
}

function createStructureLines(profile, rng, width, height, palette) {
  const lines = [];
  const count = 3 + Math.round(profile.impulsiveness * 5);
  const lineColors = [palette.lineAccent, palette.palette[0], palette.palette[5], palette.palette[3], palette.palette[1]];
  for (let i = 0; i < count; i += 1) {
    const strong = rng() < 0.45;
    const isVertical = rng() < 0.45;
    const startX = isVertical ? (rng() < 0.5 ? 0 : width) : rng() * width;
    const startY = isVertical ? rng() * height : (rng() < 0.5 ? 0 : height);
    const endX = isVertical ? startX + (rng() - 0.5) * width * 0.22 : (startX < width * 0.5 ? width : 0);
    const endY = isVertical ? (startY < height * 0.5 ? height : 0) : startY + (rng() - 0.5) * height * 0.22;
    lines.push({
      x1: startX,
      y1: startY,
      x2: clamp(endX, 0, width),
      y2: clamp(endY, 0, height),
      width: strong ? 5 + Math.round(profile.energy * 6) : 2 + Math.round(profile.energy * 5),
      color: strong ? `rgba(18, 18, 20, ${clamp(0.72 - profile.stability * 0.16, 0.34, 0.7)})` : addOpacity(lineColors[Math.floor(rng() * lineColors.length)], 0.88),
      type: strong ? 'hard' : 'soft'
    });
  }
  return lines;
}

function createBrushStrokes(profile, rng, width, height, palette, mouseEvents, mouseFeatures) {
  const strokes = [];
  const motionIntensity = clamp(mouseFeatures.pathLength / 9000, 0, 1);
  const mousePathStroke = mouseEvents.length > 6 ? createMousePathStroke(mouseEvents, palette, motionIntensity, rng) : null;

  if (mousePathStroke) {
    // create two categories: subtle (transparent replica) + artist (painterly strokes)
    const fullPalette = [...palette.palette, ...(palette.detailPalette || [])];
    const sampled = sampleMousePath(mouseEvents, 64);

    // subtle stroke: follows mouse, very low opacity, uses various palette colors as soft overlays
    const subtleColor = addOpacity(fullPalette[Math.floor(rng() * fullPalette.length)], 0.18 + motionIntensity * 0.2);
    strokes.push({
      type: 'subtle',
      points: sampled,
      color: subtleColor,
      thickness: clamp(6 + motionIntensity * 10, 4, 26),
      opacity: 0.08 + motionIntensity * 0.18
    });

    // artist strokes: stronger, appear where the mouse was; create 2-3 layered strokes with different colors
    const numArtist = 2 + Math.round(Math.min(2, motionIntensity * 2));
    for (let i = 0; i < numArtist; i += 1) {
      const base = fullPalette[(i + Math.floor(rng() * fullPalette.length)) % fullPalette.length];
      // slightly modify hue/lightness for variety
      const color = adjustHsl(base, (i % 2 ? 6 : -6), i * 4 - 6);
      const jittered = sampled.map((p, idx) => ({
        x: p.x + (rng() - 0.5) * 14 * (1 - idx / sampled.length),
        y: p.y + (rng() - 0.5) * 14 * (1 - idx / sampled.length)
      }));
      strokes.push({
        type: 'artist',
        points: jittered,
        color,
        thickness: clamp(14 + motionIntensity * 36 + rng() * 12, 10, 96),
        opacity: clamp(0.5 + motionIntensity * 0.4 - i * 0.12, 0.28, 1)
      });
    }

    return strokes;
  }

  const count = 1 + Math.round(profile.impulsiveness * 2);
  const types = ['broad', 'arc', 'swirl', 'split', 'splash'];
  const strokePalette = [...palette.palette.slice(0, -1), ...palette.detailPalette];

  for (let i = 0; i < count; i += 1) {
    const baseColor = strokePalette[Math.floor(rng() * strokePalette.length)];
    const strokeColor = rng() < 0.12 ? palette.lineAccent : baseColor;
    const energyFactor = 0.5 + profile.energy * 0.5;
    const impulseFactor = 0.6 + profile.impulsiveness * 0.4;

    strokes.push({
      type: types[Math.floor(rng() * types.length)],
      x: rng() * width,
      y: rng() * height,
      length: clamp(220 + energyFactor * 260 + rng() * 260, 160, Math.min(width, height) * 0.85),
      angle: rng() * Math.PI * 2,
      thickness: clamp(14 + impulseFactor * 24 + rng() * 16, 14, 68),
      color: strokeColor,
      opacity: 1,
      curve: clamp((rng() - 0.5) * 1.2 * impulseFactor, -0.65, 0.65),
      detail: rng(),
      spread: clamp(0.06 + rng() * 0.24, 0.05, 0.3),
      wobble: clamp(0.5 + rng() * 0.5, 0.5, 1)
    });
  }

  return strokes;
}

function sampleMousePath(points, maxPoints = 26) {
  if (points.length <= maxPoints) {
    return points.map((pt) => ({ x: pt.x, y: pt.y }));
  }

  const step = Math.max(1, Math.floor(points.length / maxPoints));
  return points.filter((_, index) => index % step === 0).map((pt) => ({ x: pt.x, y: pt.y }));
}

function derivePathRegion(points, width, height) {
  const count = points.length;
  const sum = points.reduce((acc, pt) => ({ x: acc.x + pt.x, y: acc.y + pt.y }), { x: 0, y: 0 });
  const center = { x: sum.x / count, y: sum.y / count };
  const radius = Math.max(60, Math.min(width, height) * 0.18);
  const maxDistance = points.reduce((best, pt) => Math.max(best, Math.hypot(pt.x - center.x, pt.y - center.y)), 0);

  return {
    x: clamp(center.x, 80, width - 80),
    y: clamp(center.y, 80, height - 80),
    radius: clamp(maxDistance * 0.9 + radius, 80, Math.min(width, height) * 0.45)
  };
}

function samplePointNearRegion(region, rng, width, height) {
  const angle = rng() * Math.PI * 2;
  const distance = rng() * region.radius;
  return {
    x: clamp(region.x + Math.cos(angle) * distance, 40, width - 40),
    y: clamp(region.y + Math.sin(angle) * distance, 40, height - 40)
  };
}

function createMousePathStroke(mouseEvents, palette, motionIntensity, rng) {
  const points = sampleMousePath(mouseEvents, 32);
  if (!points || points.length < 3) return null;

  // compute simple metrics to detect trivial or edge-anchored traces
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const bboxW = maxX - minX;
  const bboxH = maxY - minY;
  const bboxArea = bboxW * bboxH;
  const pathLength = points.reduce((sum, pt, i) => {
    if (i === 0) return 0;
    const dx = pt.x - points[i - 1].x;
    const dy = pt.y - points[i - 1].y;
    return sum + Math.hypot(dx, dy);
  }, 0);

  // ignore tiny jitter or traces located tightly at edges (likely accidental)
  const edgeMargin = 80;
  const nearEdge = (minX < edgeMargin) || (minY < edgeMargin) || (maxX > window.innerWidth - edgeMargin) || (maxY > window.innerHeight - edgeMargin);
  if (pathLength < 48 || bboxArea < 2500 || (nearEdge && pathLength < 160)) {
    return null;
  }

  const baseColor = palette.main;
  const thickness = clamp(12 + motionIntensity * 32, 12, 52);
  const opacity = clamp(0.28 + motionIntensity * 0.26, 0.28, 0.7);

  return {
    type: 'mousePath',
    points,
    color: baseColor,
    thickness,
    opacity,
    smooth: true
  };
}

function createTextureMarks(features, profile, rng, width, height, palette) {
  const marks = [];
  const count = 28 + Math.round(profile.exploration * 18);
  const colors = [...palette.palette, ...(palette.detailPalette || palette.palette)];

  for (let i = 0; i < count; i += 1) {
    const base = colors[i % colors.length];
    const type = rng() < 0.22 ? 'dot' : rng() < 0.48 ? 'halo' : rng() < 0.78 ? 'dash' : 'square';
    marks.push({
      x: rng() * width,
      y: rng() * height,
      radius: 4 + rng() * 18,
      squareSize: 6 + rng() * 20,
      thickness: clamp(1 + rng() * 2.2, 1, 3.6),
      length: 14 + rng() * 26,
      rotation: rng() * Math.PI * 2,
      color: addOpacity(base, clamp(0.08 + rng() * 0.14 + profile.stability * 0.05, 0.06, 0.26)),
      stroke: addOpacity(base, clamp(0.14 + rng() * 0.16, 0.14, 0.36)),
      type
    });
  }

  return marks;
}
