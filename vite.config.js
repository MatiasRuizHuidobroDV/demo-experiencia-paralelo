import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import tailwindcss from '@tailwindcss/vite'

// Multi-page vanilla-JS app (no UI framework). Tailwind CSS v4 via @tailwindcss/vite.
// `base` must match the GitHub Pages path (see .github/workflows/deploy.yml).
const page = (name) => fileURLToPath(new URL(name, import.meta.url))

export default defineConfig({
  base: '/demo-experiencia-paralelo/',
  plugins: [tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        index: page('index.html'),
        demo: page('demo.html'),
        burbujas: page('burbujas.html'),
        obraCompleta: page('obra-completa.html'),
        experiencia1: page('experiencia1.html'),
        experiencia2: page('experiencia2.html'),
        cisnes: page('cisnes.html'),
      },
    },
  },
})
