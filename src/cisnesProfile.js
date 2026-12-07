// "Cisnes reflejando elefantes": the answer options and the profile they produce.
// Pure data + math (no DOM) so the station and the final artwork can share it.
import { clamp } from './utils.js';

/**
 * Placeholders until the final images exist. `possible: false` marks the figure that
 * cannot really be formed with the sheet; `energy` is what each choice says about the
 * visitor (0 calm … 1 intense). Replace `label` freely; keep `id` stable.
 */
export const CISNES_OPTIONS = Object.freeze([
  { id: 'imagen-1', label: 'Imagen 1', possible: true, energy: 0.3 },
  { id: 'imagen-2', label: 'Imagen 2', possible: true, energy: 0.65 },
  { id: 'imagen-3', label: 'Imagen 3', possible: false, energy: 0.85 }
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
