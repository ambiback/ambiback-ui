import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * Writes dist/device.js: a small script with a fixed name that a device page
 * (http://<device>/ui) loads from GitHub Pages. It adds the hashed CSS and JS
 * of this build, so API requests stay on the device's own origin.
 */
function deviceLoader() {
  return {
    name: 'ambiback-device-loader',
    generateBundle(_, bundle) {
      const files = Object.values(bundle)
      const entry = files.find((f) => f.type === 'chunk' && f.isEntry)
      const css = files.filter((f) => f.type === 'asset' && f.fileName.endsWith('.css')).map((f) => f.fileName)
      if (!entry) return
      const source = `/* AmbiBack UI loader for device pages. Generated at build time. */
(function () {
  var me = document.currentScript && document.currentScript.src
  var base = me ? me.replace(/device\\.js(\\?.*)?$/, '') : 'https://ambiback.github.io/ambiback-ui/'
  window.__AMBIBACK_SAME_ORIGIN__ = true
  if (!document.getElementById('root')) {
    var root = document.createElement('div')
    root.id = 'root'
    document.body.appendChild(root)
  }
  ${JSON.stringify(css)}.forEach(function (href) {
    var l = document.createElement('link')
    l.rel = 'stylesheet'
    l.href = base + href
    document.head.appendChild(l)
  })
  var s = document.createElement('script')
  s.type = 'module'
  s.crossOrigin = 'anonymous'
  s.src = base + ${JSON.stringify(entry.fileName)}
  document.head.appendChild(s)
})()
`
      this.emitFile({ type: 'asset', fileName: 'device.js', source })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  build: {
    // Current browsers, Safari 15. The AmbiBack Manager builds its copy with --target chrome64
    // for old WebViews; styles.css holds the layout fallbacks for them.
    target: ['es2020', 'chrome90', 'safari15'],
  },
  plugins: [
    react(),
    deviceLoader(),
    VitePWA({
      // Registered by src/main.jsx only on the HTTPS page (GitHub Pages),
      // never on a device or in the Manager's WebView.
      injectRegister: false,
      registerType: 'autoUpdate',
      workbox: {
        // Take over at once, so a page still running the old UI gets the new one
        // on its next load instead of waiting until every tab is closed.
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globIgnores: ['device.js', 'next/**'],
        // /firmware/ is the catalog: update.bin downloads must reach the server
        navigateFallbackDenylist: [/\/next\//, /\/firmware\//],
      },
      manifest: {
        name: 'AmbiBack',
        short_name: 'AmbiBack',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#0E1014',
        theme_color: '#0E1014',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.js', 'test/**/*.test.js'],
    environment: 'node',
  },
})
