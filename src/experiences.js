// Registry of the four transmedia experiences — the single source of truth for their
// ids, numbers, artwork, pages, storage slots and flags. No other module should use
// bare 0–3 literals for an experience.
//
// Storage keys and page filenames are NOT renamed: `experiencia_{slot}_data` and
// `experiencia_{slot}_complete` (see transmediaStorage.js) keep the stored data valid.
//
// Array order = carousel display order (top to bottom when scrolling down).
// `slot` = storage slot = `?artwork=N` value = card identity. obraCompleta merges by
// ascending slot (EXPERIENCE_SLOTS), so the final artwork does not depend on carousel order.

const img = (file) => new URL(`./img/${file}`, import.meta.url).href;

/**
 * @typedef {object} Experience
 * @property {string}  id            Readable id, used by code that needs one experience.
 * @property {number}  number        Figma/reading number (1–4). Informational only.
 * @property {number}  slot          Storage slot 0–3 (`experiencia_{slot}_*`, `?artwork=slot`).
 * @property {string}  title         Spanish title on the card.
 * @property {string}  author
 * @property {string}  year
 * @property {string}  image         URL of the painting used on the card.
 * @property {string}  page          HTML page the card opens.
 * @property {boolean} demoArtwork   true → opens `demo.html?artwork=<slot>` (capture flow).
 * @property {boolean} passwordGated true → password screen before opening.
 * @property {boolean} autoComplete  true → marked complete at startup (station not developed yet).
 */

/** @type {ReadonlyArray<Experience>} */
export const EXPERIENCES = Object.freeze([
  {
    id: 'calle',
    number: 2,
    slot: 3,
    title: 'La calle entra en la casa',
    author: 'Umberto Boccioni',
    year: '1911',
    image: img('LA CALLE ENTRA EN LA CASA EXPERIENCIA2.jpg.jpeg'),
    page: 'experiencia1.html', // continues to burbujas.html
    demoArtwork: false,
    passwordGated: true,
    autoComplete: false,
  },
  {
    id: 'papilla',
    number: 3,
    slot: 2,
    title: 'Papilla Estelar',
    author: 'Remedios Varo',
    year: '1958',
    image: img('PAPILLA ESTELAR EXPERIENCIA 3.jpg.jpeg'),
    page: 'experiencia2.html',
    demoArtwork: false,
    passwordGated: false,
    autoComplete: false,
  },
  {
    id: 'cisnes',
    number: 4,
    slot: 0,
    title: 'Cisnes reflejando elefantes',
    author: 'Salvador Dalí',
    year: '1937',
    image: img('CISNES REFLEJADOS COMO ELEFANTES EXPERIENCIA 4.jpg.jpeg'),
    page: 'cisnes.html',
    demoArtwork: false,
    passwordGated: false,
    autoComplete: false,
  },
  {
    id: 'enigma',
    number: 1,
    slot: 1,
    title: 'El enigma de la hora',
    author: 'Giorgio de Chirico',
    year: '1911',
    image: img('EL ENIGMA DE LA HORA EXPERIENCIA.jpg.jpeg'),
    page: 'demo.html',
    demoArtwork: true,
    passwordGated: false,
    autoComplete: true,
  },
]);

/** Number of experiences (= cards in the carousel). */
export const EXPERIENCE_COUNT = EXPERIENCES.length;

/** Storage slots in ascending order (0..3). Use for merges and completion checks. */
export const EXPERIENCE_SLOTS = Object.freeze(EXPERIENCES.map((e) => e.slot).sort((a, b) => a - b));

/** @returns {Experience | undefined} */
export function getExperienceBySlot(slot) {
  return EXPERIENCES.find((e) => e.slot === slot);
}

/** @returns {Experience | undefined} */
export function getExperienceById(id) {
  return EXPERIENCES.find((e) => e.id === id);
}

/** URL a carousel card opens. */
export function experienceHref(experience) {
  return experience.demoArtwork
    ? `${experience.page}?artwork=${experience.slot}`
    : experience.page;
}
