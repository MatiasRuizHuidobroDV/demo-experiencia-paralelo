import { average, standardDeviation, clamp } from './utils.js';
import { MIN_PAUSE_DISTANCE, PAUSE_THRESHOLD_MS } from './constants.js';

export function analyzeBehavior({ mouseEvents, keyEvents }) {
  return {
    mouse: analyzeMouse(mouseEvents),
    keyboard: analyzeKeyboard(keyEvents)
  };
}

export function analyzeMouse(events) {
  if (events.length < 2) {
    return {
      speedSamples: [0],
      accelerationSamples: [0],
      directionSamples: [0],
      directionChanges: [0],
      density: 0.02,
      pauses: [],
      areaRatio: 0.05,
      pathLength: 0
    };
  }

  const sample = events.length > 500 ? events.filter((_, index) => index % 2 === 0) : events;
  const width = window.innerWidth;
  const height = window.innerHeight;
  const speeds = [];
  const accelerations = [];
  const directions = [];
  const directionChanges = [];
  const pauses = [];
  let pathLength = 0;
  let previousSpeed = 0;
  let previousDirection = null;
  let pauseCandidate = null;

  for (let i = 1; i < sample.length; i += 1) {
    const previous = sample[i - 1];
    const current = sample[i];
    const dt = Math.max(1, current.timestamp - previous.timestamp);
    const dx = current.x - previous.x;
    const dy = current.y - previous.y;
    const distance = Math.hypot(dx, dy);
    const speed = distance / dt;
    const direction = Math.atan2(dy, dx);

    pathLength += distance;
    speeds.push(speed);
    directions.push(direction);

    if (previousDirection !== null) {
      let delta = Math.abs(direction - previousDirection);
      if (delta > Math.PI) delta = 2 * Math.PI - delta;
      directionChanges.push(delta);
    }

    accelerations.push(Math.abs(speed - previousSpeed) / dt);

    if (distance < MIN_PAUSE_DISTANCE && dt >= PAUSE_THRESHOLD_MS) {
      if (!pauseCandidate) {
        pauseCandidate = { x: previous.x, y: previous.y, duration: dt, speedBeforePause: previousSpeed };
      } else {
        pauseCandidate.duration += dt;
      }
    } else if (pauseCandidate) {
      pauses.push({ ...pauseCandidate });
      pauseCandidate = null;
    }

    previousSpeed = speed;
    previousDirection = direction;
  }

  if (pauseCandidate) {
    pauses.push({ ...pauseCandidate });
  }

  const bounding = calculateBounds(sample);
  const areaRatio = (bounding.width * bounding.height) / (width * height);
  const density = Math.min(1, sample.length / Math.max(1, bounding.width * bounding.height / 6000));

  return {
    speedSamples: speeds,
    accelerationSamples: accelerations,
    directionSamples: directions,
    directionChanges,
    density,
    pauses,
    areaRatio: clamp(areaRatio, 0.01, 1),
    pathLength
  };
}

export function calculateBounds(points) {
  const xs = points.map((item) => item.x);
  const ys = points.map((item) => item.y);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
    width: Math.max(1, Math.max(...xs) - Math.min(...xs)),
    height: Math.max(1, Math.max(...ys) - Math.min(...ys))
  };
}

export function analyzeKeyboard(events) {
  if (events.length < 2) {
    return {
      bpm: 28,
      regularity: 1,
      variability: 1,
      burstScore: 0.1,
      totalKeys: events.length,
      keyUsage: {}
    };
  }

  const intervals = [];
  for (let i = 1; i < events.length; i += 1) {
    intervals.push(events[i].timestamp - events[i - 1].timestamp);
  }

  const averageInterval = average(intervals);
  const std = standardDeviation(intervals, averageInterval);
  const bpm = clamp(60000 / averageInterval, 20, 220);
  const regularity = clamp(std / averageInterval, 0, 1.5);
  const variability = clamp(std / Math.max(1, averageInterval), 0, 1.5);
  const burstScore = clamp(intervals.filter((interval) => interval < 180).length / intervals.length, 0, 1);
  const ignoreKeys = new Set([' ', 'a', 'e', 'i', 'o', 'u', 'á', 'é', 'í', 'ó', 'ú', 'ü']);
  const keyUsage = {};

  events.forEach(({ key, keyType }) => {
    const normalized = key.toLowerCase();
    if (keyType === 'character' && normalized.length === 1 && /^[a-zñáéíóúü]$/.test(normalized)) {
      if (!ignoreKeys.has(normalized)) {
        keyUsage[normalized] = (keyUsage[normalized] || 0) + 1;
      }
    }
  });

  return {
    bpm,
    regularity,
    variability,
    burstScore,
    totalKeys: events.length,
    keyUsage
  };
}

export function computeBehaviorProfile(features) {
  const { mouse, keyboard } = features;
  const avgSpeed = average(mouse.speedSamples);
  const avgAcceleration = average(mouse.accelerationSamples);

  const normalizedSpeed = clamp(avgSpeed / 0.7, 0, 1);
  const normalizedBpm = clamp((keyboard.bpm - 40) / 180, 0, 1);
  const normalizedAcceleration = clamp(avgAcceleration / 0.01, 0, 1);
  const normalizedArea = clamp(mouse.areaRatio * 2, 0, 1);

  return {
    energy: clamp((normalizedSpeed * 0.7 + normalizedBpm * 0.5) / 1.2, 0, 1),
    stability: clamp(1 - keyboard.regularity * 0.9, 0, 1),
    impulsiveness: clamp((normalizedAcceleration * 0.7 + keyboard.burstScore * 0.9) / 1.6, 0, 1),
    exploration: clamp((normalizedArea * 0.6 + mouse.density * 0.4 + keyboard.totalKeys / 80) / 1.5, 0, 1)
  };
}

export async function computeSeed(profile) {
  const payload = new TextEncoder().encode(JSON.stringify(profile));
  const hashBuffer = await crypto.subtle.digest('SHA-256', payload);
  const view = new DataView(hashBuffer);
  return view.getUint32(0, false);
}

export function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
