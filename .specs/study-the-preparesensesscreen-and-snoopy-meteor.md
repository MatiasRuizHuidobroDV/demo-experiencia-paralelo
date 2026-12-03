# Context
The user wants to implement two new screens, `PrepareSensesScreen` and `NoRightPathScreen`, in the "Experiencia Paralelo" project. These screens are to be placed immediately after the intro video.

- **PrepareSensesScreen**: First of the two new screens. Requires pulsating icons for a keyboard, mouse, and headphones to signal peripheral requirements.
- **NoRightPathScreen**: Second of the two new screens.
- **Transition**: A "galaxy-like" immersive transition is required between these two screens to evoke a sense of space and unlocked creativity.

The project is a "Noir-Immersive" transmedia art installation. Aesthetic is dark high-contrast (`#0f1218` background, `#f5b53f` accent) using Vanilla JS, Vite 5, Tailwind CSS v4, and Three.js/Canvas 2D.

# Implementation Plan

## 1. Files to Modify
- `src/main.js`: Orchestrate the flow to insert the new screens after `setupIntroVideo`.
- `src/ui.js`: Register new DOM elements, manage visibility, and handle transition logic.
- `src/style.css`: Define new styles for the screens and pulsating animations.
- `index.html` / `demo.html`: Add HTML structures for the new screens.
- `src/experienceTransition.js` (New file): Dedicated logic for the "galaxy-like" transition.

## 2. Key Actions
### UI & Style
- Create `PrepareSensesScreen` and `NoRightPathScreen` components in `src/ui.js`.
- Implement the "noir" aesthetic for both screens in `src/style.css` using the project's theme tokens.
- Create a pulsating animation for the icons (keyboard, mouse, headphones) in `src/style.css`.
- Add the HTML for these screens to `index.html` and `demo.html`.

### Flow Orchestration (`src/main.js`)
- Modify the flow sequence: `setupIntroVideo` -> `showPrepareSensesScreen` -> `triggerGalaxyTransition` -> `showNoRightPathScreen` -> `startExperience`.
- Ensure `?carousel=true` handles these screens or skips them appropriately.

### Transition Logic
- Implement a "galaxy-like" transition. Given the "immersive" requirement, this could be a Three.js-based scene or a layered Canvas animation.
- If Three.js: Create a small scene with a starfield/galaxy effect.
- If Canvas: Use a particle-based animation with a "zoom" or "warp" effect.

## 3. Verification
- Launch the app and verify the sequence: Intro -> Prepare Senses -> Galaxy Transition -> No Right Path -> Main Experience.
- Verify that the pulsating icons are visible and correctly animated.
- Verify that the "galaxy" transition feels immersive and smooth.
- Check that the transitions work correctly in both `index.html` (immersive) and `demo.html` (standalone).
