import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

export default defineConfig({
  plugins: [react()],
  base: '/',
  resolve: {
    conditions: ['browser'],
    alias: {
      'aws-blocks': resolve(__dirname, 'aws-blocks/client.js'),
    },
  },
  build: {
    outDir: 'dist',
  },
});
