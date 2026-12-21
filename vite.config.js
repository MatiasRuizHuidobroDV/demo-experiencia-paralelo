import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// Vanilla-JS app (no UI framework): index.html is a single-page app, demo.html a standalone demo. Tailwind CSS v4 via @tailwindcss/vite.
// `base` must match the GitHub Pages path (see .github/workflows/deploy.yml).
const page = (name) => fileURLToPath(new URL(name, import.meta.url))

export default defineConfig({
  base: '/demo-experiencia-paralelo/',
  plugins: [tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        // the whole experience: one page, views switched by src/router.js (keeps fullscreen)
        index: page('index.html'),
        // standalone 30 s capture demo
        demo: page('demo.html'),
      },
    },
  },
})
