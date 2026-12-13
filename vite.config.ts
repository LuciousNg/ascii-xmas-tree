import { defineConfig } from 'vite';

// BASE_PATH sets where the app is served from: "/" at a domain root (Vercel, Netlify),
// "/<repo>/" on GitHub Pages. Example: BASE_PATH=/ascii-xmas-tree/ npm run build
export default defineConfig({
  base: process.env.BASE_PATH || '/',
});
