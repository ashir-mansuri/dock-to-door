import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// base: './' makes the build work from any GitHub Pages sub-path
// (https://<user>.github.io/<repo-name>/) without editing this file.
export default defineConfig({
  base: './',
  // The front page, the game, and two small pages.
  build: { rolldownOptions: { input: ['index.html', 'play.html', 'legal.html', '404.html'] } },
  plugins: [react(), tailwindcss()],
});
