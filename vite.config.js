import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react' // or vue/svelte, depending on your framework

export default defineConfig({
  //plugins: [react()],
  // Add this line, replacing <repo-name> with your exact GitHub repository name
  base: '/<repo-name>/', 
})

/*
import { defineConfig } from 'vite';

export default defineConfig({
  base: './'
});
*/