# Experiencia Paralelo

Aplicación web interactiva que genera obras abstractas inspiradas en la estética de Kandinsky a partir del comportamiento del usuario en pantalla.

## Características

- Captura de movimiento del mouse y ritmo de tipeo
- Extracción de features de energía, estabilidad, impulsividad y exploración
- Composición generativa determinista con semilla derivada del perfil de comportamiento
- Renderizado en Canvas 2D
- Exportación a PNG y SVG
- Interfaz con **Tailwind CSS v4** (Vanilla JS, sin framework de UI)

## Instalación

```bash
npm install
npm run dev
```

## Deploy en GitHub Pages

1. Ejecuta `npm run build`.
2. Publica el contenido de `dist/` en GitHub Pages.

El proyecto usa `base: '/demo-experiencia-paralelo/'` en `vite.config.js` (GitHub Pages).
