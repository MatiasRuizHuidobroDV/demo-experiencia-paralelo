// ---------------------------------------------------------------------------
// Single-page view router.
//
// The whole experience runs in index.html so the browser never navigates:
// a page navigation always ends fullscreen, a view switch does not.
//
// Two kinds of view:
//   - 'menu' (and any other view main.js registers with defineView): markup
//     that lives in index.html permanently and is shown/hidden by callbacks;
//   - station views: markup in <template id="view-<name>"> inside index.html.
//     goTo() clones the template into #view-root, sets the body class named by
//     the template's data-body-class, imports the station module and calls its
//     mount(root). mount() returns a cleanup function that removes listeners,
//     animation loops and layers it added outside the root; goTo() calls it
//     before the next view is shown, then empties #view-root.
//
// Only one station view is in the document at a time, so station modules can
// keep using document.getElementById for their own ids.
// ---------------------------------------------------------------------------

const STATION_LOADERS = {
  experiencia1: () => import('./experiencia1.js'),
  burbujas: () => import('./burbujas.js'),
  experiencia2: () => import('./experiencia2.js'),
  cisnes: () => import('./cisnes.js'),
  obraCompleta: () => import('./obraCompleta.js'),
};

/** body class used by the shell (password, intro, menu) */
const SHELL_BODY_CLASS = 'kiosk-page';

const customViews = new Map(); // name -> { enter(), leave() }

let currentName = null;
let currentCleanup = null;
let navigation = Promise.resolve();

/**
 * Register a view whose markup stays in index.html (e.g. the carousel menu).
 * @param {string} name
 * @param {{ enter: () => void, leave: () => void }} handlers
 */
export function defineView(name, handlers) {
  customViews.set(name, handlers);
}

/** @returns {string|null} the name of the view on screen */
export function currentView() {
  return currentName;
}

function viewRoot() {
  return document.getElementById('view-root');
}

function setBodyClass(className) {
  document.body.className = className || SHELL_BODY_CLASS;
}

function leaveCurrent() {
  const cleanup = currentCleanup;
  const name = currentName;
  currentCleanup = null;
  currentName = null;

  if (customViews.has(name)) {
    customViews.get(name).leave();
  }
  if (typeof cleanup === 'function') {
    try { cleanup(); } catch (error) { console.warn(`router: cleanup of "${name}" failed`, error); }
  }
  const root = viewRoot();
  if (root) root.replaceChildren();
  setBodyClass(SHELL_BODY_CLASS);
}

function enter(name, module) {
  if (customViews.has(name)) {
    currentName = name;
    customViews.get(name).enter();
    return;
  }

  const template = document.getElementById(`view-${name}`);
  const root = viewRoot();
  if (!module || !template || !root) {
    console.warn(`router: unknown view "${name}"`);
    return;
  }

  root.replaceChildren(template.content.cloneNode(true));
  setBodyClass(template.dataset.bodyClass);
  window.scrollTo(0, 0);
  currentName = name;
  currentCleanup = module.mount(root) || null;
}

/**
 * Show a view. Pass null to leave the current view and show only the shell.
 * Calls are queued, so a view's cleanup always runs before the next mount.
 * @param {string|null} name
 * @returns {Promise<void>}
 */
export function goTo(name) {
  navigation = navigation.then(async () => {
    // Load the code first, so the old view stays on screen while it downloads.
    const load = name && STATION_LOADERS[name];
    const module = load ? await load() : null;
    leaveCurrent();
    if (name) enter(name, module);
  }).catch((error) => console.error(`router: could not open "${name}"`, error));
  return navigation;
}

// ---- restart for the next visitor -------------------------------------------
// main.js owns the start of the experience (password, intro, transitions), so the
// views ask it to start over instead of reloading the page (a reload ends fullscreen).
let restartHandler = null;

/** main.js: register what "start over" does. */
export function onRestart(handler) {
  restartHandler = handler;
}

/** Views: start the experience over from the password screen, without a reload. */
export function requestRestart() {
  if (restartHandler) restartHandler();
  else window.location.reload();
}
