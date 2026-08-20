import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  base: '/',
  resolve: {
    conditions: ['browser'],
    alias: {
      'aws-blocks': path.resolve(__dirname, 'aws-blocks/client.js'),
    },
  },
  build: {
    outDir: 'dist',
  },
});
