import { defineConfig } from 'vite'
import { resolve } from 'path'

export default defineConfig({
  base: '/demo-experiencia-paralelo/',
  build: {
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        demo: resolve(__dirname, 'demo.html'),
        burbujas: resolve(__dirname, 'burbujas.html'),
        obraCompleta: resolve(__dirname, 'obra-completa.html'),
        experiencia1: resolve(__dirname, 'experiencia1.html'),
        experiencia2: resolve(__dirname, 'experiencia2.html'),
      },
    },
  },
})

/*
import { defineConfig } from 'vite';

export default defineConfig({
  base: './'
});
*/