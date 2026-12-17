import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base relativa: funciona igual en https://usuario.github.io/<repo>/ y en local.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { fs: { allow: ['..'] } },
  build: { chunkSizeWarningLimit: 700, sourcemap: false },
  test: { environment: 'node', include: ['src/**/*.test.js'] },
});
