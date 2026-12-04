import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import DeviceProvider from './state/DeviceProvider.jsx'
import PrefsProvider from './state/PrefsProvider.jsx'
import { markOldBrowser } from './lib/compat.js'
import './styles.css'

// The service worker (offline start, home screen) only runs on the hosted
// HTTPS page, never on a device or in the AmbiBack Manager's WebView.
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator &&
    window.location.protocol === 'https:' && /\.github\.io$/i.test(window.location.hostname) &&
    !window.__AMBIBACK_SAME_ORIGIN__) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}

// Old WebViews (Android without WebView updates): switch on the layout fallbacks.
markOldBrowser()

// Tells a device loader page that the UI started (it shows a fallback link otherwise).
window.__AMBIBACK_STARTED__ = true

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <PrefsProvider>
      <DeviceProvider>
        <App />
      </DeviceProvider>
    </PrefsProvider>
  </StrictMode>,
)
