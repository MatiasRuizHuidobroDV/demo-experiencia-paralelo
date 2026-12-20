// "Cisnes reflejando elefantes": the answer options and the profile they produce.
// Pure data + math (no DOM) so the station and the final artwork can share it.
import { clamp } from './utils.js';

/**
 * The two possible responses, shown as the `_RESULTADO` images. `possible: false` marks a
 * figure that cannot really be formed with the sheet; `energy` is what each choice says
 * about the visitor (0 calm … 1 intense). Replace `label` freely; keep `id` stable.
 */
export const CISNES_OPTIONS = Object.freeze([
  {
    id: 'imagen-1',
    label: 'Imagen 1',
    image: new URL('./img/PARALELO_BETA06_A5_02_INTERMEDIA_RESULTADO_0.png', import.meta.url).href,
    possible: true,
    energy: 0.3,
    effect: 'Calma: menos planos, tonos fríos'
  },
  {
    id: 'imagen-2',
    label: 'Imagen 2',
    image: new URL('./img/PARALELO_BETA06_A5_02_INTERMEDIA_RESULTADO_180.png', import.meta.url).href,
    possible: true,
    energy: 0.65,
    effect: 'Energía: más planos y quiebres, tonos cálidos'
  }
]);

/** How much this station's profile weighs against the recorded behaviour of the others. */
export const CISNES_PROFILE_WEIGHT = 0.3;

const PROFILE_AXES = ['energy', 'stability', 'impulsiveness', 'exploration'];

/**
 * How many and which figures the visitor reports → the same four axes as the art engine.
 * - more figures        → more exploration
 * - real figures        → more stability
 * - the impossible one  → less stability, more impulsiveness
 * - which ones          → energy (mean of the chosen options)
 * @param {string[]} selectedIds
 * @returns {{energy:number, stability:number, impulsiveness:number, exploration:number} | null}
 */
export function computeCisnesProfile(selectedIds) {
  const chosen = CISNES_OPTIONS.filter((option) => selectedIds.includes(option.id));
  if (!chosen.length) return null;

  const real = chosen.filter((option) => option.possible).length;
  const illusion = chosen.length - real;
  const energy = chosen.reduce((sum, option) => sum + option.energy, 0) / chosen.length;

  return {
    energy: clamp(energy, 0, 1),
    stability: clamp(0.5 + 0.2 * real - 0.35 * illusion, 0, 1),
    impulsiveness: clamp(0.2 + 0.5 * illusion + 0.05 * (chosen.length - 1), 0, 1),
    exploration: clamp(0.2 + 0.25 * chosen.length, 0, 1)
  };
}

/** Weighted mix of two profiles; `weight` is the share of `other`. */
export function blendProfiles(base, other, weight = CISNES_PROFILE_WEIGHT) {
  return Object.fromEntries(
    PROFILE_AXES.map((axis) => [axis, clamp(base[axis] * (1 - weight) + other[axis] * weight, 0, 1)])
  );
}

/**
 * How each answer steers the composition itself (see `generateComposition`). Multipliers
 * scale element counts; `fieldColors` are brand colour indices (0 turquesa, 1 rosa,
 * 2 amarillo, 3 azul, 4 rojo) used for the colour washes.
 */
export const CISNES_STEER = Object.freeze({
  'imagen-1': { planes: 0.5, zigzags: 0.4, lines: 0.6, fieldColors: [0, 3] }, // calm: cool tones, few sharp forms
  'imagen-2': { planes: 1.6, zigzags: 1.8, lines: 1.4, fieldColors: [4, 2] }  // energetic: warm tones, many sharp forms
});

/** Neutral steer: changes nothing in the composition. */
export const NEUTRAL_STEER = Object.freeze({ planes: 1, zigzags: 1, lines: 1, fieldColors: null });

/**
 * Average of the chosen answers' steers (multipliers averaged, colours united).
 * @param {string[]} selectedIds
 */
export function cisnesSteer(selectedIds) {
  const chosen = selectedIds.map((id) => CISNES_STEER[id]).filter(Boolean);
  if (!chosen.length) return NEUTRAL_STEER;
  const mean = (key) => chosen.reduce((sum, steer) => sum + steer[key], 0) / chosen.length;
  const colors = [...new Set(chosen.flatMap((steer) => steer.fieldColors))];
  return { planes: mean('planes'), zigzags: mean('zigzags'), lines: mean('lines'), fieldColors: colors };
}
