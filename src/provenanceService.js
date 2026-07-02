export const provenanceConfig = {
  project: 'Paralelo Transmedia',
  marker: 'PARALELO-ART',
  version: '1.0.0'
};

export function createOriginToken(seed = '') {
  const raw = `${provenanceConfig.marker}:${provenanceConfig.version}:${seed}`;
  let hash = 2166136261;

  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return `${provenanceConfig.marker}-${hex}`;
}
