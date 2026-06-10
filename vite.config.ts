import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  base: '/',
  plugins: [react()],
  resolve: {
    conditions: ['browser'],
    alias: {
      'aws-blocks': fileURLToPath(new URL('./aws-blocks/client.js', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
  },
});
