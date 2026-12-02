import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The new UI, built into dist/next/ next to the current UI.
// No service worker here: the UI must work from the device and in the
// Manager's WebView without a cache getting in the way.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    assetsDir: 'next/assets',
    // AmbiBack Manager WebView 90+, current browsers, Safari 15.
    target: ['es2020', 'chrome90', 'safari15'],
    rollupOptions: {
      input: { next: 'next/index.html' },
    },
  },
  test: {
    include: ['src/next/**/*.test.js', 'test/**/*.test.js'],
    environment: 'node',
  },
})
