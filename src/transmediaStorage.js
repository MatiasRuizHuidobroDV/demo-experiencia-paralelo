// Shared localStorage contract for the transmedia flow.
// Keys must stay stable: `experiencia_{slot}_data`, `experiencia_{slot}_complete`.
// Slots come from the registry in ./experiences.js.
import { EXPERIENCE_SLOTS, getExperienceBySlot } from './experiences.js';

export const EXPERIENCIAS_ALL_COMPLETE_KEY = 'experiencias_all_complete';

export const experienciaDataKey = (index) => `experiencia_${index}_data`;
export const experienciaCompleteKey = (index) => `experiencia_${index}_complete`;

export function safeStorageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (error) {
    console.warn(`Unable to persist "${key}":`, error);
    return false;
  }
}

export function safeStorageRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* noop */
  }
}

export function isExperienciaComplete(index) {
  return safeStorageGet(experienciaCompleteKey(index)) === 'true';
}

/** @returns {boolean} true when every experience (every slot) is marked complete */
export function areAllExperienciasComplete() {
  return EXPERIENCE_SLOTS.every(isExperienciaComplete);
}

/** @returns {boolean} true while the finale experience is still waiting for the others */
export function isExperienciaLocked(index) {
  if (!getExperienceBySlot(index)?.finale) return false;
  return !EXPERIENCE_SLOTS.every((slot) => slot === index || isExperienciaComplete(slot));
}

/** Remove per-experience data + completion flags (keeps unrelated keys). */
export function clearExperienciaData() {
  for (const slot of EXPERIENCE_SLOTS) {
    safeStorageRemove(experienciaDataKey(slot));
    safeStorageRemove(experienciaCompleteKey(slot));
  }
}

/** Full reset: per-experience data + the aggregate flag. */
export function clearAllTransmediaData() {
  clearExperienciaData();
  safeStorageRemove(EXPERIENCIAS_ALL_COMPLETE_KEY);
}
