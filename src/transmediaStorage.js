// Shared localStorage contract for the transmedia flow.
// Keys must stay stable: `experiencia_{0..3}_data`, `experiencia_{0..3}_complete`.
export const EXPERIENCIA_COUNT = 4;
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

/** @returns {boolean} true when every station (0..3) is marked complete */
export function areAllExperienciasComplete(count = EXPERIENCIA_COUNT) {
  return Array.from({ length: count }, (_, i) => i).every(isExperienciaComplete);
}

/** Remove per-experience data + completion flags (keeps unrelated keys). */
export function clearExperienciaData(count = EXPERIENCIA_COUNT) {
  for (let i = 0; i < count; i += 1) {
    safeStorageRemove(experienciaDataKey(i));
    safeStorageRemove(experienciaCompleteKey(i));
  }
}

/** Full reset: per-experience data + the aggregate flag. */
export function clearAllTransmediaData(count = EXPERIENCIA_COUNT) {
  clearExperienciaData(count);
  safeStorageRemove(EXPERIENCIAS_ALL_COMPLETE_KEY);
}
